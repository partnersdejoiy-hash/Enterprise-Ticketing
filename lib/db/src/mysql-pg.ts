// A small `pg`-compatible Pool over MySQL/MariaDB (mysql2).
// OrbitDesk was written for Postgres; this lets the same queries run on the shared
// Hostinger "bpo" MariaDB database. Each query is rewritten to MariaDB SQL:
// $n params, ::casts, FILTER (WHERE), = ANY($n), ON CONFLICT, RETURNING on UPDATE,
// jsonb operators, intervals, and every OrbitDesk table gets the od_ prefix.
import fs from "node:fs";
import mysql from "mysql2/promise";
import { META } from "./pg-meta";

const PREFIX = "od_";
const TABLES: readonly string[] = META.tables;
const T_ALT = [...TABLES].sort((a, b) => b.length - a.length).join("|");
const JSON_COLS = META.json as Record<string, readonly string[]>;
const TS_NOTZ = META.tsnotz as Record<string, readonly string[]>;
const PKS = META.pk as Record<string, readonly string[]>;
const INT_ARRAYS = new Set(["tagged_user_ids", "work_days", "ticket_ids"]);
// computed result columns that carry JSON text (built with JSON_* functions)
const COMPUTED_JSON = new Set(["holidays", "approvalChain", "formSchema", "fulfilmentTasks"]);

const LIT = "\u0001";

/* ---------- small parsing helpers ---------- */

function matchParen(s: string, open: number): number {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "(") d++;
    else if (s[i] === ")" && --d === 0) return i;
  }
  return -1;
}

function matchParenBack(s: string, close: number): number {
  let d = 0;
  for (let i = close; i >= 0; i--) {
    if (s[i] === ")") d++;
    else if (s[i] === "(" && --d === 0) return i;
  }
  return -1;
}

/** Split on top-level commas. */
function splitArgs(s: string): string[] {
  const out: string[] = [];
  let d = 0, last = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") d++;
    else if (s[i] === ")") d--;
    else if (s[i] === "," && d === 0) { out.push(s.slice(last, i)); last = i + 1; }
  }
  out.push(s.slice(last));
  return out.map((x) => x.trim());
}

/** Find index of a keyword at paren depth 0, searching from `from`. */
function topLevel(s: string, re: RegExp, from = 0): number {
  let d = 0;
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (c === "(") d++;
    else if (c === ")") d--;
    else if (d === 0 && (i === 0 || /[\s)]/.test(s[i - 1]))) {
      const m = re.exec(s.slice(i));
      if (m && m.index === 0) return i;
    }
  }
  return -1;
}

/** Rewrite every call `name(...)` with fn(args, inner). */
function rewriteCalls(s: string, name: string, fn: (inner: string) => string | null): string {
  const re = new RegExp(`\\b${name}\\s*\\(`, "gi");
  let out = "", pos = 0, m: RegExpExecArray | null;
  re.lastIndex = 0;
  while ((m = re.exec(s))) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(s, open);
    if (close < 0) break;
    const repl = fn(s.slice(open + 1, close));
    if (repl === null) continue;
    out += s.slice(pos, m.index) + repl;
    pos = close + 1;
    re.lastIndex = close + 1;
  }
  return out + s.slice(pos);
}

/** Start index of the operand that ends right before `end`. */
function operandStart(s: string, end: number): number {
  let i = end - 1;
  while (i >= 0 && s[i] === " ") i--;
  if (s[i] === ")") {
    i = matchParenBack(s, i) - 1;
    while (i >= 0 && /[\w.]/.test(s[i])) i--;
    return i + 1;
  }
  if (s[i] === LIT) { // string literal token \u0001n\u0001
    i--;
    while (i >= 0 && s[i] !== LIT) i--;
    return i;
  }
  while (i >= 0 && /[\w.$"]/.test(s[i])) i--;
  return i + 1;
}

const UNIT: Record<string, string> = {
  second: "SECOND", seconds: "SECOND", secs: "SECOND", sec: "SECOND",
  minute: "MINUTE", minutes: "MINUTE", mins: "MINUTE", min: "MINUTE",
  hour: "HOUR", hours: "HOUR", day: "DAY", days: "DAY",
  week: "WEEK", weeks: "WEEK", month: "MONTH", months: "MONTH", year: "YEAR", years: "YEAR",
};

/* ---------- the translator ---------- */

type Marker = { n: number; splat?: "in" };
export type Translated = { sql: string; markers: Marker[]; lits: string[] };

export function translate(text: string): Translated {
  let s = text;
  const lits: string[] = [];

  // intervals live inside string literals, so handle them first
  s = s.replace(/\binterval\s+'(\d+(?:\.\d+)?)\s*([a-z]+)'/gi, (_, n, u) => `INTERVAL ${n} ${UNIT[u.toLowerCase()] ?? u.toUpperCase()}`);
  s = s.replace(/'(\d+)\s*([a-z]+)'::interval/gi, (_, n, u) => `INTERVAL ${n} ${UNIT[u.toLowerCase()] ?? u.toUpperCase()}`);
  s = s.replace(/\s+AT TIME ZONE\s+'UTC'/gi, "");
  s = s.replace(/to_char\(([^,()]+(?:\([^()]*\))?),\s*'([^']*)'\)/gi, (_, x, f) =>
    `DATE_FORMAT(${x}, '${f.replace(/YYYY/g, "%Y").replace(/MM/g, "%m").replace(/DD/g, "%d").replace(/HH24/g, "%H").replace(/MI/g, "%i").replace(/SS/g, "%s")}')`);
  s = s.replace(/date_trunc\(\s*'(\w+)'\s*,/gi, (_, u) => `__trunc_${u.toLowerCase()}(`);

  // protect string literals
  s = s.replace(/'(?:[^']|'')*'/g, (m) => { lits.push(m.replace(/\\/g, "\\\\")); return `${LIT}${lits.length - 1}${LIT}`; });
  const lit = (v: string) => { lits.push(`'${v.replace(/\\/g, "\\\\").replace(/'/g, "''")}'`); return `${LIT}${lits.length - 1}${LIT}`; };

  s = rewriteCalls(s, "__trunc_day", (a) => `TIMESTAMP(DATE(${a}))`);
  s = rewriteCalls(s, "__trunc_hour", (a) => `DATE_FORMAT(${a}, ${lit("%Y-%m-%d %H:00:00")})`);
  s = rewriteCalls(s, "__trunc_week", (a) => `TIMESTAMP(DATE_SUB(DATE(${a}), INTERVAL WEEKDAY(${a}) DAY))`);
  s = rewriteCalls(s, "__trunc_month", (a) => `TIMESTAMP(DATE_FORMAT(${a}, ${lit("%Y-%m-01")}))`);

  s = s.replace(/make_interval\(\s*(\w+)\s*=>\s*([^)]+)\)/gi, (_, u, v) => `INTERVAL (${v}) ${UNIT[u.toLowerCase()]}`);
  s = s.replace(/(\$\d+|\b\d+)\s*\*\s*INTERVAL\s+1\s+([A-Z]+)/g, "INTERVAL ($1) $2");
  s = s.replace(/INTERVAL\s+1\s+([A-Z]+)\s*\*\s*(\$\d+|[\w.]+)/g, "INTERVAL ($2) $1");
  // "(INTERVAL x UNIT)" is not valid MariaDB: drop the wrapping parens
  s = s.replace(/\(\s*(INTERVAL\s+(?:\([^()]*\)|[\d.]+)\s+[A-Z]+)\s*\)/g, "$1");
  s = s.replace(/SELECT\s+pg_advisory_xact_lock\((?:[^()]|\([^()]*\))*\)/gi, `SELECT 1 FROM "${PREFIX}tenants" ORDER BY id LIMIT 1 FOR UPDATE`);

  // CAST(x AS type)
  s = rewriteCalls(s, "CAST", (inner) => {
    const m = /^(.*)\s+AS\s+([a-z ]+(?:\[\])?)\s*$/is.exec(inner);
    if (!m) return null;
    return `CAST(${m[1]} AS ${mysqlType(m[2])})`;
  });

  // aggregate FILTER (WHERE ...) — before casts, so count(*) FILTER (...)::int keeps its operand
  s = rewriteFilters(s);

  // (VALUES (..),(..)) alias(col, ..) -> derived table of UNION ALL selects
  s = s.replace(/\(\s*VALUES\s*((?:\([^()]*\)\s*,?\s*)+)\)\s*(?:AS\s+)?(\w+)\s*\(([\w\s,]+)\)/gi, (_, rows, alias, cols) => {
    const names = cols.split(",").map((c: string) => c.trim());
    const sel = [...rows.matchAll(/\(([^()]*)\)/g)].map((r, i) =>
      "SELECT " + splitArgs(r[1]).map((v, j) => (i === 0 ? `${v} AS "${names[j]}"` : v)).join(", "));
    return `(${sel.join(" UNION ALL ")}) ${alias}`;
  });

  // postgres ::casts
  for (let guard = 0; guard < 500; guard++) {
    const m = /::\s*(double precision|timestamp(?:tz)?(?:\s+with(?:out)?\s+time\s+zone)?|character varying|time(?:\s+without\s+time\s+zone)?|[a-z_][a-z0-9_]*)(\[\])?/i.exec(s);
    if (!m) break;
    const start = operandStart(s, m.index);
    const op = s.slice(start, m.index);
    const typ = m[1].toLowerCase() + (m[2] ?? "");
    let repl = op;
    if (!m[2]) {
      if (/^(int|integer|bigint|smallint|int4|int8)$/.test(typ)) repl = `CAST(${op} AS SIGNED)`;
      else if (/^(float|float8|float4|numeric|real|double precision|decimal)$/.test(typ)) repl = `CAST(${op} AS DOUBLE)`;
      else if (typ === "date") repl = `DATE(${op})`;
      else if (/^(text|varchar|character varying)$/.test(typ)) repl = `CAST(${op} AS CHAR)`;
    }
    s = s.slice(0, start) + repl + s.slice(m.index + m[0].length);
  }

  s = s.replace(/\bILIKE\b/gi, "LIKE");
  s = s.replace(/\brandom\(\)/gi, "RAND()");
  s = s.replace(/\bjsonb_array_length\(/gi, "JSON_LENGTH(");
  s = s.replace(/\bjsonb_build_object\(/gi, "JSON_OBJECT(");
  s = s.replace(/\bIS NOT DISTINCT FROM\b/gi, "<=>");

  // unquoted reserved column name
  s = s.replace(/(?<!["\w$])key(?![\w"])/g, '"key"');

  // table names -> od_ prefix
  s = s.replace(new RegExp(`\\b(FROM|JOIN|INTO|UPDATE|TABLE)(\\s+)("?)(${T_ALT})\\3(?![\\w"])`, "gi"), (_, kw, sp, q, t) => `${kw}${sp}"${PREFIX}${t}"`);
  s = s.replace(new RegExp(`(?<![\\w."])("?)(${T_ALT})\\1\\.(?=["\\w*])`, "g"), (_, q, t) => `"${PREFIX}${t}".`);

  // ORDER BY ... NULLS LAST/FIRST (MySQL: NULLs sort first ascending, last descending)
  s = s.replace(/([\w."]+)\s+DESC\s+NULLS\s+LAST/gi, "$1 DESC");
  s = s.replace(/([\w."]+)\s+DESC\s+NULLS\s+FIRST/gi, "$1 IS NOT NULL, $1 DESC");
  s = s.replace(/([\w."]+)(\s+ASC)?\s+NULLS\s+LAST/gi, "$1 IS NULL, $1$2");
  s = s.replace(/([\w."]+)(\s+ASC)?\s+NULLS\s+FIRST/gi, "$1$2");


  // EXTRACT(EPOCH FROM ...)
  s = rewriteCalls(s, "EXTRACT", (inner) => {
    const m = /^\s*EPOCH\s+FROM\s+([\s\S]*)$/i.exec(inner);
    if (!m) return null;
    let e = m[1].trim();
    while (e.startsWith("(") && matchParen(e, 0) === e.length - 1) e = e.slice(1, -1).trim();
    let d = 0, cut = -1;
    for (let i = 0; i < e.length; i++) {
      if (e[i] === "(") d++;
      else if (e[i] === ")") d--;
      else if (d === 0 && e[i] === "-" && e[i - 1] === " " && e[i + 1] === " ") cut = i;
    }
    if (cut < 0) return `UNIX_TIMESTAMP(${e})`;
    return `(TIMESTAMPDIFF(MICROSECOND, ${e.slice(cut + 1).trim()}, ${e.slice(0, cut).trim()}) / 1000000)`;
  });

  // arrays (stored as JSON text)
  s = s.replace(/([\w."]+)\s*@>\s*ARRAY\[([^\]]*)\]/gi, (_, col, items) => `JSON_CONTAINS(COALESCE(${col}, '[]'), JSON_ARRAY(${items}))`);
  s = s.replace(/(=|<>|!=)\s*ANY\s*\(\s*ARRAY\[([^\]]*)\]\s*\)/gi, (_, op, items) => ` ${op === "=" ? "" : "NOT "}IN (${items})`);
  s = s.replace(/<>\s*ALL\s*\(\s*\$(\d+)\s*\)/gi, " NOT IN ($$$1*)");
  s = s.replace(/(=|<>|!=)\s*ANY\s*\(\s*\$(\d+)\s*\)/gi, (_, op, n) => ` ${op === "=" ? "" : "NOT "}IN ($${n}*)`);
  s = s.replace(/(\$\d+|[\w.]+)\s*=\s*ANY\s*\(\s*([\w."]+)\s*\)/gi, (_, v, col) => {
    const bare = col.replace(/"/g, "").split(".").pop()!;
    return INT_ARRAYS.has(bare) ? `JSON_CONTAINS(COALESCE(${col}, '[]'), CAST(${v} AS CHAR))` : `JSON_CONTAINS(COALESCE(${col}, '[]'), JSON_QUOTE(${v}))`;
  });
  s = s.replace(/\bARRAY\[([^\]]*)\]/gi, "JSON_ARRAY($1)");

  // jsonb -> / ->> operators
  s = s.replace(/([\w."]+|\$\d+)((?:\s*->>?\s*(?:\u0001\d+\u0001|\d+))+)/g, (_, base, chain) => {
    const parts = [...chain.matchAll(/(->>?)\s*(\u0001(\d+)\u0001|(\d+))/g)];
    let path = "$";
    for (const p of parts) {
      if (p[4] !== undefined) path += `[${p[4]}]`;
      else path += `."${lits[Number(p[3])].slice(1, -1).replace(/''/g, "'")}"`;
    }
    const ex = `JSON_EXTRACT(${base}, ${lit(path)})`;
    return parts[parts.length - 1][1] === "->>" ? `JSON_UNQUOTE(${ex})` : ex;
  });

  // ON CONFLICT
  if (/\bON CONFLICT\b/i.test(s)) {
    if (/\bON CONFLICT\b[^;]*?\bDO NOTHING\b/i.test(s)) {
      s = s.replace(/\s*\bON CONFLICT\s*(\([^)]*\))?\s*(WHERE\s+[^)]*?)?\s*DO NOTHING/i, "");
      s = s.replace(/^(\s*)INSERT\s+INTO/i, "$1INSERT IGNORE INTO");
    } else {
      s = s.replace(/\bON CONFLICT\s*(\([^)]*\))?\s*DO UPDATE SET/i, "ON DUPLICATE KEY UPDATE");
      s = s.replace(/\bEXCLUDED\.("?)(\w+)\1/gi, 'VALUES("$2")');
    }
  }

  // unquoted camelCase aliases: postgres folds them to lower case
  s = s.replace(/\bAS\s+([A-Za-z_]\w*)\b/g, (m, a) =>
    /[A-Z]/.test(a) && !/^(SIGNED|UNSIGNED|CHAR|DOUBLE|DATE|DATETIME|DECIMAL|JSON|TEXT|BINARY|TIME|INTEGER|SELECT|VALUES|NOT|MATERIALIZED)$/.test(a) ? `AS "${a.toLowerCase()}"` : m);

  // $n placeholders
  const markers: Marker[] = [];
  s = s.replace(/\$(\d+)(\*)?/g, (_, n, star) => { markers.push({ n: Number(n), splat: star ? "in" : undefined }); return `\u0002${markers.length - 1}\u0002`; });
  return { sql: s, markers, lits };
}

function mysqlType(t: string): string {
  const x = t.trim().toLowerCase();
  if (/^(int|integer|bigint|smallint|int4|int8)$/.test(x)) return "SIGNED";
  if (/^(float|float8|numeric|real|double precision|decimal)$/.test(x)) return "DOUBLE";
  if (x === "date") return "DATE";
  if (x.startsWith("timestamp")) return "DATETIME(3)";
  return "CHAR";
}

function rewriteFilters(s: string): string {
  const re = /\b(count|sum|avg|min|max)\s*\(/gi;
  for (let guard = 0; guard < 300; guard++) {
    let found = false;
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      const open = m.index + m[0].length - 1;
      const close = matchParen(s, open);
      const after = /^\s*FILTER\s*\(\s*WHERE\s/i.exec(s.slice(close + 1));
      if (!after) continue;
      const fOpen = close + 1 + after[0].indexOf("(");
      const fClose = matchParen(s, fOpen);
      const cond = s.slice(close + 1 + after[0].length, fClose);
      const fn = m[1].toUpperCase();
      let arg = s.slice(open + 1, close).trim();
      let distinct = "";
      if (/^DISTINCT\s/i.test(arg)) { distinct = "DISTINCT "; arg = arg.replace(/^DISTINCT\s+/i, ""); }
      const repl = fn === "COUNT" && arg === "*"
        ? `COUNT(CASE WHEN ${cond} THEN 1 END)`
        : `${fn}(${distinct}CASE WHEN ${cond} THEN ${arg} END)`;
      s = s.slice(0, m.index) + repl + s.slice(fClose + 1);
      found = true;
      break;
    }
    if (!found) break;
  }
  return s;
}

/* ---------- binding ---------- */

function toParam(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === "bigint") return v.toString();
  if (v === null || v instanceof Date || Buffer.isBuffer(v)) return v;
  if (typeof v === "object") return JSON.stringify(v);
  return v;
}

function bind(t: Translated, values: unknown[]): string {
  let sql = t.sql.replace(/\u0002(\d+)\u0002/g, (_, i, off: number, whole: string) => {
    const mk = t.markers[Number(i)];
    const v = values[mk.n - 1];
    if (mk.splat) {
      const arr = Array.isArray(v) ? v : v == null ? [] : [v];
      if (!arr.length) return "(SELECT NULL FROM DUAL WHERE FALSE)";
      return arr.map((x) => mysql.escape(toParam(x), true, "Z")).join(", ");
    }
    if (/\b(LIMIT|OFFSET)\s*$/i.test(whole.slice(0, off)) && v != null) return String(Math.trunc(Number(v)));
    return mysql.escape(toParam(v), true, "Z");
  });
  // "IN (a, b)" from a splat already has its own parens; the empty case is a subquery
  sql = sql.replace(/IN \(\(SELECT NULL FROM DUAL WHERE FALSE\)\)/g, "IN (SELECT NULL FROM DUAL WHERE FALSE)");
  return sql.replace(/\u0001(\d+)\u0001/g, (_, i) => t.lits[Number(i)]);
}

/* ---------- results ---------- */

function pgName(name: string): string {
  if (/^\w+$/.test(name)) return name;
  while (/^\s*CAST\(/i.test(name)) name = name.replace(/^\s*CAST\(/i, "");
  const m = /^\s*([a-zA-Z_]\w*)\s*\(/.exec(name);
  if (m) return m[1].toLowerCase();
  if (/^\s*CASE\b/i.test(name)) return "case";
  return "?column?";
}

type Field = { name: string; orgTable?: string; orgName?: string; table?: string };

function shapeRows(rows: any[], fields: Field[] | undefined, asArray: boolean, forDrizzle: boolean) {
  if (!fields) return rows;
  const plan = fields.map((f) => {
    const t = (f.orgTable || "").replace(new RegExp(`^${PREFIX}`), "");
    const col = f.orgName || f.name;
    const json = t ? !!JSON_COLS[t]?.includes(col) : COMPUTED_JSON.has(f.name);
    const notz = t ? !!TS_NOTZ[t]?.includes(col) : false;
    return { name: pgName(f.name), json, notz };
  });
  const conv = (v: any, p: { json: boolean; notz: boolean }) => {
    if (p.json && typeof v === "string") { try { return JSON.parse(v); } catch { return v; } }
    if (forDrizzle && v instanceof Date) {
      const iso = v.toISOString();
      return p.notz ? iso.slice(0, 23).replace("T", " ") : iso;
    }
    return v;
  };
  return rows.map((r) => {
    if (asArray) return (r as any[]).map((v, i) => conv(v, plan[i]));
    const o: Record<string, unknown> = {};
    fields.forEach((f, i) => { o[plan[i].name] = conv(r[f.name], plan[i]); });
    return o;
  });
}

function pgError(e: any): never {
  const map: Record<number, string> = { 1062: "23505", 1048: "23502", 1406: "22001", 1452: "23503", 1451: "23503", 1213: "40P01", 1205: "55P03" };
  if (e && e.errno && map[e.errno]) {
    e.mysqlCode = e.code;
    e.code = map[e.errno];
    const k = /for key '(?:[^.']*\.)?([^']+)'/.exec(e.message ?? "");
    if (k) e.constraint = k[1];
  }
  throw e;
}

/* ---------- pg-like Pool / Client ---------- */

type QueryConfig = { text: string; values?: unknown[]; rowMode?: string; types?: unknown; name?: string };
type Conn = mysql.Pool | mysql.PoolConnection;

const DEBUG = process.env.OD_SQL_DEBUG === "1";

async function runOne(conn: Conn, sql: string, asArray: boolean) {
  if (DEBUG) console.error("[sql]", sql.replace(/\s+/g, " ").slice(0, 400));
  const [res, fields] = await conn.query({ sql, rowsAsArray: asArray });
  return { res: res as any, fields: fields as unknown as Field[] | undefined };
}

async function execute(conn: Conn, cfg: QueryConfig | string, values?: unknown[]) {
  const c: QueryConfig = typeof cfg === "string" ? { text: cfg, values } : { ...cfg, values: cfg.values ?? values };
  const vals = c.values ?? [];
  const asArray = c.rowMode === "array";
  const forDrizzle = asArray || !!c.types;
  const text = c.text.trim();
  try {
    if (/^(BEGIN|START TRANSACTION|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)/i.test(text)) {
      await conn.query(text.replace(/^BEGIN\b.*/i, "START TRANSACTION"));
      return { rows: [], rowCount: 0, fields: [], command: text.split(/\s/)[0].toUpperCase() };
    }
    // Runtime schema patches: the full schema already comes from setup.ts
    if (/^(CREATE|ALTER|DROP|COMMENT|DO)\s/i.test(text)) return { rows: [], rowCount: 0, fields: [], command: "DDL" };
    if (/^UPDATE\s/i.test(text) && topLevel(text, /RETURNING\b/i) > 0) return await updateReturning(conn, text, vals, asArray, forDrizzle);
    const t = translate(text);
    const { res, fields } = await runOne(conn, bind(t, vals), asArray);
    if (Array.isArray(res)) {
      const rows = shapeRows(res, fields, asArray, forDrizzle);
      return { rows, rowCount: rows.length, fields: (fields ?? []).map((f) => ({ name: pgName(f.name) })), command: "SELECT" };
    }
    return { rows: [], rowCount: res.affectedRows ?? 0, fields: [], command: text.split(/\s/)[0].toUpperCase(), insertId: res.insertId };
  } catch (e) {
    if (DEBUG) console.error("[sql error]", (e as Error).message, "\n  in:", text.replace(/\s+/g, " ").slice(0, 600));
    pgError(e);
  }
}

/** MariaDB has no UPDATE ... RETURNING: find the rows, update them, read them back. */
async function updateReturning(conn: Conn, text: string, vals: unknown[], asArray: boolean, forDrizzle: boolean) {
  const r = topLevel(text, /RETURNING\b/i);
  const body = text.slice(0, r).trim();
  const returning = text.slice(r + "RETURNING".length).trim();
  const head = /^UPDATE\s+("?)(\w+)\1(?:\s+(?:AS\s+)?(?!SET\b)("?)(\w+)\3)?\s+SET\s/i.exec(body);
  if (!head) throw new Error("Unsupported UPDATE ... RETURNING: " + text.slice(0, 200));
  const table = head[2], alias = head[4] ?? table;
  const pk = PKS[table] ?? ["id"];
  const w = topLevel(body, /WHERE\b/i, head[0].length);
  const where = w > 0 ? body.slice(w) : "";
  const ref = (c: string) => `"${alias}"."${c}"`;
  const fromSql = alias === table ? `"${table}"` : `"${table}" "${alias}"`;

  const sel = await execute(conn, { text: `SELECT ${pk.map(ref).join(", ")} FROM ${fromSql} ${where}`, values: vals });
  const ids = sel!.rows as Record<string, unknown>[];
  if (!ids.length) return { rows: [], rowCount: 0, fields: [], command: "UPDATE" };
  await execute(conn, { text: body, values: vals });
  const keyList = ids.map((row) => "(" + pk.map((c) => mysql.escape(row[c])).join(", ") + ")").join(", ");
  const back = await execute(conn, {
    text: `SELECT ${returning} FROM ${fromSql} WHERE (${pk.map(ref).join(", ")}) IN (${keyList})`,
    values: [], rowMode: asArray ? "array" : undefined, types: forDrizzle ? {} : undefined,
  });
  return { ...back!, rowCount: ids.length, command: "UPDATE" };
}

function socketPath(): string | undefined {
  if (process.env.DB_FORCE_TCP) return undefined;
  return [process.env.DB_SOCKET, "/var/lib/mysql/mysql.sock", "/run/mysqld/mysqld.sock", "/var/run/mysqld/mysqld.sock", "/tmp/mysql.sock"]
    .find((p) => !!p && fs.existsSync(p));
}

const clean = (v?: string) => (v ?? "").trim().replace(/^[A-Z_]+=/, "").replace(/^["'`]+|["'`]+$/g, "").trim();

export class Pool {
  private pool: mysql.Pool;
  constructor(_opts?: unknown) {
    const sock = socketPath();
    this.pool = mysql.createPool({
      ...(sock ? { socketPath: sock } : { host: clean(process.env.DB_HOST) || "127.0.0.1", port: Number(process.env.DB_PORT || 3306) }),
      user: clean(process.env.DB_USER),
      password: clean(process.env.DB_PASSWORD),
      database: clean(process.env.DB_NAME),
      connectionLimit: 10,
      timezone: "Z",
      dateStrings: false,
      supportBigNumbers: true,
      decimalNumbers: true,
      charset: "utf8mb4",
      flags: ["FOUND_ROWS"],
      typeCast(field: any, next: () => unknown) {
        if (field.type === "TINY" && field.length === 1) {
          const v = field.string();
          return v === null ? null : v === "1";
        }
        return next();
      },
    });
    this.pool.on("connection", (c: any) => {
      c.query("SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci");
      c.query("SET SESSION sql_mode='ANSI_QUOTES,PIPES_AS_CONCAT,NO_ENGINE_SUBSTITUTION', time_zone='+00:00'");
    });
  }
  query(cfg: QueryConfig | string, values?: unknown[]) { return execute(this.pool, cfg, values); }
  async connect() {
    const conn = await this.pool.getConnection();
    return {
      query: (cfg: QueryConfig | string, values?: unknown[]) => execute(conn, cfg, values),
      release: () => conn.release(),
    };
  }
  /** Run MariaDB SQL as-is (no Postgres translation). */
  async raw(sql: string) { const [r] = await this.pool.query(sql); return r; }
  on() { return this; }
  end() { return this.pool.end(); }
  get totalCount() { return 0; }
  get idleCount() { return 0; }
  get waitingCount() { return 0; }
}

import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { create } from "zustand";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Minus, Search, ShieldCheck, ShoppingBag, Trash2, User, Users, UserPlus } from "lucide-react";
import { itApi, send, type CatalogItem, type FormField } from "./api";
import { DynamicField, ErrorNote, ItemIcon } from "./ui";

/* ── Team look per catalog category ─────────────────────────────────── */

export const TEAMS: Record<string, { label: string; tone: string }> = {
  IT: { label: "IT", tone: "it" },
  Admin: { label: "Admin", tone: "admin" },
  Facilities: { label: "Facilities", tone: "facilities" },
  HR: { label: "HR", tone: "hr" },
  Finance: { label: "Finance", tone: "finance" },
  Workforce: { label: "Workforce", tone: "workforce" },
  Learning: { label: "Learning", tone: "learning" },
};
export const teamOf = (category?: string | null) => TEAMS[category ?? ""] ?? { label: category ?? "Other", tone: "it" };

/* ── Cart (kept in this browser until checkout) ─────────────────────── */

export type CartLine = { itemId: number; name: string; icon: string; category: string | null; delivery: string; form: Record<string, unknown> };
type CartState = {
  lines: CartLine[];
  add: (i: CatalogItem) => void;
  remove: (itemId: number) => void;
  setForm: (itemId: number, form: Record<string, unknown>) => void;
  clear: () => void;
};
const KEY = "smn_cart";
const load = (): CartLine[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const save = (lines: CartLine[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* private mode: cart lives for this tab only */
  }
};
export const useCart = create<CartState>((set, get) => {
  const put = (lines: CartLine[]) => (save(lines), set({ lines }));
  return {
    lines: load(),
    add: (i) =>
      get().lines.some((l) => l.itemId === i.id)
        ? undefined
        : put([...get().lines, { itemId: i.id, name: i.name, icon: i.icon, category: i.category ?? null, delivery: i.delivery, form: {} }]),
    remove: (itemId) => put(get().lines.filter((l) => l.itemId !== itemId)),
    setForm: (itemId, form) => put(get().lines.map((l) => (l.itemId === itemId ? { ...l, form } : l))),
    clear: () => put([]),
  };
});

export function CartButton() {
  const count = useCart((s) => s.lines.length);
  return (
    <Link href="/it/cart" className="smn-cart-btn" aria-label={`Service cart, ${count} item${count === 1 ? "" : "s"}`}>
      <ShoppingBag size={18} />
      {count > 0 && <span>{count}</span>}
    </Link>
  );
}

/* ── Who is it for ──────────────────────────────────────────────────── */

export type ForWhom = { mode: "me" | "team" | "other"; name: string; email: string };
type Person = { name: string; email: string; department: string | null; title: string | null };

export const forWhomPayload = (f: ForWhom) => (f.mode === "me" ? undefined : f);
export const forWhomReady = (f: ForWhom) => f.mode === "me" || (f.name.trim().length > 1 && /\S+@\S+\.\S+/.test(f.email));

function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function ForWhomPicker({ value, onChange }: { value: ForWhom; onChange: (f: ForWhom) => void }) {
  const [q, setQ] = useState("");
  const query = useDebounced(q);
  const team = useQuery({
    queryKey: ["it", "people", "team"],
    queryFn: () => itApi<{ people: Person[] }>("/api/it/directory/team").then((d) => d.people),
    enabled: value.mode === "team",
  });
  const found = useQuery({
    queryKey: ["it", "people", query],
    queryFn: () => itApi<{ people: Person[] }>(`/api/it/directory?q=${encodeURIComponent(query)}`).then((d) => d.people),
    enabled: value.mode === "other" && query.trim().length > 1,
  });
  const list = value.mode === "team" ? (team.data ?? []).filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(q.toLowerCase())) : (found.data ?? []);
  const pick = (p: Person) => onChange({ mode: value.mode, name: p.name, email: p.email });
  const modes = [
    { mode: "me" as const, label: "For me", Icon: User },
    { mode: "team" as const, label: "For my team", Icon: Users },
    { mode: "other" as const, label: "For someone else", Icon: UserPlus },
  ];

  return (
    <fieldset className="smn-forwhom">
      <legend>Who is this for?</legend>
      <div className="smn-forwhom-modes">
        {modes.map(({ mode, label, Icon }) => (
          <button
            key={mode}
            type="button"
            aria-pressed={value.mode === mode}
            onClick={() => {
              setQ("");
              onChange({ mode, name: "", email: "" });
            }}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
      {value.mode !== "me" &&
        (value.email ? (
          <div className="smn-forwhom-chosen">
            <span>
              <b>{value.name}</b>
              <small>{value.email}</small>
            </span>
            <button type="button" className="it-link" onClick={() => onChange({ ...value, name: "", email: "" })}>
              Change
            </button>
          </div>
        ) : (
          <div className="smn-forwhom-search">
            <div className="it-field-search">
              <Search size={16} aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={value.mode === "team" ? "Filter your team" : "Search by name or email"}
                aria-label={value.mode === "team" ? "Filter your team" : "Search people"}
              />
            </div>
            <ul className="smn-people" role="listbox" aria-label="People">
              {list.slice(0, 8).map((p) => (
                <li key={p.email}>
                  <button type="button" onClick={() => pick(p)}>
                    <b>{p.name}</b>
                    <small>{[p.title, p.department].filter(Boolean).join(" · ") || p.email}</small>
                  </button>
                </li>
              ))}
            </ul>
            {value.mode === "team" && team.isSuccess && (team.data?.length ?? 0) === 0 && (
              <p className="it-muted text-sm">No team is set for you in magistick yet. Use "For someone else".</p>
            )}
            {value.mode === "other" && query.trim().length > 1 && found.isSuccess && list.length === 0 && (
              <ManualPerson onPick={(name, email) => onChange({ mode: "other", name, email })} />
            )}
          </div>
        ))}
    </fieldset>
  );
}

/** For someone not in the directory yet (e.g. a new joiner). */
function ManualPerson({ onPick }: { onPick: (name: string, email: string) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  return (
    <div className="smn-manual">
      <p className="it-muted text-sm">Not in the directory? Add them by name and email.</p>
      <input className="it-input" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="it-input" type="email" placeholder="name@dejoiy.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="button" className="it-btn it-btn-quiet it-btn-sm" disabled={name.trim().length < 2 || !/\S+@\S+\.\S+/.test(email)} onClick={() => onPick(name.trim(), email.trim())}>
        Use this person
      </button>
    </div>
  );
}

/* ── Catalog product card ───────────────────────────────────────────── */

export function ProductCard({ item }: { item: CatalogItem }) {
  const add = useCart((s) => s.add);
  const inCart = useCart((s) => s.lines.some((l) => l.itemId === item.id));
  const team = teamOf(item.category);
  return (
    <article className={`smn-card tone-${team.tone}`}>
      <Link href={`/it/catalog/${item.id}`} className="smn-card-art" aria-label={item.name}>
        <span className="smn-card-team">{team.label}</span>
        {item.featured && <span className="smn-card-flag">Popular</span>}
        <ItemIcon name={item.icon} size={64} />
      </Link>
      <div className="smn-card-body">
        <h3>
          <Link href={`/it/catalog/${item.id}`}>{item.name}</Link>
        </h3>
        <p>{item.description}</p>
        <ul className="smn-card-meta">
          <li><Clock size={14} /> {item.delivery || "Varies"}</li>
          <li>
            <ShieldCheck size={14} /> {item.approvalSteps ? `${item.approvalSteps} approval${item.approvalSteps > 1 ? "s" : ""}` : "No approval"}
          </li>
        </ul>
        {item.requestCount ? <p className="smn-card-count">Asked {item.requestCount} time{item.requestCount === 1 ? "" : "s"}</p> : null}
      </div>
      <div className="smn-card-actions">
        <button type="button" className={`smn-add ${inCart ? "is-in" : ""}`} onClick={() => add(item)} disabled={inCart}>
          {inCart ? <><Check size={16} /> In cart</> : "Add to cart"}
        </button>
        <Link href={`/it/catalog/${item.id}`} className="smn-now">Request now</Link>
      </div>
    </article>
  );
}

/* ── Cart page ──────────────────────────────────────────────────────── */

const missing = (fields: FormField[], form: Record<string, unknown>) =>
  fields.filter((f) => f.required && (form[f.name] === undefined || form[f.name] === "" || form[f.name] === null)).map((f) => f.label);

export function CartPage({ catalog }: { catalog: CatalogItem[] }) {
  const { lines, remove, setForm, clear } = useCart();
  const [forWhom, setForWhom] = useState<ForWhom>({ mode: "me", name: "", email: "" });
  const [cc, setCc] = useState<string[]>([]);
  const [open, setOpen] = useState<number | null>(lines[0]?.itemId ?? null);
  const cache = useQueryClient();
  const byId = useMemo(() => new Map(catalog.map((i) => [i.id, i])), [catalog]);
  const gaps = lines.map((l) => ({ line: l, missing: missing(byId.get(l.itemId)?.formSchema.fields ?? [], l.form) }));
  const ready = lines.length > 0 && gaps.every((g) => g.missing.length === 0) && forWhomReady(forWhom);
  const checkout = useMutation({
    mutationFn: () =>
      send<{ requests: { itemId: number; id: number; requestNumber: string }[]; failed: { itemId: number; error: string }[] }>(
        "/api/it/cart/checkout",
        "POST",
        { items: lines.map((l) => ({ itemId: l.itemId, form_data: l.form })), requested_for: forWhomPayload(forWhom), cc },
      ),
    onSuccess: (d) => {
      cache.invalidateQueries({ queryKey: ["it", "requests"] });
      for (const r of d.requests) remove(r.itemId);
    },
  });

  if (checkout.data?.requests.length && !lines.length) {
    return (
      <div className="smn-done">
        <span className="smn-done-mark"><Check size={28} /></span>
        <h1>Sent. {checkout.data.requests.length} request{checkout.data.requests.length > 1 ? "s" : ""} on the way.</h1>
        <p className="it-muted">Each one has its own number. Updates arrive by email from ServiceDesk and show up here.</p>
        <ul className="smn-done-list">
          {checkout.data.requests.map((r) => (
            <li key={r.id}>
              <span>{byId.get(r.itemId)?.name ?? "Request"}</span>
              <Link href={`/it/requests/${r.id}`} className="it-link">{r.requestNumber}</Link>
            </li>
          ))}
        </ul>
        <Link href="/it/catalog" className="it-btn it-btn-primary">Back to the catalog</Link>
      </div>
    );
  }

  if (!lines.length) {
    return (
      <div className="smn-done">
        <span className="smn-done-mark is-empty"><ShoppingBag size={28} /></span>
        <h1>Your cart is empty</h1>
        <p className="it-muted">Add a few things from the catalog and send them together.</p>
        <Link href="/it/catalog" className="it-btn it-btn-primary">Browse the catalog</Link>
      </div>
    );
  }

  return (
    <div className="smn-cart">
      <div className="smn-cart-lines">
        <header className="smn-cart-head">
          <h1>Service cart</h1>
          <button type="button" className="it-link" onClick={clear}>Empty cart</button>
        </header>
        {gaps.map(({ line, missing: m }) => {
          const item = byId.get(line.itemId);
          const isOpen = open === line.itemId;
          return (
            <section key={line.itemId} className={`smn-line ${isOpen ? "is-open" : ""}`}>
              <div className="smn-line-head">
                <ItemIcon name={line.icon} size={44} />
                <button type="button" className="smn-line-title" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : line.itemId)}>
                  <b>{line.name}</b>
                  <small>
                    {teamOf(line.category).label} · {line.delivery || "Varies"} ·{" "}
                    {m.length ? <em>{m.length} detail{m.length > 1 ? "s" : ""} to fill</em> : <span className="smn-ok">Ready</span>}
                  </small>
                </button>
                <button type="button" className="it-iconbtn" aria-label={`Remove ${line.name}`} onClick={() => remove(line.itemId)}>
                  <Trash2 size={17} />
                </button>
              </div>
              {isOpen && item && (
                <div className="smn-line-form">
                  {item.formSchema.fields.length === 0 && <p className="it-muted">No details needed.</p>}
                  {item.formSchema.fields.map((f) => (
                    <DynamicField key={f.name} field={f} value={line.form[f.name]} onChange={(v) => setForm(line.itemId, { ...line.form, [f.name]: v })} />
                  ))}
                </div>
              )}
              {!item && <p className="it-error">This item is no longer offered. Remove it to continue.</p>}
            </section>
          );
        })}
      </div>
      <aside className="smn-cart-summary">
        <ForWhomPicker value={forWhom} onChange={setForWhom} />
        <CcPicker value={cc} onChange={setCc} />
        <dl>
          <div><dt>Requests</dt><dd>{lines.length}</dd></div>
          <div><dt>Need approval</dt><dd>{lines.filter((l) => (byId.get(l.itemId)?.approvalSteps ?? 0) > 0).length}</dd></div>
        </dl>
        <ErrorNote error={checkout.error} />
        {checkout.data?.failed.length ? (
          <p className="it-error">{checkout.data.failed.length} item(s) couldn't be sent: {checkout.data.failed[0].error}</p>
        ) : null}
        <button type="button" className="it-btn it-btn-primary w-full justify-center" disabled={!ready || checkout.isPending} onClick={() => checkout.mutate()}>
          {checkout.isPending ? "Sending…" : `Send ${lines.length} request${lines.length > 1 ? "s" : ""}`}
        </button>
        {!ready && (
          <p className="it-muted text-sm">
            <Minus size={12} className="inline" />{" "}
            {!forWhomReady(forWhom) ? "Choose who it's for." : "Fill the details marked on each item."}
          </p>
        )}
      </aside>
    </div>
  );
}

/* ── CC: people who should see and follow this request ──────────────── */

export function CcPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const query = useDebounced(q);
  const found = useQuery({
    queryKey: ["it", "people", "cc", query],
    queryFn: () => itApi<{ people: Person[] }>(`/api/it/directory?q=${encodeURIComponent(query)}`).then((d) => d.people),
    enabled: query.trim().length > 1,
  });
  const add = (email: string) => {
    const e = email.trim().toLowerCase();
    if (/^\S+@\S+\.\S+$/.test(e) && !value.includes(e) && value.length < 10) onChange([...value, e]);
    setQ("");
  };
  const typedEmail = /^\S+@\S+\.\S+$/.test(q.trim());
  const options = (found.data ?? []).filter((p) => !value.includes(p.email.toLowerCase())).slice(0, 6);
  return (
    <fieldset className="smn-cc">
      <legend>CC <span>(optional) They can see this and get every update.</span></legend>
      {value.length > 0 && (
        <ul className="smn-cc-chips">
          {value.map((e) => (
            <li key={e}>
              {e}
              <button type="button" aria-label={`Remove ${e} from CC`} onClick={() => onChange(value.filter((x) => x !== e))}>×</button>
            </li>
          ))}
        </ul>
      )}
      {value.length < 10 && (
        <div className="smn-cc-input">
          <input
            className="it-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === ",") && typedEmail) {
                e.preventDefault();
                add(q);
              }
            }}
            placeholder="Add a name or email"
            aria-label="Add someone to CC"
          />
          {(options.length > 0 || typedEmail) && (
            <ul className="smn-people" role="listbox" aria-label="People to CC">
              {options.map((p) => (
                <li key={p.email}>
                  <button type="button" onClick={() => add(p.email)}>
                    <b>{p.name}</b>
                    <small>{p.email}</small>
                  </button>
                </li>
              ))}
              {typedEmail && !options.some((p) => p.email.toLowerCase() === q.trim().toLowerCase()) && (
                <li>
                  <button type="button" onClick={() => add(q)}>
                    <b>Add {q.trim()}</b>
                    <small>Not in the directory</small>
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </fieldset>
  );
}

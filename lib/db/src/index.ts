import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "./mysql-pg";
import * as schema from "./schema";

// OrbitDesk runs on the shared Hostinger "bpo" MariaDB database (tables prefixed od_).
// mysql-pg.ts gives the Postgres-style pool the app was written against.
export const pool = new Pool();
export const db = drizzle(pool as any, { schema });

export * from "./schema";
export { eq, and, or, sql, ilike, inArray, gte, lte, ne, gt, lt, desc, asc, isNull, isNotNull } from "drizzle-orm";
export { ensureSchema } from "./setup";

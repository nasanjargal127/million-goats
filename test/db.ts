// An in-memory Postgres (PGlite) with every Prisma migration applied, for tests
// that need real SQL: transactions, conditional updates, JSON columns.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { PrismaClient } from "@/generated/prisma/client";

const MIGRATIONS = join(import.meta.dirname, "..", "prisma", "migrations");

export async function createTestDb() {
  const pg = new PGlite();
  for (const dir of readdirSync(MIGRATIONS)
    .filter((d) => /^\d/.test(d))
    .sort()) {
    await pg.exec(readFileSync(join(MIGRATIONS, dir, "migration.sql"), "utf8"));
  }
  const prisma = new PrismaClient({ adapter: new PrismaPGlite(pg) });
  return {
    prisma,
    /** Empties every table between tests. */
    async reset() {
      const { rows } = await pg.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
      );
      if (rows.length === 0) return;
      await pg.exec(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} CASCADE`);
    },
    async close() {
      await prisma.$disconnect();
      await pg.close();
    },
  };
}

import { afterEach } from "vitest";

import { closeSqliteDb } from "@/lib/db/sqlite/client";

afterEach(() => {
  closeSqliteDb();
});
import { afterEach, describe, expect, it } from "vitest";

import { closeSqliteDb } from "@/lib/db/sqlite/client";
import { deletePaperById, insertPaper } from "@/lib/papers/repository";

describe("papers repository (SQLite)", () => {
  afterEach(() => {
    closeSqliteDb();
  });

  it("inserts a paper row", () => {
    const inserted = insertPaper({
      source: "upload",
      title: "Factory test paper",
    });
    expect(inserted.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(inserted.ingestStatus).toBe("pending");
    deletePaperById(inserted.id);
  });
});
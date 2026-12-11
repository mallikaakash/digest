import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/db";
import { papers } from "@/db/schema/papers";

describe("papers schema", () => {
  afterAll(async () => {
    await closeDb();
  });

  it("inserts a paper row via Drizzle", async () => {
    const db = getDb();
    const [inserted] = await db
      .insert(papers)
      .values({
        source: "upload",
        title: "Factory test paper",
      })
      .returning();

    expect(inserted.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(inserted.ingestStatus).toBe("pending");

    await db.delete(papers).where(eq(papers.id, inserted.id));
  });
});
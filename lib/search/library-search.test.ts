import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { GET } from "@/app/api/v1/search/route";
import { closeDb } from "@/db";
import { getSqliteDb } from "@/lib/db/sqlite/client";
import { searchLibrary } from "@/lib/search/library-search";
import { cleanupPaperArtifacts, seedReadyPaperFromFixture } from "@/lib/test/seed-paper";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");
const FIXTURE_PHRASE = "Digest ingest fixture text";

describe("GET /api/v1/search", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    for (const id of createdIds) {
      await cleanupPaperArtifacts(id);
    }
    await closeDb();
  });

  it("returns empty array with 200 when no chunks are indexed", async () => {
    const db = getSqliteDb();
    db.prepare("DELETE FROM chunk_vectors").run();
    db.prepare("DELETE FROM chunks").run();

    const response = await GET(new Request("http://localhost/api/v1/search?q=anything"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { results: unknown[] };
    expect(body.results).toEqual([]);
  });

  it("returns ranked paperId and snippet; fixture phrase ranks in top 3", async () => {
    const title = `Search fixture ${Date.now()}`;
    const paperId = await seedReadyPaperFromFixture(title, FIXTURE_PDF);
    createdIds.push(paperId);

    const results = await searchLibrary(FIXTURE_PHRASE);
    const topThree = results.slice(0, 3).map((row) => row.paperId);
    expect(topThree).toContain(paperId);
    expect(results[0]).toEqual(
      expect.objectContaining({
        paperId: expect.any(String),
        snippet: expect.any(String),
      }),
    );

    const response = await GET(
      new Request(`http://localhost/api/v1/search?q=${encodeURIComponent(FIXTURE_PHRASE)}`),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { results: Array<{ paperId: string; snippet: string }> };
    expect(body.results.some((row) => row.paperId === paperId)).toBe(true);
    expect(body.results[0]).toHaveProperty("snippet");
  });
});
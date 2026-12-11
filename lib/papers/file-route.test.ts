import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { GET } from "@/app/api/v1/papers/[id]/file/route";
import { closeDb } from "@/db";
import { cleanupPaperArtifacts, seedReadyPaperFromFixture } from "@/lib/test/seed-paper";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

describe("GET /api/v1/papers/:id/file", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    for (const id of createdIds) {
      await cleanupPaperArtifacts(id);
    }
    await closeDb();
  });

  it("returns application/pdf for ready paper", async () => {
    const paperId = await seedReadyPaperFromFixture("File route test", FIXTURE_PDF);
    createdIds.push(paperId);

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: paperId }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.subarray(0, 4).toString("utf8")).toBe("%PDF");
  });
});
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/v1/papers/route";
import { closeDb } from "@/db";
import { cleanupPaperArtifacts } from "@/lib/test/seed-paper";

const MINIMAL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "utf8",
);

function uploadRequest(secret?: string): Request {
  const form = new FormData();
  form.append("file", new File([MINIMAL_PDF], "guard.pdf", { type: "application/pdf" }));
  form.append("title", "Secret guard test");

  const headers: HeadersInit = {};
  if (secret) {
    headers.Authorization = `Bearer ${secret}`;
  }

  return new Request("http://localhost/api/v1/papers", {
    method: "POST",
    headers,
    body: form,
  });
}

describe("INSTANCE_SECRET guard", () => {
  const createdIds: string[] = [];

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    for (const id of createdIds) {
      await cleanupPaperArtifacts(id);
    }
    await closeDb();
  });

  it("allows POST when INSTANCE_SECRET is unset", async () => {
    vi.stubEnv("INSTANCE_SECRET", "");

    const res = await POST(uploadRequest());
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id: string };
    createdIds.push(body.id);
  });

  it("returns 401 for POST without bearer when secret is set", async () => {
    vi.stubEnv("INSTANCE_SECRET", "factory-test-secret");

    const res = await POST(uploadRequest());
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("unauthorized");
  });

  it("returns 201 for POST with valid bearer when secret is set", async () => {
    vi.stubEnv("INSTANCE_SECRET", "factory-test-secret");

    const res = await POST(uploadRequest("factory-test-secret"));
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id: string };
    createdIds.push(body.id);
  });
});
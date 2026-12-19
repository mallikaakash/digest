import { expect, it, vi } from "vitest";
import { connection, credentials } from "./github";
vi.mock("./github-config", () => ({ appSlug: "digest", clientId: "client" }));
it("keeps tokens server-side and fails closed after installation changes", async () => {
  vi.useFakeTimers();
  let count = 1,
    repoId = 42;
  const replies = [
    { device_code: "private-code", user_code: "USER", interval: 5, expires_in: 900 },
    { error: "slow_down" },
    { error: "authorization_pending" },
    { access_token: "secret-token" },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/login/")) return Response.json(replies.shift());
      if (url.endsWith("/user")) return Response.json({ login: "reader" });
      if (url.includes("/repositories?"))
        return Response.json({
          total_count: count,
          repositories: [{ id: repoId, full_name: "reader/my-reading-list" }],
        });
      return Response.json({
        total_count: 1,
        installations: [
          {
            id: 1,
            app_slug: "digest",
            account: { login: "reader" },
            repository_selection: "selected",
            permissions: { contents: "write", metadata: "read" },
          },
        ],
      });
    }),
  );
  try {
    const start = await connection("start", "");
    expect(JSON.stringify(start)).not.toContain("private-code");
    const handle = start.handle!;
    const poll = () => connection("poll", handle);
    expect(await poll()).toEqual({ interval: 5 });
    vi.advanceTimersByTime(5000);
    expect(await poll()).toEqual({ interval: 10 });
    vi.advanceTimersByTime(10000);
    expect(await poll()).toEqual({ interval: 10 });
    vi.advanceTimersByTime(10000);
    count = 2;
    const blocked = await poll();
    expect(blocked.notice).toContain("only digest-papers");
    await expect(credentials(handle)).rejects.toThrow("expired");
    count = 1;
    vi.advanceTimersByTime(15000);
    const ready = await poll();
    expect(JSON.stringify(ready)).not.toContain("secret-token");
    expect(ready.repository).toBe("reader/my-reading-list");
    const key = ready.handle!;
    expect((await credentials(key)).repoId).toBe(42);
    count = 2;
    await expect(credentials(key)).rejects.toThrow("only digest-papers");
    count = 1;
    repoId = 43;
    await expect(credentials(key)).rejects.toThrow("expired");
    await connection("disconnect", key);
    await expect(credentials(key)).rejects.toThrow("expired");
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

import { randomBytes } from "node:crypto";
import { clientId, appSlug } from "./github-config";

export class ConnectionError extends Error {}
type Pending = {
  grant?: { value: string; until: number };
  code: string;
  interval: number;
  next: number;
};
type Connected = { token: string; repoId: number; repository: string };
type State = Pending | Connected;
const host = globalThis as typeof globalThis & { digestGitHub?: Map<string, State> };
const sessions = (host.digestGitHub ??= new Map<string, State>());
function store(state: State, seconds: number) {
  const handle = randomBytes(32).toString("hex");
  sessions.set(handle, state);
  setTimeout(() => sessions.delete(handle), seconds * 1000).unref();
  return handle;
}
async function device(path: string, body: Record<string, string>) {
  const response = await fetch("https://github.com/login/" + path, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({ client_id: clientId, ...body }),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new ConnectionError("GitHub device authorization failed. Check the app configuration.");
  return response.json();
}
async function destination(token: string) {
  async function read<T>(path: string): Promise<T> {
    const r = await fetch("https://api.github.com" + path, {
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new ConnectionError("GitHub access failed. Disconnect and authorize again.");
    return r.json();
  }
  const { login } = await read<{ login: string }>("/user");
  const list = await read<{
    total_count: number;
    installations: {
      id: number;
      app_slug: string;
      account: { login: string };
      repository_selection: string;
      permissions: Record<string, string>;
    }[];
  }>("/user/installations?per_page=2");
  const app = list.installations[0];
  const problem = new ConnectionError(
    "Install the Digest GitHub App on your personal account and select only digest-papers or one other personal repository with Contents read and write access.",
  );
  if (app?.repository_selection === "all")
    throw new ConnectionError(
      "GitHub granted All repositories. Open GitHub installation settings and choose Only select repositories → your personal archive.",
    );
  if (
    list.total_count !== 1 ||
    !app ||
    app.account.login !== login ||
    app.app_slug !== appSlug ||
    app.repository_selection !== "selected" ||
    app.permissions.contents !== "write" ||
    Object.keys(app.permissions).some((k) => !["contents", "metadata"].includes(k))
  )
    throw problem;
  const repos = await read<{
    total_count: number;
    repositories: { id: number; full_name: string }[];
  }>("/user/installations/" + app.id + "/repositories?per_page=2");
  const repo = repos.repositories[0];
  if (
    repos.total_count !== 1 ||
    !repo?.id ||
    !repo.full_name.startsWith(login + "/") ||
    !/^[-\w]+\/[\w.-]{1,100}$/.test(repo.full_name)
  )
    throw problem;
  return { repoId: repo.id, repository: repo.full_name };
}
const expired = () => new ConnectionError("GitHub connection expired. Connect again.");
export async function credentials(handle: string) {
  const s = sessions.get(handle);
  if (!s || !("token" in s)) throw expired();
  const current = await destination(s.token);
  if (
    current.repoId !== s.repoId ||
    current.repository !== s.repository ||
    sessions.get(handle) !== s
  )
    throw expired();
  return s;
}
export async function connection(action: string, handle: string) {
  if (action === "start") {
    const d = await device("device/code", {});
    if (!d.device_code || !d.user_code || !d.expires_in)
      throw new ConnectionError("Enable device flow in the GitHub App settings.");
    const interval = Math.max(5, d.interval || 5);
    return {
      handle: store(
        { code: d.device_code, interval, next: Date.now() + interval * 1000 },
        d.expires_in,
      ),
      userCode: d.user_code,
      interval,
    };
  }
  if (action === "disconnect") {
    sessions.delete(handle);
    return {};
  }
  const s = sessions.get(handle);
  if (!s) throw expired();
  if (action === "status" && "token" in s) return { repository: s.repository, handle };
  if (action !== "poll" || !("code" in s)) throw expired();
  if (Date.now() < s.next) return { interval: s.interval };
  s.next = Date.now() + 1000 * s.interval;
  if (!s.grant) {
    const d = await device("oauth/access_token", {
      device_code: s.code,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    }).catch(() => null);
    if (sessions.get(handle) !== s) throw expired();
    if (!d)
      return { interval: Math.max(s.interval, 10), notice: "GitHub did not respond. Retrying…" };
    if (d.error === "slow_down") {
      s.interval += 5;
      s.next = Date.now() + s.interval * 1000;
    }
    if (d.error === "authorization_pending" || d.error === "slow_down")
      return { interval: s.interval };
    if (!d.access_token) {
      sessions.delete(handle);
      throw new ConnectionError("GitHub authorization declined or expired. Connect again.");
    }
    s.grant = {
      value: d.access_token,
      until: Date.now() + Math.min(d.expires_in || 28800, 28800) * 1000,
    };
  }
  // Keep an unverified grant in pending state only. It cannot be used to archive.
  try {
    const repo = await destination(s.grant.value);
    if (sessions.get(handle) !== s || Date.now() >= s.grant.until) throw expired();
    sessions.delete(handle);
    return {
      repository: repo.repository,
      handle: store({ ...repo, token: s.grant.value }, (s.grant.until - Date.now()) / 1000),
    };
  } catch (e) {
    if (sessions.get(handle) !== s || Date.now() >= s.grant.until) throw expired();
    s.next = Date.now() + 15000;
    return {
      interval: 15,
      notice:
        e instanceof ConnectionError
          ? e.message
          : "Checking the installation again once GitHub responds.",
    };
  }
}

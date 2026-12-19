"use client";
import { useEffect, useState } from "react";
import { requestJson } from "@/components/api";
import { appSlug } from "@/lib/study/github-config";
const key = "digest-github";
type Result = {
  notice?: string;
  handle: string;
  repository?: string;
  userCode?: string;
  interval?: number;
};
export function GitHubConnect({ onChange }: { onChange: (handle: string) => void }) {
  const [state, setState] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const handle = sessionStorage.getItem(key);
    if (handle)
      requestJson<Result>("github", { action: "status", handle })
        .then((r) => {
          if (active) {
            setState(r);
            onChange(handle);
          }
        })
        .catch(() => {
          if (active) sessionStorage.removeItem(key);
        });
    return () => {
      active = false;
    };
  }, [onChange]);
  useEffect(() => {
    if (!state?.userCode) return;
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          const r = await requestJson<Result>("github", { action: "poll", handle: state.handle });
          if (!active) return;
          if (r.repository) {
            sessionStorage.setItem(key, r.handle);
            setState(r);
            onChange(r.handle);
          } else setState({ ...state, notice: r.notice, interval: r.interval });
        } catch (e) {
          if (active) {
            setState(undefined);
            setError(e instanceof Error ? e.message : "Authorization failed.");
          }
        }
      },
      (state.interval || 5) * 1000,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [state, onChange]);
  async function change() {
    setBusy(true);
    setError("");
    try {
      if (state) {
        await requestJson("github", { action: "disconnect", handle: state.handle });
        sessionStorage.removeItem(key);
        setState(undefined);
        onChange("");
      } else setState(await requestJson<Result>("github", { action: "start" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "GitHub unavailable.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      {state?.repository ? (
        <p>
          Connected to <strong>{state.repository}</strong>
        </p>
      ) : state?.notice ? (
        <p role="status">
          {state.notice}{" "}
          <a href="https://github.com/settings/installations" target="_blank" rel="noreferrer">
            Manage installation ↗
          </a>
        </p>
      ) : state?.userCode ? (
        <p role="status">
          Enter <strong>{state.userCode}</strong> at{" "}
          <a href="https://github.com/login/device" target="_blank" rel="noreferrer">
            github.com/login/device ↗
          </a>
          . Waiting for approval…
        </p>
      ) : (
        <ol>
          <li>
            <a href="https://github.com/new?name=digest-papers" target="_blank" rel="noreferrer">
              Create digest-papers ↗
            </a>{" "}
            with a README, or use your existing repo.
          </li>
          <li>
            <a
              href={"https://github.com/apps/" + appSlug + "/installations/new"}
              target="_blank"
              rel="noreferrer"
            >
              Install the GitHub App ↗
            </a>{" "}
            on just one repository you own. You can choose any name.
          </li>
        </ol>
      )}
      <button type="button" disabled={busy} onClick={change}>
        {state?.repository ? "Disconnect" : state ? "Cancel authorization" : "Connect GitHub"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

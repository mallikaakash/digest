"use client";
import { useRef, useState } from "react";
import { requestJson } from "@/components/api";
import { configured } from "@/lib/study/github-config";
import { GitHubConnect } from "./github-connect";
import styles from "./archive.module.css";
type Preview = {
  folder: string;
  repository: string;
  branch: string;
  private: boolean;
  source: string | null;
  files: { name: string; size: number }[];
  confirmation: string;
  url?: string;
};
export function Archive({
  id,
  session,
  previous,
}: {
  id: string;
  session?: string;
  previous?: { repository: string; url: string; reflection: string };
}) {
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState(previous);
  const [preview, setPreview] = useState<Preview>();
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button
        className={styles.launch}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        {saved ? "Update GitHub" : "Add to GitHub"}
      </button>
      <dialog
        className={styles.dialog}
        aria-label="GitHub snapshot"
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setPreview(undefined);
          setError("");
          setCreate(false);
          setOpen(false);
          setHandle("");
          dialog.current?.querySelector("form")?.reset();
        }}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const data = new FormData(e.currentTarget);
            setBusy(true);
            setError("");
            try {
              const result = await requestJson<Preview>("papers/" + id + "/archive", {
                session,
                ...(configured
                  ? { handle }
                  : {
                      repository: String(data.get("repository")).trim(),
                      token: String(data.get("token")).trim(),
                    }),
                reflection: data.get("reflection"),
                includePdf: data.has("pdf"),
                create,
                confirmation: preview?.confirmation,
              });
              if (result.url) {
                setSaved({
                  repository: result.repository,
                  url: result.url,
                  reflection: String(data.get("reflection")),
                });
                dialog.current?.querySelector("form")?.reset();
              }
              setPreview(result);
            } catch (err) {
              setPreview(undefined);
              setError(err instanceof Error ? err.message : "Unable to save.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>{preview?.url ? "Saved to GitHub" : "Save a study snapshot"}</h2>
          {saved && (
            <a href={saved.url} target="_blank" rel="noreferrer">
              View {saved.repository} ↗
            </a>
          )}
          <fieldset hidden={!!preview} disabled={busy}>
            {configured ? (
              open && <GitHubConnect onChange={setHandle} />
            ) : (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={create}
                    onChange={(e) => setCreate(e.target.checked)}
                  />{" "}
                  Create a private repository
                </label>
                <label>
                  Repository name
                  <input
                    required
                    name="repository"
                    defaultValue={saved?.repository.split("/").pop() || "digest-papers"}
                  />
                </label>
                {!create && <small>Use your own initialized repository.</small>}
                <label>
                  GitHub token
                  <input type="password" autoComplete="off" required name="token" />
                </label>
                <small>
                  <a
                    href="https://github.com/settings/personal-access-tokens/new"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Create a fine-grained token ↗
                  </a>{" "}
                  with Contents write access. Creation also needs Administration write access and
                  access to the new repo. Digest uses it for this dialog only.
                </small>
              </>
            )}
            <small>
              Includes the full source index, study notes and chat. Only share material you have
              permission to publish.
            </small>
            <label>
              <input type="checkbox" name="pdf" /> Include the PDF and original source files if
              available
            </label>
            <label>
              What I learned
              <textarea
                name="reflection"
                maxLength={10000}
                key={saved?.reflection}
                defaultValue={saved?.reflection ?? ""}
                placeholder="Add a takeaway for the README…"
              />
            </label>
          </fieldset>
          {preview && !preview.url && (
            <div>
              <strong>
                {preview.private ? "Private" : "PUBLIC · anyone can read this"} ·{" "}
                {preview.repository} {preview.branch}
              </strong>
              <p>{preview.folder}/</p>
              {preview.files.map((f) => (
                <p key={f.name}>
                  {f.name} · {Math.ceil(f.size / 1024)} KB
                </p>
              ))}
              {preview.source && <p>{preview.source}</p>}
              <p>
                Includes the text index, source link, saved notes, drawings, guide,{" "}
                {session ? "comparison chat" : "paper chat"}, goals and quizzes. Check sharing
                rights and any sensitive links. This replaces the listed files. Previous versions
                remain in Git history.
              </p>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <footer>
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>
              {preview?.url ? "Done" : "Cancel"}
            </button>
            {preview && !preview.url && (
              <button type="button" disabled={busy} onClick={() => setPreview(undefined)}>
                Edit
              </button>
            )}
            {!preview?.url && (
              <button disabled={busy || (configured && !handle)}>
                {busy
                  ? "Working…"
                  : !preview
                    ? "Preview"
                    : create
                      ? "Create and save"
                      : preview.private
                        ? "Save snapshot"
                        : "Publish publicly"}
              </button>
            )}
          </footer>
        </form>
      </dialog>
    </>
  );
}

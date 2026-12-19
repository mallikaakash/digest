"use client";
import { useState } from "react";
import Link from "next/link";
import type { getSettingsResponseBody } from "@/lib/settings/effective";
import type { LlmProviderKind, EmbeddingProviderKind } from "@/lib/settings/types";
import { localFetch } from "@/components/api";
import s from "./settings-form.module.css";

type Settings = Awaited<ReturnType<typeof getSettingsResponseBody>>;
type Preset = { name: string; kind: LlmProviderKind; url: string; model: string };
const presets: Preset[] = [
  { name: "Reading only", kind: "disabled", url: "", model: "" },
  { name: "OpenAI", kind: "openai_compatible", url: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  {
    name: "OpenRouter",
    kind: "openai_compatible",
    url: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
  },
  { name: "Anthropic", kind: "anthropic", url: "https://api.anthropic.com/v1", model: "" },
  { name: "Ollama", kind: "ollama", url: "http://127.0.0.1:11434", model: "llama3.2" },
  { name: "LM Studio", kind: "openai_compatible", url: "http://127.0.0.1:1234/v1", model: "" },
  { name: "Custom OpenAI-compatible", kind: "openai_compatible", url: "", model: "" },
];
function presetFor(data: Settings) {
  return (
    presets.find(
      (p) =>
        p.kind === data.llmProvider && (p.url === data.chatBaseUrl || p.kind !== "openai_compatible"),
    ) ?? presets[presets.length - 1]
  );
}
function credentials(key: string, clear: boolean) {
  return key.trim() || (clear ? null : undefined);
}
export function SettingsForm({ initial }: { initial: Settings }) {
  const [saved, setSaved] = useState(initial);
  const [preset, choose] = useState(presetFor(initial));
  const [url, setUrl] = useState(initial.chatBaseUrl);
  const [model, setModel] = useState(initial.chatModel || "");
  const [embedding, setEmbedding] = useState(initial.embeddingProvider);
  const [base, setBase] = useState(initial.embeddingBaseUrl);
  const [embedModel, setEmbedModel] = useState(initial.embeddingModel);
  const [key, setKey] = useState("");
  const [embedKey, setEmbedKey] = useState("");
  const [clear, remove] = useState(false);
  const [clearEmbed, removeEmbed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, status] = useState("");
  const [error, fail] = useState("");
  const off = preset.kind === "disabled";
  const local = embedding === "local";
  const hasKey = saved.apiKeyConfigured && url === saved.chatBaseUrl;
  const hasEmbed = saved.embeddingKeyConfigured && base === saved.embeddingBaseUrl;
  async function save(test: boolean) {
    setBusy(true);
    status("");
    fail("");
    try {
      const response = await localFetch("/api/v1/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          llmProvider: preset.kind,
          chatModel: off ? null : model.trim(),
          chatBaseUrl: off ? null : url.trim(),
          chatApiKey: credentials(key, clear || off || url !== saved.chatBaseUrl),
          embeddingProvider: embedding,
          embeddingBaseUrl: local ? null : base.trim(),
          embeddingModel: local ? null : embedModel.trim(),
          embeddingApiKey: credentials(embedKey, clearEmbed || local || base !== saved.embeddingBaseUrl),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error?.message || "Save failed");
      setSaved(data);
      setKey("");
      setEmbedKey("");
      remove(false);
      removeEmbed(false);
      setUrl(data.chatBaseUrl);
      setBase(data.embeddingBaseUrl);
      status("Saved locally.");
      if (test) {
        status("Saved. Testing both connections…");
        const res = await localFetch("/api/v1/settings/test", { method: "POST" });
        const body = await res.json();
        status("Settings saved.");
        if (!res.ok)
          throw Error(
            [body.chat?.error, body.embedding?.error].filter(Boolean).join(" · ") ||
              "Check the provider settings.",
          );
        status("Connected. " + body.detail);
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to save settings.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        void save((e.nativeEvent as SubmitEvent).submitter?.id === "test");
      }}
    >
      <fieldset disabled={busy} className={s.fieldset}>
        <legend>Chat and study tools</legend>
        <label className={s.field}>
          Provider
          <select
            value={preset.name}
            onChange={(e) => {
              const p = presets.find((p) => p.name === e.target.value)!;
              choose(p);
              setKey("");
              remove(false);
              setUrl(p.url);
              setModel(p.model);
              status("");
              fail("");
            }}
          >
            {presets.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </select>
        </label>
        {off ? (
          <p className={s.hint}>
            Import, search, draw and annotate without a model. Choose a provider later for explanations,
            chat and quizzes.
          </p>
        ) : (
          <>
            <label className={s.field}>
              Chat model
              <input
                required
                pattern=".*\S.*"
                value={model}
                placeholder="Model ID from your provider"
                onChange={(e) => setModel(e.target.value)}
              />
            </label>
            <label className={s.field}>
              Chat base URL
              <input
                type="url"
                required
                value={url}
                placeholder="https://example.org/v1"
                onChange={(e) => {
                  setUrl(e.target.value);
                  setKey("");
                }}
              />
            </label>
            <label className={s.field}>
              Chat API key
              <input
                type="password"
                autoComplete="new-password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={
                  hasKey && !clear ? "Configured · leave blank to keep" : "Optional for local servers"
                }
              />
            </label>
            {hasKey && saved.apiKeySource === "local" && (
              <label>
                <input
                  type="checkbox"
                  checked={clear}
                  onChange={(e) => {
                    remove(e.target.checked);
                    setKey("");
                  }}
                />{" "}
                Remove saved key
              </label>
            )}
            <p className={s.hint}>
              Questions and relevant passages go to this endpoint. Remote requests may cost money.
            </p>
          </>
        )}
      </fieldset>
      <fieldset disabled={busy} className={s.fieldset}>
        <legend>Library indexing</legend>
        <label className={s.field}>
          Search method
          <select
            value={embedding}
            onChange={(e) => {
              const kind = e.target.value as EmbeddingProviderKind;
              setEmbedding(kind);
              setEmbedKey("");
              removeEmbed(false);
              setBase(
                kind === "ollama"
                  ? "http://127.0.0.1:11434"
                  : kind === "local"
                    ? ""
                    : "https://api.openai.com/v1",
              );
              setEmbedModel(
                kind === "ollama"
                  ? "nomic-embed-text"
                  : kind === "local"
                    ? ""
                    : "text-embedding-3-small",
              );
            }}
          >
            <option value="local">Ranked full-text search · offline</option>
            <option value="openai_compatible">OpenAI-compatible embeddings</option>
            <option value="ollama">Ollama embeddings</option>
          </select>
        </label>
        {!local && (
          <>
            <label className={s.field}>
              Embedding model
              <input required value={embedModel} onChange={(e) => setEmbedModel(e.target.value)} />
            </label>
            <label className={s.field}>
              Embedding base URL
              <input
                required
                type="url"
                value={base}
                onChange={(e) => {
                  setBase(e.target.value);
                  setEmbedKey("");
                }}
              />
            </label>
            <label className={s.field}>
              Embedding API key
              <input
                type="password"
                autoComplete="new-password"
                value={embedKey}
                onChange={(e) => setEmbedKey(e.target.value)}
                placeholder={
                  hasEmbed && !clearEmbed
                    ? "Configured · leave blank to keep"
                    : "Optional for local servers"
                }
              />
            </label>
            {hasEmbed && (
              <label>
                <input
                  type="checkbox"
                  checked={clearEmbed}
                  onChange={(e) => {
                    removeEmbed(e.target.checked);
                    setEmbedKey("");
                  }}
                />{" "}
                Remove saved embedding key
              </label>
            )}
            <p className={s.hint}>
              Indexing sends the paper text to this endpoint. Use a provider that supports embeddings.
            </p>
          </>
        )}
        <p className={s.hint}>
          After changing the search method or model, reindex existing papers in the library.
        </p>
      </fieldset>
      <p className={s.hint}>
        Keys entered here are saved in a local, unencrypted secrets file. Only enter keys for endpoints
        you trust. Changing endpoints clears the saved key for that service.
      </p>
      <div className={s.actions}>
        <button disabled={busy} type="submit">
          Save
        </button>
        {(!off || !local) && (
          <button disabled={busy} className={s.secondary} id="test" type="submit">
            Save and test
          </button>
        )}
        <Link href="/library">Open library →</Link>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

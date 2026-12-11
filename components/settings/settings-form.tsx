"use client";

import { useState } from "react";

import styles from "./settings-form.module.css";

type SettingsPayload = {
  llmProvider: "openai_compatible" | "ollama";
  chatModel: string | null;
  chatBaseUrl: string;
  embeddingProvider: "openai_compatible" | "ollama";
  embeddingModel: string;
  apiKeyConfigured: boolean;
  apiKeySource: "env" | "none";
  ollamaDetected: boolean;
};

type Props = {
  initial: SettingsPayload;
};

export function SettingsForm({ initial }: Props) {
  const [llmProvider, setLlmProvider] = useState(initial.llmProvider);
  const [chatModel, setChatModel] = useState(initial.chatModel ?? "");
  const [chatBaseUrl, setChatBaseUrl] = useState(initial.chatBaseUrl);
  const [embeddingProvider, setEmbeddingProvider] = useState(initial.embeddingProvider);
  const [embeddingModel, setEmbeddingModel] = useState(initial.embeddingModel);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(initial.apiKeyConfigured);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function applyProvider(kind: SettingsPayload["llmProvider"]) {
    setLlmProvider(kind);
    setEmbeddingProvider(kind);
    if (kind === "ollama") {
      if (!chatBaseUrl || chatBaseUrl.includes("openai.com")) {
        setChatBaseUrl("http://127.0.0.1:11434");
      }
      if (!embeddingModel || embeddingModel.includes("embedding-3")) {
        setEmbeddingModel("nomic-embed-text");
      }
    }
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          llmProvider,
          chatModel: chatModel.trim() || null,
          chatBaseUrl: chatBaseUrl.trim() || null,
          embeddingProvider,
          embeddingModel: embeddingModel.trim() || null,
        }),
      });
      const body = (await res.json()) as SettingsPayload & { error?: { message: string } };
      if (!res.ok) {
        setMessage(body.error?.message ?? "Save failed");
        return;
      }
      setLlmProvider(body.llmProvider);
      setChatModel(body.chatModel ?? "");
      setChatBaseUrl(body.chatBaseUrl);
      setEmbeddingProvider(body.embeddingProvider);
      setEmbeddingModel(body.embeddingModel);
      setApiKeyConfigured(body.apiKeyConfigured);
      setMessage("Settings saved.");
    } catch {
      setMessage("Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/settings/test", { method: "POST" });
      const body = (await res.json()) as {
        ok?: boolean;
        detail?: string;
        chat?: { ok: boolean; detail?: string; error?: string };
        embedding?: { ok: boolean; detail?: string; error?: string };
        error?: { message: string };
      };
      if (!res.ok) {
        const parts = [
          body.chat?.error ? `Chat: ${body.chat.error}` : null,
          body.embedding?.error ? `Embeddings: ${body.embedding.error}` : null,
        ].filter(Boolean);
        setMessage(parts.join(" · ") || body.error?.message || "Connection test failed");
        return;
      }
      setMessage(
        body.detail ??
          `Chat: ${body.chat?.detail ?? "ok"}; Embeddings: ${body.embedding?.detail ?? "ok"}`,
      );
    } catch {
      setMessage("Connection test failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <fieldset className={styles.fieldset}>
        <legend>Provider</legend>
        <p className={styles.hint}>
          Choose one stack for chat and embeddings.{" "}
          {initial.ollamaDetected ? "Ollama was detected on this machine." : null}
        </p>
        <label className={styles.field}>
          <span>Mode</span>
          <select
            value={llmProvider}
            onChange={(event) =>
              applyProvider(event.target.value as SettingsPayload["llmProvider"])
            }
            data-testid="settings-provider"
          >
            <option value="openai_compatible">OpenAI-compatible (BYOK)</option>
            <option value="ollama">Ollama (local)</option>
          </select>
        </label>
      </fieldset>

      <label className={styles.field}>
        <span>Chat model</span>
        <input
          type="text"
          value={chatModel}
          onChange={(event) => setChatModel(event.target.value)}
          placeholder={llmProvider === "ollama" ? "llama3.2" : "gpt-4o-mini"}
          data-testid="settings-chat-model"
        />
      </label>

      <label className={styles.field}>
        <span>Chat base URL</span>
        <input
          type="url"
          value={chatBaseUrl}
          onChange={(event) => setChatBaseUrl(event.target.value)}
          placeholder={
            llmProvider === "ollama" ? "http://127.0.0.1:11434" : "https://api.openai.com/v1"
          }
          data-testid="settings-base-url"
        />
      </label>

      <label className={styles.field}>
        <span>Embedding model</span>
        <input
          type="text"
          value={embeddingModel}
          onChange={(event) => setEmbeddingModel(event.target.value)}
          placeholder={
            embeddingProvider === "ollama" ? "nomic-embed-text" : "text-embedding-3-small"
          }
          data-testid="settings-embedding-model"
        />
      </label>

      <input type="hidden" name="embeddingProvider" value={embeddingProvider} />

      <p className={styles.hint} data-testid="settings-api-key-hint">
        {llmProvider === "openai_compatible" ? (
          <>
            API key:{" "}
            {apiKeyConfigured
              ? "loaded from OPENAI_API_KEY (not stored in the database)"
              : "set OPENAI_API_KEY in the environment for chat and embeddings"}
          </>
        ) : (
          <>Ollama mode uses your local daemon; no API key is stored in the database.</>
        )}
      </p>

      <div className={styles.actions}>
        <button type="submit" disabled={busy} data-testid="settings-save">
          Save
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={busy}
          onClick={() => void testConnection()}
          data-testid="settings-test"
        >
          Test connection
        </button>
      </div>

      {message ? (
        <p className={styles.status} role="status" data-testid="settings-status">
          {message}
        </p>
      ) : null}
    </form>
  );
}
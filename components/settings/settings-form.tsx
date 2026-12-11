"use client";

import { useState } from "react";

import styles from "./settings-form.module.css";

type SettingsPayload = {
  llmProvider: "openai_compatible" | "ollama";
  chatModel: string | null;
  chatBaseUrl: string;
  apiKeyConfigured: boolean;
  apiKeySource: "env" | "none";
};

type Props = {
  initial: SettingsPayload;
};

export function SettingsForm({ initial }: Props) {
  const [llmProvider, setLlmProvider] = useState(initial.llmProvider);
  const [chatModel, setChatModel] = useState(initial.chatModel ?? "");
  const [chatBaseUrl, setChatBaseUrl] = useState(initial.chatBaseUrl);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(initial.apiKeyConfigured);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      const body = (await res.json()) as { ok?: boolean; detail?: string; error?: { message: string } };
      if (!res.ok) {
        setMessage(body.error?.message ?? "Connection test failed");
        return;
      }
      setMessage(body.detail ?? "Connection OK");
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
      <label className={styles.field}>
        <span>Provider</span>
        <select
          value={llmProvider}
          onChange={(event) =>
            setLlmProvider(event.target.value as SettingsPayload["llmProvider"])
          }
          data-testid="settings-provider"
        >
          <option value="openai_compatible">OpenAI-compatible</option>
          <option value="ollama">Ollama</option>
        </select>
      </label>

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
        <span>Base URL</span>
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

      <p className={styles.hint} data-testid="settings-api-key-hint">
        API key:{" "}
        {apiKeyConfigured
          ? "loaded from OPENAI_API_KEY (not stored in the database)"
          : "set OPENAI_API_KEY in the environment for OpenAI-compatible providers"}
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
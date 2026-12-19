"use client";
import { useEffect, useRef, useState } from "react";
import { requestJson } from "@/components/api";
import styles from "./paper-chat-panel.module.css";

export function VisualIndex({ id, done }: { id: string; done: () => void }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  async function scan() {
    stop.current = false;
    setBusy(true);
    let total = 1;
    try {
      for (let page = 1; page <= total; page++) {
        if (stop.current) {
          setStatus("Paused · resume to continue");
          return;
        }
        setStatus("Reading page " + page + (page > 1 ? " of " + total : "") + "…");
        const response = await requestJson<{ total: number }>("papers/" + id + "/vision", { page });
        total = response.total;
      }
      setStatus("Read " + total + " pages · verify AI readings against the PDF.");
      done();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Unable to read the document.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={styles.guide}>
      <summary>Figures, tables & equations</summary>
      <small>
        Read page images locally with Qwen3-VL. Saved readings become searchable and can be included
        in requests to your configured chat provider.
      </small>
      <div>
        <button
          type="button"
          onClick={() => {
            if (busy) {
              stop.current = true;
              setStatus("Pausing after this page…");
            } else void scan();
          }}
        >
          {busy ? "Pause" : "Read visuals"}
        </button>{" "}
        <a
          href="https://github.com/mallikaakash/digest/blob/main/docs/VISION.md"
          target="_blank"
          rel="noreferrer"
        >
          Local setup ↗
        </a>
      </div>
      <div role="status">{status}</div>
    </details>
  );
}

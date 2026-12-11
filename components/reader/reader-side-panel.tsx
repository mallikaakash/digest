"use client";

import { useState } from "react";

import type { ChatCitation } from "@/lib/chat/types";

import { PaperChatPanel } from "./paper-chat-panel";
import { StudyGoalsPanel } from "./study-goals-panel";

import styles from "./reader-side-panel.module.css";

type TabId = "chat" | "goals";

type ReaderSidePanelProps = {
  paperId: string;
  chatEnabled: boolean;
  onCitationClick: (citation: ChatCitation) => void;
};

export function ReaderSidePanel({
  paperId,
  chatEnabled,
  onCitationClick,
}: ReaderSidePanelProps) {
  const [tab, setTab] = useState<TabId>("chat");

  return (
    <div className={styles.sidePanel}>
      <div className={styles.tabs} role="tablist" aria-label="Reader tools">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "chat"}
          className={tab === "chat" ? styles.tabActive : styles.tab}
          onClick={() => setTab("chat")}
        >
          Chat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "goals"}
          className={tab === "goals" ? styles.tabActive : styles.tab}
          onClick={() => setTab("goals")}
          data-testid="reader-tab-goals"
        >
          Goals
        </button>
      </div>
      <div className={styles.tabPanel}>
        {tab === "chat" ? (
          <PaperChatPanel paperId={paperId} enabled={chatEnabled} onCitationClick={onCitationClick} />
        ) : (
          <StudyGoalsPanel paperId={paperId} enabled={chatEnabled} />
        )}
      </div>
    </div>
  );
}
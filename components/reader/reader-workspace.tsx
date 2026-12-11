"use client";

import { useState } from "react";

import type { ChatCitation } from "@/lib/chat/types";

import { ReaderSidePanel } from "./reader-side-panel";
import { PdfViewer } from "./pdf-viewer";

import styles from "./reader-workspace.module.css";

type ReaderWorkspaceProps = {
  paperId: string;
  fileUrl: string;
  chatEnabled: boolean;
};

export function ReaderWorkspace({ paperId, fileUrl, chatEnabled }: ReaderWorkspaceProps) {
  const [focusPage, setFocusPage] = useState(1);

  function handleCitationClick(citation: ChatCitation) {
    const page = citation.page && citation.page > 0 ? citation.page : 1;
    setFocusPage(page);
    document.getElementById("pdf-viewer-anchor")?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }

  return (
    <div className={styles.workspace}>
      <div className={styles.pdfColumn} id="pdf-viewer-anchor">
        <PdfViewer paperId={paperId} fileUrl={fileUrl} pageNumber={focusPage} />
      </div>
      <ReaderSidePanel
        paperId={paperId}
        chatEnabled={chatEnabled}
        onCitationClick={handleCitationClick}
      />
    </div>
  );
}
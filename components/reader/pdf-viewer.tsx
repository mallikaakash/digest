"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./pdf-viewer.module.css";

type PdfViewerProps = {
  paperId: string;
  fileUrl: string;
};

export function PdfViewer({ paperId, fileUrl }: PdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pageLabel, setPageLabel] = useState("Loading PDF…");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function renderFirstPage(): Promise<void> {
      setError(null);
      setPageLabel("Loading PDF…");

      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const task = pdfjs.getDocument({
          url: fileUrl,
          withCredentials: true,
        });
        const pdf = await task.promise;
        if (cancelled) {
          return;
        }

        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: 1.25 });
        const canvas = canvasRef.current;
        if (!canvas) {
          return;
        }

        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas is not available");
        }

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({
          canvasContext: context,
          viewport,
          canvas,
        }).promise;

        if (!cancelled) {
          setPageLabel(`Page 1 of ${pdf.numPages}`);
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : "Failed to render PDF";
          setError(message);
          setPageLabel("Could not render PDF");
        }
      }
    }

    void renderFirstPage();

    return () => {
      cancelled = true;
    };
  }, [fileUrl, paperId]);

  return (
    <section className={styles.viewer} data-testid="pdf-viewer-root" aria-label="PDF viewer">
      <div className={styles.toolbar}>{pageLabel}</div>
      {error ? <p className={styles.error}>{error}</p> : null}
      <canvas ref={canvasRef} className={styles.canvas} data-testid="pdf-viewer-canvas" />
    </section>
  );
}
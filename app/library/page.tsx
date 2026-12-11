import Link from "next/link";

import { IngestBadge } from "@/components/library/ingest-badge";
import { listPapersForLibrary } from "@/lib/papers/list";

import styles from "./library.module.css";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const papers = await listPapersForLibrary();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            digest
          </Link>
          <nav className={styles.nav} aria-label="Primary">
            <Link href="/library">Library</Link>
            <Link href="/settings">Settings</Link>
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.titleRow}>
          <h1>Library</h1>
          <span className={styles.count}>
            {papers.length} paper{papers.length === 1 ? "" : "s"}
          </span>
        </div>

        {papers.length === 0 ? (
          <div className={styles.empty}>
            <p>
              <strong>No papers yet.</strong> Import via API:{" "}
              <code>POST /api/v1/papers</code> with an arXiv ID or PDF upload.
            </p>
          </div>
        ) : (
          <div className={styles.grid}>
            {papers.map((paper) => (
              <Link
                key={paper.id}
                href={`/papers/${paper.id}`}
                className={styles.card}
                data-testid={`paper-card-${paper.id}`}
              >
                <div className={styles.cardHeader}>
                  <IngestBadge status={paper.ingestStatus} />
                  <span className={styles.meta}>{paper.source}</span>
                </div>
                <h2 className={styles.cardTitle} data-testid="paper-card-title">
                  {paper.title}
                </h2>
                <div className={styles.meta}>
                  {paper.arxivId ? <span>arXiv:{paper.arxivId}</span> : null}
                  <span>Updated {paper.updatedAt.toLocaleString()}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

import { ReaderWorkspace } from "@/components/reader/reader-workspace";
import { IngestBadge } from "@/components/library/ingest-badge";
import { getDb } from "@/db";
import { papers } from "@/db/schema/papers";

import styles from "./reader.module.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

export default async function PaperReaderPage({ params }: PageProps) {
  const { id } = await params;
  const db = getDb();
  const [paper] = await db
    .select({
      id: papers.id,
      title: papers.title,
      ingestStatus: papers.ingestStatus,
    })
    .from(papers)
    .where(eq(papers.id, id))
    .limit(1);

  if (!paper) {
    notFound();
  }

  const canRenderPdf = paper.ingestStatus === "ready";

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerMain}>
          <Link href="/library" className={styles.back}>
            ← Library
          </Link>
          <h1 className={styles.title}>{paper.title}</h1>
        </div>
        <IngestBadge status={paper.ingestStatus} />
      </header>
      <main className={styles.main}>
        {canRenderPdf ? (
          <ReaderWorkspace
            paperId={paper.id}
            fileUrl={`/api/v1/papers/${paper.id}/file`}
            chatEnabled
          />
        ) : (
          <p className={styles.notice}>
            PDF will appear after ingest completes. Run{" "}
            <code>POST /api/v1/papers/{paper.id}/ingest</code>.
          </p>
        )}
      </main>
    </div>
  );
}
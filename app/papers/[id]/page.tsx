import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

import { getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import { IngestBadge } from "@/components/library/ingest-badge";

import styles from "./reader-stub.module.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

export default async function PaperReaderStubPage({ params }: PageProps) {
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

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link href="/library" className={styles.back}>
          ← Library
        </Link>
        <IngestBadge status={paper.ingestStatus} />
      </header>
      <main className={styles.main}>
        <h1>{paper.title}</h1>
        <p className={styles.note}>PDF reader and chat arrive in US-009+.</p>
      </main>
    </div>
  );
}
import { current } from "@/lib/indexing/source";
import { Archive } from "@/components/reader/archive";
import { dialogue } from "@/lib/study/guide";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReaderWorkspace } from "@/components/reader/reader-workspace";
import { findPapersByIds } from "@/lib/papers/repository";
import { getSessionPaperIds } from "@/lib/chat/sessions";
import { getDb } from "@/db";
import type { Mark } from "@/lib/annotations";
import type { ChatCitation } from "@/lib/chat/types";
import styles from "./reader.module.css";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ session?: string }> };
export default async function PaperReaderPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { session } = await searchParams;
  const ids = typeof session === "string" && session ? await getSessionPaperIds(session) : [id];
  if (!ids?.includes(id)) notFound();
  const db = getDb();
  const papers = findPapersByIds(ids).map((p) => {
    const rows = db
      .prepare("SELECT body FROM annotations WHERE paper_id=? ORDER BY rowid")
      .all(p.id) as { body: string }[];
    return {
      id: p.id,
      hasPdf: !!p.filePath,
      hasSource: !!current(p.id),
      canFetch: !!p.arxivId,
      title: p.title,
      lastPage: (
        db.prepare("SELECT page FROM reading_progress WHERE paper_id=?").get(p.id) as
          { page: number } | undefined
      )?.page,
      status: p.ingestStatus,
      marks: rows.map((r) => JSON.parse(r.body) as Mark),
    };
  });
  if (!papers.length) notFound();
  const rows = session
    ? (db
        .prepare("SELECT role,content,citations FROM messages WHERE thread_id=? ORDER BY rowid")
        .all(session) as { role: "user" | "assistant"; content: string; citations: string }[])
    : [];
  const history = !session
    ? dialogue(id)
    : rows.map((r) => ({ ...r, citations: JSON.parse(r.citations) as ChatCitation[] }));
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link href="/library" className={styles.back}>
          ← Library
        </Link>
        <h1 className={styles.title}>{session ? "Compare papers" : papers[0].title}</h1>

        <Archive
          key={session || id}
          session={session}
          id={id}
          previous={
            session
              ? undefined
              : (db
                  .prepare("SELECT repository,url,reflection FROM paper_archives WHERE paper_id=?")
                  .get(id) as { repository: string; url: string; reflection: string } | undefined)
          }
        />
        <Link href="/settings">Settings</Link>
      </header>
      <main className={styles.main}>
        <ReaderWorkspace
          key={session || id}
          papers={papers}
          initial={id}
          session={session}
          history={history}
        />
      </main>
    </div>
  );
}

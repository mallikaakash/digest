import Link from "next/link";

import { Library } from "./library";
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
        <Library papers={papers} />
      </main>
    </div>
  );
}

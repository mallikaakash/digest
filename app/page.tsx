import Link from "next/link";

import styles from "./home.module.css";

export default function HomePage() {
  return (
    <main className={styles.main}>
      <p className={styles.eyebrow}>Self-hosted research study</p>
      <h1>digest</h1>
      <p className={styles.lead}>
        Import arXiv papers or PDFs, ingest them locally, and study with cited AI — no accounts,
        no billing.
      </p>
      <Link href="/library" className={styles.cta}>
        Open library
      </Link>
    </main>
  );
}
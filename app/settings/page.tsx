import Link from "next/link";

import { SettingsForm } from "@/components/settings/settings-form";
import { getSettingsResponseBody } from "@/lib/settings/effective";

import styles from "./settings.module.css";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const initial = await getSettingsResponseBody();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            digest
          </Link>
          <nav className={styles.nav} aria-label="Primary">
            <Link href="/library">Library</Link>
            <Link href="/settings" data-testid="nav-settings">
              Settings
            </Link>
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        <h1>LLM settings</h1>
        <p className={styles.lead}>
          Configure chat and embedding models for ingest, search, and cited study flows. API keys
          stay in environment variables; URLs and model names are stored in your local SQLite data
          directory.
        </p>
        <SettingsForm initial={initial} />
      </main>
    </div>
  );
}
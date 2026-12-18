import { AppHeader } from "@/components/app-header";
import Link from "next/link";

import { SettingsForm } from "@/components/settings/settings-form";
import { getSettingsResponseBody } from "@/lib/settings/effective";

import styles from "./settings.module.css";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const initial = await getSettingsResponseBody();

  return (
    <div className={styles.shell}>
      <AppHeader current="settings" />
      <main className={styles.main}>
        <h1>{initial.configured ? "Model settings" : "Welcome to Digest"}</h1>
        <p className={styles.lead}>
          Start with <Link href="/library">your library</Link> or connect a model. Chat and search can
          use different providers.
        </p>
        <SettingsForm initial={initial} />
      </main>
    </div>
  );
}

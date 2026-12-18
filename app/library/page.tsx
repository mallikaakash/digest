import { AppHeader } from "@/components/app-header";

import { Library } from "./library";
import { listPapersForLibrary } from "@/lib/papers/list";

import styles from "./library.module.css";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const papers = await listPapersForLibrary();

  return (
    <div className={styles.shell}>
      <AppHeader current="library" />
      <main className={styles.main}>
        <Library papers={papers} />
      </main>
    </div>
  );
}

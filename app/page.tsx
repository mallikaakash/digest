import Link from "next/link";
import { AppHeader, PaperStack } from "@/components/app-header";
import styles from "./home.module.css";

export default function HomePage() {
  return (
    <>
      <AppHeader />
      <main className={styles.hero}>
        <PaperStack />
        <div>
          <h1>Read papers.<br /><em>Think deeper.</em></h1>
          <p>Read, annotate and search your papers offline. Connect a model for cited answers and quizzes.</p>
          <div className={styles.actions}>
            <Link href="/library" className="primary" data-testid="landing-primary-cta">Open library →</Link>
            <Link href="/settings">Model settings</Link>
          </div>
        </div>
        <PaperStack />
      </main>
    </>
  );
}

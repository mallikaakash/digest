import Link from "next/link";

import styles from "./home.module.css";

const FEATURES = [
  {
    title: "Cited study chat",
    body: "Ask questions on one paper and jump from citation chips to the PDF page.",
  },
  {
    title: "Study goals",
    body: "Generate learning objectives per paper and track completion locally.",
  },
  {
    title: "Quizzes from your PDFs",
    body: "Multiple-choice checks with explanations grounded in ingested chunks.",
  },
  {
    title: "Multi-paper compare",
    body: "Chat across up to three papers with color-coded citations per source.",
  },
  {
    title: "Library search",
    body: "Hybrid keyword and vector search over chunks you ingested.",
  },
  {
    title: "Self-hosted by default",
    body: "Your papers stay on your machine. Bring your own model key or use Ollama.",
  },
];

export default function HomePage() {
  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <span className={styles.logo}>digest</span>
        <nav className={styles.topNav} aria-label="Marketing">
          <Link href="/library">Library</Link>
          <Link href="/settings">Settings</Link>
        </nav>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.heroInner}>
            <p className={styles.eyebrow}>Open-source · self-hosted</p>
            <h1>
              Read research with{" "}
              <span className={styles.highlight}>cited</span> AI — on your machine.
            </h1>
            <p className={styles.lead}>
              Import arXiv papers or PDFs, ingest them locally, and study with grounded chat,
              goals, and quizzes. No accounts and no payment flows in this app.
            </p>
            <div className={styles.chips} aria-label="Highlights">
              <span className={styles.chipAccent}>Grounded answers</span>
              <span className={styles.chip}>Your library only</span>
              <span className={styles.chip}>BYOK or Ollama</span>
            </div>
            <div className={styles.heroCtas}>
              <Link href="/library" className={styles.ctaPrimary} data-testid="landing-primary-cta">
                Add your first paper
              </Link>
              <a href="#features" className={styles.ctaGhost}>
                See what ships
              </a>
            </div>
          </div>
        </section>

        <section className={styles.problem}>
          <div className={styles.sectionInner}>
            <h2>The reading stack is broken for speed readers</h2>
            <p>
              Papers are long, prerequisites are uneven, and skimming without verification wastes
              time. digest keeps the PDF as source of truth while AI explains claims with citations
              you can click back into the document.
            </p>
          </div>
        </section>

        <section id="features" className={styles.features}>
          <div className={styles.sectionInner}>
            <h2>What you can do today</h2>
            <p className={styles.sectionLead}>
              MVP features from the factory queue — real surfaces, no mock metrics.
            </p>
            <ul className={styles.featureGrid}>
              {FEATURES.map((feature) => (
                <li key={feature.title} className={styles.featureCard}>
                  <h3>{feature.title}</h3>
                  <p>{feature.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={styles.closer}>
          <div className={styles.sectionInner}>
            <h2>Start with your library</h2>
            <p>Upload a PDF or import from arXiv, run ingest, then open the reader.</p>
            <Link href="/library" className={styles.ctaPrimary}>
              Open library
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>Study aids — verify every claim against the PDF.</p>
      </footer>
    </div>
  );
}
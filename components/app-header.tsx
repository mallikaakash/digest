import Link from "next/link";

export function AppHeader({ current }: { current?: "library" | "settings" }) {
  return (
    <header className="appHeader">
      <div>
        <Link href="/" className="wordmark">
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 36 36">
            <path fill="#fafafa" d="M2 6 16 11v21L2 26z" />
            <path fill="#aaa" d="m19 11 15-5v20l-15 6z" />
            <path fill="#ddd" d="M8 1.5 22 6l-5 2L8 5zM24 2l6 2-5 2-6-2z" />
          </svg>
          Digest
        </Link>
        <nav aria-label="Primary">
          <Link href="/library" aria-current={current === "library" ? "page" : undefined}>Library</Link>
          <Link href="/settings" data-testid="nav-settings" aria-current={current === "settings" ? "page" : undefined}>Settings</Link>
        </nav>
      </div>
    </header>
  );
}

export function PaperStack() {
  return (
    <svg className="paperStack" aria-hidden="true" viewBox="0 0 316 245" fill="none">
      {[72, 48, 24, 0].map((offset) => (
        <g key={offset} transform={`translate(180 ${offset + 3}) matrix(.866 .5 -.866 .5 0 0)`}>
          <rect width="148" height="188" fill={offset ? "#111" : "#1b1b1b"} stroke={offset ? "#666" : "#999"} />
          {!offset && <>
            <path d="M16 20H98M16 28H70" stroke="#bbb" strokeWidth="3" />
            <path d="M16 38H132" stroke="#777" />
            {[16, 79].map((x) => (
              <g key={x} transform={`translate(${x} 50)`} stroke="#888">
                {Array.from({length: 20}, (_, i) => (
                  <path key={i} d={`M0 ${6*i}h${i % 7 === 6 ? 32 : 51 - i % 5}`} />
                ))}
              </g>
            ))}
          </>}
        </g>
      ))}
    </svg>
  );
}

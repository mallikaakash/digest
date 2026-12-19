import Image from "next/image";
import mark from "@/website/assets/mark.svg";
import Link from "next/link";

export function AppHeader({ current }: { current?: "library" | "settings" }) {
  return (
    <header className="appHeader">
      <div>
        <Link href="/" className="wordmark">
          <Image src={mark} alt="" width={32} height={32} unoptimized />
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

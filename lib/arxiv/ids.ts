/** New-style (2015+) and legacy arXiv identifier shapes. */
const NEW_ARXIV_ID = /^\d{4}\.\d{4,5}(v\d+)?$/i;
const LEGACY_ARXIV_ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*\/\d{7}(v\d+)?$/i;

export function normalizeArxivId(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const withoutPrefix = trimmed.replace(/^arxiv:/i, "");
  const absMatch = withoutPrefix.match(
    /(?:arxiv\.org\/abs\/|export\.arxiv\.org\/abs\/)(.+)$/i,
  );
  const candidate = (absMatch?.[1] ?? withoutPrefix).replace(/\/pdf$/, "");
  const base = candidate.split("v")[0]?.split("/").pop() ?? candidate;

  if (NEW_ARXIV_ID.test(candidate) || LEGACY_ARXIV_ID.test(candidate)) {
    return candidate.toLowerCase();
  }
  if (NEW_ARXIV_ID.test(base)) {
    return base.toLowerCase();
  }
  return null;
}

export function isValidArxivId(id: string): boolean {
  return NEW_ARXIV_ID.test(id) || LEGACY_ARXIV_ID.test(id);
}
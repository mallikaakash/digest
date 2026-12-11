/** Pick a verbatim quote from chunk text that is useful for citations (substring guarantee). */
export function verbatimQuoteFromChunk(content: string, query: string, maxLen = 200): string {
  const trimmed = content.trim();
  if (!trimmed) {
    return "";
  }

  const lowerContent = trimmed.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const index = lowerContent.indexOf(lowerQuery);
  if (index >= 0 && query.length > 0) {
    const start = Math.max(0, index);
    const end = Math.min(trimmed.length, start + maxLen);
    return trimmed.slice(start, end);
  }

  if (trimmed.length <= maxLen) {
    return trimmed;
  }
  return trimmed.slice(0, maxLen);
}
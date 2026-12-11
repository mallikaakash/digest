export type ArxivMetadata = {
  title: string;
  authors: string;
  abstract: string;
};

export class ArxivClientError extends Error {
  constructor(
    message: string,
    readonly code: "not_found" | "fetch_failed" | "invalid_response",
  ) {
    super(message);
    this.name = "ArxivClientError";
  }
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const match = block.match(re);
  return match ? decodeXml(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/, "$1")) : null;
}

export async function fetchArxivMetadata(arxivId: string): Promise<ArxivMetadata> {
  const url = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": "digest/0.1 (self-hosted; contact: local)" },
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ArxivClientError("Failed to reach arXiv API", "fetch_failed");
  }

  if (!response.ok) {
    throw new ArxivClientError(`arXiv API returned ${response.status}`, "fetch_failed");
  }

  const xml = await response.text();
  const totalMatch = xml.match(/<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/i);
  const total = totalMatch ? Number(totalMatch[1]) : 0;
  if (!Number.isFinite(total) || total < 1) {
    throw new ArxivClientError(`No paper found for id ${arxivId}`, "not_found");
  }

  const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/i);
  if (!entryMatch) {
    throw new ArxivClientError("Unexpected arXiv API response", "invalid_response");
  }

  const entry = entryMatch[1];
  const title = extractTag(entry, "title");
  const summary = extractTag(entry, "summary");
  if (!title) {
    throw new ArxivClientError("Missing title in arXiv response", "invalid_response");
  }

  const authorNames: string[] = [];
  const authorRe = /<author>\s*<name>([\s\S]*?)<\/name>\s*<\/author>/gi;
  let authorMatch: RegExpExecArray | null;
  while ((authorMatch = authorRe.exec(entry)) !== null) {
    authorNames.push(decodeXml(authorMatch[1]));
  }

  return {
    title,
    authors: authorNames.join(", "),
    abstract: summary ?? "",
  };
}

export async function downloadArxivPdf(arxivId: string, destinationPath: string): Promise<void> {
  const fs = await import("node:fs/promises");
  const pdfUrl = `https://arxiv.org/pdf/${encodeURIComponent(arxivId)}.pdf`;
  let response: Response;
  try {
    response = await fetch(pdfUrl, {
      headers: { "User-Agent": "digest/0.1 (self-hosted; contact: local)" },
      redirect: "follow",
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ArxivClientError("Failed to download PDF from arXiv", "fetch_failed");
  }

  if (!response.ok) {
    throw new ArxivClientError(`PDF download failed with ${response.status}`, "fetch_failed");
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1024 || !buffer.subarray(0, 5).toString("utf8").startsWith("%PDF")) {
    throw new ArxivClientError("Downloaded file is not a valid PDF", "invalid_response");
  }

  await fs.writeFile(destinationPath, buffer);
}
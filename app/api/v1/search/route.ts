import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/errors";
import { parseSearchQuery, searchLibrary } from "@/lib/search/library-search";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = parseSearchQuery(searchParams.get("q"));
  if (!query) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchLibrary(query);
    return NextResponse.json({
      results: results.map(({ paperId, snippet }) => ({ paperId, snippet })),
    });
  } catch {
    return apiError(503, "search_unavailable", "Library search is temporarily unavailable");
  }
}
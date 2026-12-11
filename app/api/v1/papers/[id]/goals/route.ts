import { NextResponse } from "next/server";

import { listStudyGoalsForPaper } from "@/lib/study-goals/store";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const goals = await listStudyGoalsForPaper(id);
  return NextResponse.json({ goals });
}
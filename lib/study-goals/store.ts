import { asc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { studyGoals } from "@/db/schema/study-goals";

import type { StudyGoalDto } from "./types";

function mapRow(row: typeof studyGoals.$inferSelect): StudyGoalDto {
  return {
    id: row.id,
    paperId: row.paperId,
    title: row.title,
    description: row.description,
    completed: row.completed,
    sortOrder: row.sortOrder,
  };
}

export async function listStudyGoalsForPaper(paperId: string): Promise<StudyGoalDto[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(studyGoals)
    .where(eq(studyGoals.paperId, paperId))
    .orderBy(asc(studyGoals.sortOrder), asc(studyGoals.createdAt));
  return rows.map(mapRow);
}

export async function replaceStudyGoalsForPaper(
  paperId: string,
  goals: Array<{ title: string; description?: string | null }>,
): Promise<StudyGoalDto[]> {
  const db = getDb();
  await db.delete(studyGoals).where(eq(studyGoals.paperId, paperId));

  if (goals.length === 0) {
    return [];
  }

  const now = new Date();
  await db.insert(studyGoals).values(
    goals.map((goal, index) => ({
      paperId,
      title: goal.title,
      description: goal.description ?? null,
      completed: false,
      sortOrder: index,
      updatedAt: now,
    })),
  );

  return listStudyGoalsForPaper(paperId);
}

export async function setStudyGoalCompleted(
  goalId: string,
  completed: boolean,
): Promise<StudyGoalDto | null> {
  const db = getDb();
  const [row] = await db
    .update(studyGoals)
    .set({ completed, updatedAt: new Date() })
    .where(eq(studyGoals.id, goalId))
    .returning();
  return row ? mapRow(row) : null;
}

export async function getStudyGoalById(goalId: string): Promise<StudyGoalDto | null> {
  const db = getDb();
  const [row] = await db.select().from(studyGoals).where(eq(studyGoals.id, goalId)).limit(1);
  return row ? mapRow(row) : null;
}
import { randomUUID } from "node:crypto";

import { getDb } from "@/db";

import type { StudyGoalDto } from "./types";

type StudyGoalSqlRow = {
  id: string;
  paper_id: string;
  title: string;
  description: string | null;
  completed: number;
  sort_order: number;
};

function mapRow(row: StudyGoalSqlRow): StudyGoalDto {
  return {
    id: row.id,
    paperId: row.paper_id,
    title: row.title,
    description: row.description,
    completed: row.completed === 1,
    sortOrder: row.sort_order,
  };
}

export async function listStudyGoalsForPaper(paperId: string): Promise<StudyGoalDto[]> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM study_goals WHERE paper_id = ? ORDER BY sort_order ASC, created_at ASC`,
    )
    .all(paperId) as StudyGoalSqlRow[];
  return rows.map(mapRow);
}

export async function replaceStudyGoalsForPaper(
  paperId: string,
  goals: Array<{ title: string; description?: string | null }>,
): Promise<StudyGoalDto[]> {
  const db = getDb();
  db.prepare("DELETE FROM study_goals WHERE paper_id = ?").run(paperId);

  if (goals.length === 0) {
    return [];
  }

  const insert = db.prepare(
    `INSERT INTO study_goals (id, paper_id, title, description, completed, sort_order)
     VALUES (?, ?, ?, ?, 0, ?)`,
  );
  const run = db.transaction((items: typeof goals) => {
    items.forEach((goal, index) => {
      insert.run(randomUUID(), paperId, goal.title, goal.description ?? null, index);
    });
  });
  run(goals);

  return listStudyGoalsForPaper(paperId);
}

export async function setStudyGoalCompleted(
  goalId: string,
  completed: boolean,
): Promise<StudyGoalDto | null> {
  const db = getDb();
  db.prepare(
    `UPDATE study_goals SET completed = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(completed ? 1 : 0, goalId);
  return getStudyGoalById(goalId);
}

export async function getStudyGoalById(goalId: string): Promise<StudyGoalDto | null> {
  const db = getDb();
  const row = db.prepare("SELECT * FROM study_goals WHERE id = ?").get(goalId) as
    | StudyGoalSqlRow
    | undefined;
  return row ? mapRow(row) : null;
}

export function clearStudyGoalsTable(): void {
  getDb().prepare("DELETE FROM study_goals").run();
}
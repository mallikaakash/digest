import { randomUUID } from "node:crypto";

import { getDb } from "@/db";

import type {
  QuizQuestionInput,
  QuizQuestionPublic,
  QuizSubmitAnswer,
  QuizSubmitResponse,
} from "./types";

type QuizQuestionSqlRow = {
  id: string;
  quiz_id: string;
  prompt: string;
  choices: string;
  correct_index: number;
  explanation: string;
  chunk_id: string | null;
  sort_order: number;
};

export type { QuizQuestionInput } from "./types";

export async function replaceQuizForPaper(
  paperId: string,
  questions: QuizQuestionInput[],
): Promise<{ quizId: string; questions: QuizQuestionPublic[] }> {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM quizzes WHERE paper_id = ?")
    .all(paperId) as Array<{ id: string }>;
  for (const row of existing) {
    db.prepare("DELETE FROM quizzes WHERE id = ?").run(row.id);
  }

  const quizId = randomUUID();
  db.prepare("INSERT INTO quizzes (id, paper_id) VALUES (?, ?)").run(quizId, paperId);

  const insertQuestion = db.prepare(
    `INSERT INTO quiz_questions
      (id, quiz_id, prompt, choices, correct_index, explanation, chunk_id, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const run = db.transaction((items: QuizQuestionInput[]) => {
    items.forEach((question, index) => {
      insertQuestion.run(
        randomUUID(),
        quizId,
        question.prompt,
        JSON.stringify(question.choices),
        question.correctIndex,
        question.explanation,
        question.chunkId ?? null,
        index,
      );
    });
  });
  run(questions);

  const rows = db
    .prepare(
      `SELECT id, prompt, choices FROM quiz_questions WHERE quiz_id = ? ORDER BY sort_order ASC`,
    )
    .all(quizId) as Array<{ id: string; prompt: string; choices: string }>;

  return {
    quizId,
    questions: rows.map((row) => ({
      id: row.id,
      prompt: row.prompt,
      choices: JSON.parse(row.choices) as string[],
    })),
  };
}

export async function getQuizWithQuestions(quizId: string) {
  const db = getDb();
  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(quizId) as
    | { id: string; paper_id: string }
    | undefined;
  if (!quiz) {
    return null;
  }

  const questions = db
    .prepare("SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY sort_order ASC")
    .all(quizId) as QuizQuestionSqlRow[];

  return {
    quiz: { id: quiz.id, paperId: quiz.paper_id },
    questions: questions.map((row) => ({
      id: row.id,
      prompt: row.prompt,
      choices: JSON.parse(row.choices) as string[],
      correctIndex: row.correct_index,
      explanation: row.explanation,
      chunkId: row.chunk_id,
      sortOrder: row.sort_order,
    })),
  };
}

export async function submitQuiz(
  quizId: string,
  answers: QuizSubmitAnswer[],
): Promise<QuizSubmitResponse | null> {
  const payload = await getQuizWithQuestions(quizId);
  if (!payload) {
    return null;
  }

  const results: QuizSubmitResponse["results"] = [];
  let score = 0;

  for (const question of payload.questions) {
    const answer = answers.find((item) => item.questionId === question.id);
    const choiceIndex = answer?.choiceIndex ?? -1;
    const correct = choiceIndex === question.correctIndex;
    if (correct) {
      score += 1;
    }

    const item: QuizSubmitResponse["results"][number] = {
      questionId: question.id,
      correct,
      choiceIndex,
    };
    if (!correct) {
      item.explanation = question.explanation;
    }
    results.push(item);
  }

  const db = getDb();
  const attemptId = randomUUID();
  db.prepare(
    `INSERT INTO quiz_attempts (id, quiz_id, answers, score, total) VALUES (?, ?, ?, ?, ?)`,
  ).run(attemptId, quizId, JSON.stringify(answers), score, payload.questions.length);

  return {
    attemptId,
    score,
    total: payload.questions.length,
    results,
  };
}

export function clearQuizzesTables(): void {
  const db = getDb();
  db.prepare("DELETE FROM quiz_attempts").run();
  db.prepare("DELETE FROM quiz_questions").run();
  db.prepare("DELETE FROM quizzes").run();
}
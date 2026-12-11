import { asc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { quizAttempts, quizQuestions, quizzes } from "@/db/schema/quizzes";

import type { QuizQuestionPublic, QuizSubmitAnswer, QuizSubmitResponse } from "./types";

export type QuizQuestionInput = {
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  chunkId?: string | null;
};

export async function replaceQuizForPaper(
  paperId: string,
  questions: QuizQuestionInput[],
): Promise<{ quizId: string; questions: QuizQuestionPublic[] }> {
  const db = getDb();
  const existing = await db.select({ id: quizzes.id }).from(quizzes).where(eq(quizzes.paperId, paperId));
  for (const row of existing) {
    await db.delete(quizzes).where(eq(quizzes.id, row.id));
  }

  const [quiz] = await db.insert(quizzes).values({ paperId }).returning();

  await db.insert(quizQuestions).values(
    questions.map((question, index) => ({
      quizId: quiz.id,
      prompt: question.prompt,
      choices: question.choices,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      chunkId: question.chunkId ?? null,
      sortOrder: index,
    })),
  );

  const rows = await db
    .select({
      id: quizQuestions.id,
      prompt: quizQuestions.prompt,
      choices: quizQuestions.choices,
    })
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quiz.id))
    .orderBy(asc(quizQuestions.sortOrder));

  return {
    quizId: quiz.id,
    questions: rows.map((row) => ({
      id: row.id,
      prompt: row.prompt,
      choices: row.choices,
    })),
  };
}

export async function getQuizWithQuestions(quizId: string) {
  const db = getDb();
  const [quiz] = await db.select().from(quizzes).where(eq(quizzes.id, quizId)).limit(1);
  if (!quiz) {
    return null;
  }

  const questions = await db
    .select()
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quizId))
    .orderBy(asc(quizQuestions.sortOrder));

  return { quiz, questions };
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
  const [attempt] = await db
    .insert(quizAttempts)
    .values({
      quizId,
      answers,
      score,
      total: payload.questions.length,
    })
    .returning();

  return {
    attemptId: attempt.id,
    score,
    total: payload.questions.length,
    results,
  };
}
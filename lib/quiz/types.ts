export type QuizQuestionInput = {
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  chunkId?: string | null;
};

export type QuizQuestionPublic = {
  citation?: import("@/lib/chat/types").ChatCitation;
  id: string;
  prompt: string;
  choices: string[];
};

export type QuizGenerateResponse = {
  quizId: string;
  questions: QuizQuestionPublic[];
};

export type QuizSubmitAnswer = {
  questionId: string;
  choiceIndex: number;
};

export type QuizSubmitResultItem = {
  questionId: string;
  correct: boolean;
  choiceIndex: number;
  explanation?: string;
};

export type QuizSubmitResponse = {
  attemptId: string;
  score: number;
  total: number;
  results: QuizSubmitResultItem[];
};

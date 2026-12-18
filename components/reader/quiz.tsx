import { useState } from "react";
import { requestJson } from "@/components/api";
import type { QuizGenerateResponse, QuizSubmitResponse } from "@/lib/quiz/types";
import type { ChatCitation } from "@/lib/chat/types";
export function Quiz({ id, jump }: { id: string; jump: (c: ChatCitation) => void }) {
  const [quiz, setQuiz] = useState<QuizGenerateResponse>();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [score, setScore] = useState<QuizSubmitResponse>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    try {
      if (!quiz || score) {
        const next = await requestJson<QuizGenerateResponse>("papers/" + id + "/quiz/generate");
        setQuiz(next);
        setScore(undefined);
        setAnswers({});
      } else
        setScore(
          await requestJson<QuizSubmitResponse>("quizzes/" + quiz.quizId + "/submit", {
            answers: Object.entries(answers).map(([questionId, choiceIndex]) => ({
              questionId,
              choiceIndex,
            })),
          }),
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Quiz failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <strong>{score ? "Score " + score.score + " / " + score.total : "Test your understanding"}</strong>
      {!quiz && (
        <p>Generate multiple-choice questions about this paper. Check the answers against the source.</p>
      )}
      {quiz?.questions.map((q, i) => {
        const result = score?.results.find((r) => r.questionId === q.id);
        const cite = q.citation;
        return (
          <fieldset key={q.id}>
            <legend>
              {i + 1}. {q.prompt}
            </legend>
            {q.choices.map((choice, n) => (
              <label key={n}>
                <input
                  type="radio"
                  disabled={!!score || busy}
                  name={q.id}
                  checked={answers[q.id] === n}
                  onChange={() => setAnswers({ ...answers, [q.id]: n })}
                />{" "}
                {choice}
              </label>
            ))}
            {result && <p>{result.correct ? "Correct" : "Incorrect. " + result.explanation}</p>}
            {cite && (
              <button type="button" title={cite.quote} onClick={() => jump(cite)}>
                Source · p. {cite.page || 1}
              </button>
            )}
          </fieldset>
        );
      })}
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        disabled={busy || !!(quiz && !score && Object.keys(answers).length !== quiz.questions.length)}
        onClick={run}
      >
        {busy ? "Working…" : score ? "New quiz" : quiz ? "Submit answers" : "Generate quiz"}
      </button>
      {score && (
        <button
          onClick={() => {
            setAnswers({});
            setScore(undefined);
          }}
        >
          Try again
        </button>
      )}
    </section>
  );
}

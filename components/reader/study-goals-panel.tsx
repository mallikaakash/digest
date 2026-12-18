"use client";

import { localFetch } from "@/components/api";
import { useCallback, useEffect, useState } from "react";

import type { StudyGoalDto } from "@/lib/study-goals/types";

import styles from "./study-goals-panel.module.css";

type Props = {
  paperId: string;
  enabled: boolean;
};

export function StudyGoalsPanel({ paperId, enabled }: Props) {
  const [goals, setGoals] = useState<StudyGoalDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadGoals = useCallback(async () => {
    const response = await localFetch(`/api/v1/papers/${paperId}/goals`);
    if (!response.ok) {
      return;
    }
    const body = (await response.json()) as { goals: StudyGoalDto[] };
    setGoals(body.goals);
  }, [paperId]);

  useEffect(() => {
    void loadGoals();
  }, [loadGoals]);

  async function generateGoals() {
    if (!enabled || loading) {
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const response = await localFetch(`/api/v1/papers/${paperId}/goals/generate`, { method: "POST" });
      const body = (await response.json()) as {
        goals?: StudyGoalDto[];
        error?: { message: string };
      };
      if (!response.ok) {
        setMessage(body.error?.message ?? "Could not generate goals");
        return;
      }
      setGoals(body.goals ?? []);
      setMessage(`Generated ${body.goals?.length ?? 0} goals.`);
    } catch {
      setMessage("Could not generate goals");
    } finally {
      setLoading(false);
    }
  }

  async function toggleGoal(goal: StudyGoalDto, completed: boolean) {
    const response = await localFetch(`/api/v1/goals/${goal.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ completed }),
    });
    if (!response.ok) {
      setMessage("Could not update goal");
      return;
    }
    const updated = (await response.json()) as StudyGoalDto;
    setGoals((current) => current.map((row) => (row.id === updated.id ? updated : row)));
  }

  return (
    <section className={styles.panel} data-testid="study-goals-panel" aria-label="Study goals">
      <header className={styles.header}>
        <h2>Study goals</h2>
        <button
          type="button"
          onClick={() => void generateGoals()}
          disabled={!enabled || loading}
          data-testid="goals-generate"
        >
          {loading ? "Generating…" : "Generate goals"}
        </button>
      </header>

      {message ? (
        <p className={styles.message} role="status">
          {message}
        </p>
      ) : null}

      {goals.length === 0 ? (
        <p className={styles.empty}>Generate a checklist of learning objectives for this paper.</p>
      ) : (
        <ul className={styles.list}>
          {goals.map((goal) => (
            <li key={goal.id} data-testid="study-goal-item">
              <label className={styles.itemLabel}>
                <input
                  type="checkbox"
                  checked={goal.completed}
                  onChange={(event) => void toggleGoal(goal, event.target.checked)}
                  data-testid="study-goal-checkbox"
                />
                <span>
                  <strong>{goal.title}</strong>
                  {goal.description ? (
                    <span className={styles.description}>{goal.description}</span>
                  ) : null}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

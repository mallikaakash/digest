export type StudyGoalDto = {
  id: string;
  paperId: string;
  title: string;
  description: string | null;
  completed: boolean;
  sortOrder: number;
};
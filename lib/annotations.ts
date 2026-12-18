export const tools = ["Select", "Pen", "Box", "Oval", "Arrow", "Note", "Move", "Erase"] as const;
export type Tool = (typeof tools)[number];
export type Point = [number, number];
export type Mark = {
  id: string;
  page: number;
  kind: Exclude<Tool, "Select" | "Erase" | "Move"> | "Highlight" | "Comment" | "Bookmark";
  points: Point[];
  color: string;
  text: string;
  quote: string;
};
export function isMark(value: unknown): value is Mark {
  if (!value || typeof value !== "object") return false;
  const m = value as Mark;
  return (
    typeof m.id === "string" &&
    /^[\w-]{1,80}$/.test(m.id) &&
    Number.isSafeInteger(m.page) &&
    m.page > 0 &&
    ["Pen", "Box", "Oval", "Arrow", "Note", "Highlight", "Comment", "Bookmark"].includes(m.kind) &&
    typeof m.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(m.color) &&
    typeof m.text === "string" &&
    m.text.length <= 10000 &&
    typeof m.quote === "string" &&
    m.quote.length <= 30000 &&
    Array.isArray(m.points) &&
    m.points.length >= 2 &&
    m.points.length <= 50000 &&
    (!(m.kind === "Highlight" || m.kind === "Comment") || m.points.length % 2 === 0) &&
    m.points.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every((n) => Number.isFinite(n) && Math.abs(n) <= 100000),
    )
  );
}

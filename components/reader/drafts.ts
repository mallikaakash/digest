import type { Mark } from "@/lib/annotations";
import { requestJson } from "@/components/api";

// Desktop launches on a fresh port. Keep a synchronous recovery copy for reloads,
// then coalesce keystrokes and serialize SQLite writes across editor remounts.
const timers = new Map<string, number>();
let queue = Promise.resolve();
function write(paper: string, id: string, draft?: Mark) {
  const endpoint = "papers/" + paper + "/annotations?draft=1&id=" + encodeURIComponent(id);
  queue = queue
    .then(() => requestJson(endpoint, draft, draft ? "PUT" : "DELETE"))
    .then(() => {})
    .catch(() => {
      window.dispatchEvent(new CustomEvent("digest-draft-error", { detail: paper }));
    });
}
export function storeDraft(paper: string, mark: Mark, text: string) {
  const key = "digest-draft-" + paper + "-" + mark.id;
  localStorage.setItem(key, text);
  clearTimeout(timers.get(key));
  timers.set(
    key,
    window.setTimeout(() => {
      timers.delete(key);
      write(paper, mark.id, { ...mark, text, updated: Date.now() });
    }, 250),
  );
}
export function clearDraft(paper: string, id: string) {
  const key = "digest-draft-" + paper + "-" + id;
  clearTimeout(timers.get(key));
  timers.delete(key);
  localStorage.removeItem(key);
  write(paper, id);
}
export async function restoreDrafts(paper: string) {
  await queue;
  return requestJson<Mark[]>("papers/" + paper + "/annotations?draft=1", undefined, "GET");
}

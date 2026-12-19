import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { getDb } from "@/db";
import { findPaperById } from "@/lib/papers/repository";
import { lookupPaperPdfFile } from "@/lib/papers/file-path";
import type { Mark } from "@/lib/annotations";
import { guide, dialogue } from "./guide";

export class ArchiveError extends Error {}
function plain(s: string) {
  return s.replace(/[\\`*_{}[\]()<>!#|~]/g, "\\$&").replace(/\s+/g, " ");
}
export async function snapshot(id: string, reflection: string) {
  const paper = findPaperById(id);
  const file = await lookupPaperPdfFile(id);
  if (!paper || file.status !== "ok" || !/^[\w-]+$/.test(id))
    throw new ArchiveError("A local PDF is required.");
  const db = getDb();
  const query = (sql: string) => db.prepare(sql).all(id);
  const notes = (
    query("SELECT body FROM annotations WHERE paper_id=? ORDER BY rowid") as { body: string }[]
  ).map((r) => JSON.parse(r.body) as Mark);
  const drawings = (
    query("SELECT page,body FROM canvases WHERE paper_id=? ORDER BY page") as {
      page: number;
      body: string;
    }[]
  ).map((r) => ({ page: r.page, scene: JSON.parse(r.body) }));
  const goals = query("SELECT * FROM study_goals WHERE paper_id=? ORDER BY sort_order") as {
    completed: number;
    title: string;
  }[];
  const attempts = query(
    "SELECT a.* FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id WHERE q.paper_id=?",
  ) as { score: number; total: number }[];
  const questions = query(
    "SELECT a.* FROM quiz_questions a JOIN quizzes q ON q.id=a.quiz_id WHERE q.paper_id=?",
  );
  const source =
    paper.sourceUrl || (paper.arxivId ? "https://arxiv.org/abs/" + paper.arxivId : null);
  const sections = guide(id),
    chat = dialogue(id);
  const study = {
    id,
    title: paper.title,
    authors: paper.authors,
    abstract: paper.abstract,
    arxivId: paper.arxivId,
    source,
    reflection,
    sections,
    notes,
    drawings,
    goals,
    attempts,
    questions,
    chat,
  };
  const md = [
    "# " + plain(paper.title),
    "[Read the PDF](./paper.pdf)",
    source ? "Source · <" + source + ">" : "",
    "## What I learned",
    plain(reflection),
    ...notes
      .filter((n) => n.text || n.quote)
      .map((n) => "- p. " + n.page + " · " + plain([n.quote, n.text].filter(Boolean).join(" — "))),
    ...goals.map((g) => "- [" + (g.completed ? "x" : " ") + "] " + plain(g.title)),
    ...attempts.map((a) => "Quiz · " + a.score + "/" + a.total),
    "## Reading guide",
    ...sections.map(
      (s, i) =>
        "### " +
        (i + 1) +
        ". " +
        plain(s.title) +
        " · " +
        s.priority +
        "\n\n" +
        plain(s.detail?.content || s.excerpt.quote) +
        "\n\n" +
        (s.detail?.citations || [s.excerpt])
          .map((c) => "[p. " + c.page + "](./paper.pdf#page=" + c.page + ")")
          .join(" · "),
    ),
    "## Study chat",
    ...chat.map((m) =>
      m.role === "user"
        ? "**" + plain(m.content) + "**"
        : plain(m.content) + " (" + m.citations.map((c) => "p. " + c.page).join(", ") + ")",
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
  const files = [
    { name: "README.md", bytes: Buffer.from(md) },
    { name: "study.json", bytes: Buffer.from(JSON.stringify(study, null, 2)) },
    { name: "paper.pdf", bytes: await readFile(file.absolutePath) },
  ];
  return { files, source };
}
export type ArchiveInput = {
  repository: string;
  token: string;
  create: boolean;
  reflection: string;
  confirmation?: string;
};
export async function archive(id: string, input: ArchiveInput, send: typeof fetch = fetch) {
  const { repository, token, create, reflection, confirmation } = input;
  if (
    !token ||
    typeof token !== "string" ||
    typeof repository !== "string" ||
    typeof create !== "boolean" ||
    typeof reflection !== "string" ||
    reflection.length > 10000 ||
    !(create ? /^[\w.-]{1,100}$/ : /^[\w-]+\/[\w.-]{1,100}$/).test(repository) ||
    /^\.{1,2}$/.test(repository.split("/").pop()!)
  )
    throw new ArchiveError("Check the token and repository name.");
  async function api<T>(path: string, body?: object, method = body ? "POST" : "GET"): Promise<T> {
    const res = await send("https://api.github.com" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Accept: "application/vnd.github+json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(90000),
      cache: "no-store",
    });
    if (!res.ok)
      throw new ArchiveError(
        "GitHub returned " +
          res.status +
          ". Check repository access, token permissions and branch rules. If creation succeeded, retry as an existing repository.",
      );
    return res.json();
  }
  type Repo = { id: number; full_name: string; private: boolean; default_branch: string };
  const { files, source } = await snapshot(id, reflection);
  let repo = create
    ? {
        id: 0,
        full_name: (await api<{ login: string }>("/user")).login + "/" + repository,
        private: true,
        default_branch: "",
      }
    : await api<Repo>("/repos/" + repository);
  const hash = createHash("sha256").update(
    JSON.stringify([repo.id, repo.full_name, repo.private, repo.default_branch]),
  );
  for (const f of files) hash.update(createHash("sha256").update(f.bytes).digest());
  const digest = hash.digest("hex");
  const preview = {
    repository: repo.full_name,
    private: repo.private,
    branch: repo.default_branch,
    source,
    files: files.map((f) => ({ name: f.name, size: f.bytes.length })),
    confirmation: digest,
  };
  if (!confirmation) return preview;
  if (confirmation !== digest)
    throw new ArchiveError("Your paper or destination changed. Preview again.");
  if (create) {
    const created = await api<Repo>("/user/repos", {
      name: repository,
      private: true,
      auto_init: true,
    });
    if (!created.private || created.full_name !== repo.full_name)
      throw new ArchiveError("Could not confirm the new private repository.");
    repo = created;
  }
  const root = "/repos/" + repo.full_name;
  const branch = repo.default_branch.split("/").map(encodeURIComponent).join("/");
  const folder = "papers/" + id;
  const base = await api<{ sha: string; commit: { tree: { sha: string } } }>(
    root + "/commits/" + branch,
  );
  const tree = [];
  for (const file of files) {
    const blob = await api<{ sha: string }>(root + "/git/blobs", {
      content: file.bytes.toString("base64"),
      encoding: "base64",
    });
    tree.push({ path: folder + "/" + file.name, mode: "100644", type: "blob", sha: blob.sha });
  }
  const next = await api<{ sha: string }>(root + "/git/trees", {
    base_tree: base.commit.tree.sha,
    tree,
  });
  if (next.sha !== base.commit.tree.sha) {
    const commit = await api<{ sha: string }>(root + "/git/commits", {
      message: "Save Digest study snapshot " + id,
      tree: next.sha,
      parents: [base.sha],
    });
    await api(root + "/git/refs/heads/" + branch, { sha: commit.sha, force: false }, "PATCH");
  }
  const url = "https://github.com/" + repo.full_name + "/tree/" + branch + "/" + folder;
  getDb()
    .prepare(
      "INSERT OR REPLACE INTO paper_archives(paper_id,repository,url,saved_at,reflection) VALUES(?,?,?,?,?)",
    )
    .run(id, repo.full_name, url, new Date().toISOString(), reflection);
  return { ...preview, url };
}

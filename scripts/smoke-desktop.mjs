import { releasePath } from "./desktop-target.mjs";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const mac = process.platform === "darwin",
  win = process.platform === "win32";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "Digest clean install "));
const version = JSON.parse(fs.readFileSync("package.json")).version;
const file = releasePath(version, process.platform + "-" + process.arch);
assert.equal(
  createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
  fs.readFileSync(file + ".sha256", "utf8").split(" ")[0],
);
let runtime;
if (mac) {
  const unpacked = path.join(root, "unpacked");
  execFileSync("pkgutil", ["--expand-full", file, unpacked]);
  const payload = path.join(unpacked, "Payload");
  const app = path.join(payload, "Digest.app");
  execFileSync("codesign", ["--verify", app]);
  assert.equal(fs.readFileSync(path.join(app, "Contents/Resources/Digest.icns")).toString("ascii", 0, 4), "icns");
  runtime = path.join(app, "Contents/Resources/runtime");
} else if (win) {
  execFileSync(file, ["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/DIR=" + root]);
  assert.equal(fs.readFileSync(path.join(root, "Digest.ico")).readUInt16LE(2), 1);
  runtime = path.join(root, "runtime");
} else {
  execFileSync("dpkg-deb", ["--extract", file, root]);
  assert.deepEqual(fs.readFileSync(path.join(root, "usr/share/icons/hicolor/scalable/apps/org.digest.localreader.svg")), fs.readFileSync("app/icon.svg"));
  runtime = path.join(root, "opt/digest/runtime");
  fs.accessSync(path.join(runtime, "../digest"), fs.constants.X_OK);
}
const data = path.join(root, "clean profile");
async function check(first) {
  const child = spawn(path.join(runtime, win ? "node.exe" : "node"), ["launch.mjs"], {
    cwd: runtime,
    env: {
      ...process.env,
      OPENAI_API_KEY: "",
      OPENAI_CHAT_MODEL: "",
      INSTANCE_SECRET: "",
      EMBEDDING_PROVIDER: "auto",
      DIGEST_DATA_DIR: data,
      DIGEST_NO_BROWSER: "1",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const timeout = setTimeout(() => child.kill(), 45000);
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      if (!line.startsWith("Digest ready ")) continue;
      const url = new URL(line.slice(13));
      assert.equal(url.hostname, "127.0.0.1");
      assert.equal(url.pathname, "/library");
      const api = async (route, init) => {
        const response = await fetch(url.origin + "/api/v1/" + route, init);
        if (!response.ok) throw Error(route + " " + response.status + " " + (await response.text()));
        return response.json();
      };
      assert.equal((await api("health")).sqlite, "ok");
      assert.equal((await fetch(url)).status, 200);
      assert.equal((await fetch(url.origin + "/icon.svg")).status, 200);
      assert.equal((await fetch(url.origin + "/pdf.worker.min.mjs")).status, 200);
      assert.equal((await fetch(url.origin + "/excalidraw/fonts/Cascadia/CascadiaCode-Regular.woff2")).status, 200);
      assert.equal((await fetch(url.origin + "/article.ttf")).status, 200);
      assert.deepEqual(await api("canvases?scope=library"), {});
      if (first) {
        const settings = await api("settings");
        assert.equal(settings.llmProvider, "disabled");
        assert.equal(settings.embeddingProvider, "local");
        const form = new FormData();
        form.set(
          "file",
          new Blob([fs.readFileSync("test/fixtures/minimal-text.pdf")], { type: "application/pdf" }),
          "study.pdf",
        );
        const { id } = await api("papers", { method: "POST", body: form });
        assert.equal((await api("papers/" + id + "/ingest", { method: "POST" })).status, "ready");
        const guide = await api("papers/" + id + "/guide");
        assert.match(guide[0].excerpt.quote, /fixture/i);
        assert.equal(guide[0].excerpt.paperId, id);
      }
      const hits = await api("search?q=fixture");
      assert.match(hits.results[0].snippet, /fixture/);
      console.log(
        first ? "Clean install and offline indexing passed" : "Restart and saved library passed",
      );
      return;
    }
    throw Error("Packaged server stopped before it became ready");
  } finally {
    clearTimeout(timeout);
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, "exit");
      child.kill();
      await closed;
    }
  }
}
try {
  await check(true);
  await check(false);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

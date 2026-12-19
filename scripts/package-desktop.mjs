import { buildMacIcon, buildWindowsIcon } from "./desktop-icons.mjs";
import { releasePath } from "./desktop-target.mjs";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import os from "node:os";
const require = createRequire(import.meta.url);
const { version } = require("../package.json");
const mac = process.platform === "darwin",
  win = process.platform === "win32";
const target = process.platform + "-" + process.arch;
const dist = path.resolve("dist");
fs.mkdirSync(dist, { recursive: true });
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "digest-release-"));
const root = path.join(stage, mac ? "Digest.app" : "Digest");
const resources = mac ? path.join(root, "Contents/Resources") : root;
const runtime = path.join(resources, "runtime");
fs.mkdirSync(runtime, { recursive: true });
const run = (cmd, args, options = {}) => execFileSync(cmd, args, { stdio: "inherit", ...options });
if (!process.argv.includes("--skip-build")) {
  run(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      DIGEST_PACKAGE: "1",
      DIGEST_DATA_DIR: path.join(stage, "build-data"),
    },
  });
}
const copy = (src, dest) => fs.cpSync(src, dest, { recursive: true, verbatimSymlinks: true });
for (const item of ["server.js", "package.json", "node_modules", ".next"])
  copy(".next/standalone/" + item, path.join(runtime, item));
copy(".next/static", path.join(runtime, ".next/static"));
copy("public/pdf.worker.min.mjs", path.join(runtime, "public/pdf.worker.min.mjs"));
copy("public/article.ttf", path.join(runtime, "public/article.ttf"));
copy("public/excalidraw", path.join(runtime, "public/excalidraw"));
copy("lib/db/sqlite/migrations", path.join(runtime, "lib/db/sqlite/migrations"));
copy("desktop/launch.mjs", path.join(runtime, "launch.mjs"));
copy(process.execPath, path.join(runtime, win ? "node.exe" : "node"));
copy("LICENSE", path.join(resources, "LICENSE"));
const nodeLicense = [
  path.resolve(path.dirname(process.execPath), "../LICENSE"),
  path.resolve(path.dirname(process.execPath), "LICENSE"),
  path.resolve(path.dirname(process.execPath), "LICENSE.txt"),
].find((f) => fs.existsSync(f));
if (nodeLicense) copy(nodeLicense, path.join(resources, "NODE-LICENSE.txt"));
else {
  const license = await fetch(
    "https://raw.githubusercontent.com/nodejs/node/" + process.version + "/LICENSE",
  );
  if (!license.ok) throw Error("Node distribution LICENSE required");
  fs.writeFileSync(path.join(resources, "NODE-LICENSE.txt"), await license.text());
}
const vec = require("sqlite-vec").getLoadablePath();
copy(path.dirname(vec), path.join(runtime, "node_modules", path.basename(path.dirname(vec))));
for (const name of ["server.js", ".next/required-server-files.json"]) {
  const file = path.join(runtime, name);
  fs.writeFileSync(
    file,
    fs.readFileSync(file, "utf8").replaceAll(JSON.stringify(process.cwd()).slice(1, -1), "."),
  );
}
const notices = new Set([fs.readFileSync("desktop/notices/Excalidraw-LICENSE", "utf8")]);
function scan(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (/\.(gguf|safetensors|onnx|partial)$/i.test(f.name)) throw Error("Unexpected model file in package: " + full);
    if (/^\.env|^secrets\.json$|\.(db|sqlite|sqlite3)(-.*)?$|\.pdf$|\.pem$|\.key$/i.test(f.name))
      throw Error("Private file in package: " + full);
    if (f.isSymbolicLink()) {
      if (
        path.isAbsolute(fs.readlinkSync(full)) ||
        !fs.realpathSync(full).startsWith(fs.realpathSync(runtime) + path.sep)
      )
        throw Error("External symlink: " + full);
      continue;
    }
    if (f.isDirectory()) scan(full);
    if (f.name === "package.json") {
      const original = path.relative(runtime, dir);
      if (!original.startsWith("node_modules") || !fs.existsSync(original)) continue;
      for (const name of fs.readdirSync(original)) {
        if (
          /^(license|notice|copying)(\..*)?$/i.test(name) &&
          fs.statSync(path.join(original, name)).isFile()
        )
          notices.add(fs.readFileSync(path.join(original, name), "utf8"));
      }
    }
  }
}
scan(runtime);
for (const pkg of [
  "@excalidraw/excalidraw",
  "katex",
  "react-markdown",
  "remark-math",
  "remark-gfm",
  "rehype-katex",
  "pdf-lib",
  "lucide-react",
  "dejavu-fonts-ttf",
  "@pdf-lib/fontkit",
  "linkedom",
  "@mozilla/readability",
  "ipaddr.js",
  "pdfjs-dist",
  "unpdf",
  "@napi-rs/canvas",
  "react",
  "react-dom",
  "next",
  "better-sqlite3",
  "sqlite-vec",
]) {
  const dir = path.join("node_modules", pkg);
  for (const name of fs.readdirSync(dir)) {
    if (/^license(\..*)?$/i.test(name)) notices.add(fs.readFileSync(path.join(dir, name), "utf8"));
  }
}
fs.writeFileSync(path.join(resources, "THIRD-PARTY-NOTICES.txt"), Array.from(notices).join("\n\n"));
const artifact = releasePath(version, target);
if (fs.existsSync(artifact)) fs.unlinkSync(artifact);
if (mac) {
  await buildMacIcon(stage, resources);
  const bin = path.join(root, "Contents/MacOS/Digest");
  fs.mkdirSync(path.dirname(bin), { recursive: true });
  fs.writeFileSync(
    path.join(root, "Contents/Info.plist"),
    fs.readFileSync("desktop/Info.plist", "utf8").replaceAll("VERSION", version),
  );
  run("swiftc", [
    "-module-cache-path",
    path.join(stage, "swift-cache"),
    "desktop/main.swift",
    "-o",
    bin,
  ]);
  run("codesign", ["--force", "--sign", "-", root]);
  run("pkgbuild", [
    "--component",
    root,
    "--install-location",
    "/Applications",
    "--identifier",
    "org.digest.localreader",
    "--version",
    version,
    artifact,
  ]);
} else if (win) {
  await buildWindowsIcon(root);
  const compiler = path.join(process.env["ProgramFiles(x86)"], "Inno Setup 6", "ISCC.exe");
  run(compiler, [
    "/Qp",
    "/DVersion=" + version,
    "/DDist=" + dist,
    "/DRoot=" + root,
    "desktop/windows.iss",
  ]);
} else {
  const deb = path.join(stage, "deb");
  const app = path.join(deb, "opt/digest");
  fs.mkdirSync(path.dirname(app), { recursive: true });
  fs.renameSync(root, app);
  fs.writeFileSync(
    path.join(app, "digest"),
    "#!/bin/sh\ncd /opt/digest/runtime || exit 1\nexec ./node launch.mjs\n",
    { mode: 0o755 },
  );
  copy("app/icon.svg", path.join(deb, "usr/share/icons/hicolor/scalable/apps/org.digest.localreader.svg"));
  copy("desktop/digest.desktop", path.join(deb, "usr/share/applications/digest.desktop"));
  fs.mkdirSync(path.join(deb, "DEBIAN"));
  fs.writeFileSync(
    path.join(deb, "DEBIAN/control"),
    [
      "Package: digest-paper-reader",
      "Version: " + version,
      "Architecture: amd64",
      "Maintainer: Digest contributors <mallikaakash@users.noreply.github.com>",
      "Depends: libc6 (>= 2.35), libstdc++6, libgcc-s1, xdg-utils",
      "Description: Local PDF reader and research library",
      "",
    ].join("\n"),
  );
  run("dpkg-deb", ["--root-owner-group", "-Zgzip", "--build", deb, artifact]);
}
const hash = createHash("sha256").update(fs.readFileSync(artifact)).digest("hex");
fs.writeFileSync(artifact + ".sha256", hash + "  " + path.basename(artifact) + "\n");
fs.writeFileSync(
  artifact + ".json",
  JSON.stringify(
    {
      version,
      target,
      filename: path.basename(artifact),
      bytes: fs.statSync(artifact).size,
      sha256: hash,
    },
    null,
    2,
  ) + "\n",
);
console.log("Built", artifact);
fs.rmSync(stage, { recursive: true, force: true });

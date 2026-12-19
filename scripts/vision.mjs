import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, statSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
const dir = join(
  process.env.DIGEST_MODEL_DIR ||
    (process.platform === "darwin"
      ? join(homedir(), "Library", "Caches", "Digest", "models")
      : join(homedir(), ".cache", "digest")),
  "qwen3-vl-4b",
);
mkdirSync(dir, { recursive: true });
const files = [
  [
    "Qwen3VL-4B-Instruct-Q4_K_M.gguf",
    2497281664,
    "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a",
  ],
  [
    "mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf",
    453974304,
    "30ba2c7dd3127a4561b6cba9d13d0f711c91bdb38742e2f56d73c8cb596bd06d",
  ],
];
async function hash(path) {
  const digest = createHash("sha256");
  for await (const buf of createReadStream(path)) digest.update(buf);
  return digest.digest("hex");
}
async function download([name, size, checksum]) {
  const path = join(dir, name);
  if (existsSync(path) && statSync(path).size === size && (await hash(path)) === checksum)
    return path;
  const part = path + ".partial";
  for (let attempt = 0; attempt < 12; attempt++) {
    const offset = existsSync(part) ? statSync(part).size : 0;
    if (offset === size) break;
    if (offset > size) throw Error("Invalid model length. Move aside " + part + " and retry.");
    console.log(name, "Resuming at", offset, "of", size);
    try {
      await promisify(execFile)("curl", [
        "-fsSL",
        "--proto",
        "=https",
        "--proto-redir",
        "=https",
        "--connect-timeout",
        "20",
        "--speed-time",
        "45",
        "--speed-limit",
        "1024",
        "-C",
        "-",
        "-o",
        part,
        "https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/main/" +
          name +
          "?download=true&offset=" +
          offset,
      ]);
    } catch (error) {
      if (attempt === 11) throw error;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  if (statSync(part).size !== size) throw Error("Model download interrupted. Run again to resume.");
  if ((await hash(part)) !== checksum)
    throw Error("Model integrity check failed. Move aside " + part + " and retry.");
  renameSync(part, path);
  return path;
}
const [model, projector] = await Promise.all(files.map(download));
const server = spawn(
  process.env.LLAMA_SERVER || "llama-server",
  [
    "-m",
    model,
    "--mmproj",
    projector,
    "--host",
    "127.0.0.1",
    "--port",
    "8091",
    "-c",
    "8192",
    "-np",
    "1",
    "--alias",
    "digest-vision",
  ],
  { stdio: "inherit" },
);
server.on("error", () => {
  console.error("Install llama.cpp or set LLAMA_SERVER to the path of llama-server.");
  process.exitCode = 1;
});
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});

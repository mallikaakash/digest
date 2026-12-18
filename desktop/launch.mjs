import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
const home = os.homedir();
const root =
  process.platform === "darwin"
    ? path.join(home, "Library/Application Support")
    : process.platform === "win32"
      ? process.env.LOCALAPPDATA || path.join(home, "AppData/Local")
      : process.env.XDG_DATA_HOME || path.join(home, ".local/share");
const data = process.env.DIGEST_DATA_DIR || path.join(root, "Digest");
fs.mkdirSync(data, { recursive: true, mode: 0o700 });
process.env.DIGEST_DATA_DIR = data;
process.env.HOSTNAME = "127.0.0.1";
process.env.NEXT_TELEMETRY_DISABLED = "1";
process.env.DIGEST_DESKTOP = "1";
const port = net.createServer();
port.listen(0, "127.0.0.1", () => {
  process.env.PORT = String(port.address().port);
  port.close(async () => {
    const base = "http://127.0.0.1:" + process.env.PORT;
    await import("./server.js");
    for (let i = 0; i < 100; i++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        const health = await fetch(base + "/api/v1/health", { signal: AbortSignal.timeout(2000) });
        if (!health.ok || (await health.json()).sqlite !== "ok") continue;
        const url = base + "/library";
        console.log("Digest ready " + url);
        if (process.env.DIGEST_NO_BROWSER !== "1") {
          const command = { darwin: "open", win32: "rundll32.exe", linux: "xdg-open" }[process.platform];
          const child = spawn(
            command,
            process.platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url],
            { stdio: "ignore" },
          );
          child.on("error", () => console.log("Open " + url + " in a browser."));
        }
        return;
      } catch {
        /* Wait while the local server initializes. */
      }
    }
    console.error("Digest could not start. Check write access to " + data);
    process.exit(1);
  });
});

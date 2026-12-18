import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { ensureDataDir } from "@/lib/db/data-dir";
type Role = "chat" | "embedding";
type Keys = Partial<Record<Role, { url: string; key: string }>>;
function file() {
  return path.join(ensureDataDir(), "secrets.json");
}
function read(): Keys {
  return existsSync(file()) ? JSON.parse(readFileSync(file(), "utf8")) : {};
}
export function storedKey(role: Role, url: string) {
  const entry = read()[role];
  return entry?.url === url ? entry.key : null;
}
export function saveKeys(changes: { role: Role; url: string; key: string | null }[]) {
  if (!changes.length) return;
  const keys = read();
  for (const { role, url, key } of changes) {
    if (key) keys[role] = { url, key };
    else delete keys[role];
  }
  const dest = file(),
    tmp = dest + "." + randomUUID();
  writeFileSync(tmp, JSON.stringify(keys), { mode: 0o600, flag: "wx" });
  renameSync(tmp, dest);
}

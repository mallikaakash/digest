import path from "node:path";
export const formats = {
  "darwin-arm64": "pkg",
  "darwin-x64": "pkg",
  "win32-x64": "exe",
  "linux-x64": "deb",
  source: "zip",
};
export function releasePath(version, target) {
  if (!Object.hasOwn(formats, target)) throw Error("Unsupported platform " + target);
  return path.resolve("dist", "Digest-" + version + "-" + target + "." + formats[target]);
}

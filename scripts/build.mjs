import { cpSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const webDir = resolve(root, "www");

rmSync(webDir, { recursive: true, force: true });
mkdirSync(webDir, { recursive: true });

for (const file of [
  "index.html",
  "style.css",
  "script.js",
  "manifest.json",
  "service-worker.js",
]) {
  cpSync(resolve(root, file), resolve(webDir, file));
}

cpSync(resolve(root, "icons"), resolve(webDir, "icons"), {
  recursive: true,
});

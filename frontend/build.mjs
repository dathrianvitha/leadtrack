import { copyFile, cp } from "node:fs/promises";
import { build } from "esbuild-wasm";
await build({
  entryPoints: ["frontend/src/main.tsx"],
  outdir: "dist",
  bundle: true,
  minify: true,
  jsx: "automatic",
});
await copyFile("frontend/index.html", "dist/index.html");
await cp("frontend/public", "dist", { recursive: true });
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";

// Update the worker when the public shell changes, even for CSS-only releases.
const hash = createHash("sha256");
for (const file of [
  "index.html",
  "main.js",
  "main.css",
  ...(await readdir("frontend/public")).sort(),
]) {
  hash.update(await readFile("dist/" + file));
}
const worker = await readFile("dist/sw.js", "utf8");
await writeFile(
  "dist/sw.js",
  worker.replace("__BUILD_ID__", hash.digest("hex").slice(0, 16)),
);

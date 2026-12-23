import { copyFile, cp } from "node:fs/promises";
import { build } from "esbuild-wasm";
await build({
  entryPoints: ["src/main.tsx"],
  outdir: "dist",
  bundle: true,
  minify: true,
  jsx: "automatic",
});
await copyFile("index.html", "dist/index.html");
await cp("public", "dist", { recursive: true });

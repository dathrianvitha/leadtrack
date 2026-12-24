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

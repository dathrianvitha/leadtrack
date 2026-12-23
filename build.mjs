import { build } from "esbuild-wasm";
await build({
  entryPoints: ["src/main.tsx"],
  outdir: "dist",
  bundle: true,
  minify: true,
  jsx: "automatic",
});

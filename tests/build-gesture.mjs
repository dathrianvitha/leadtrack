import { snapshot } from "./gesture-preview.mjs";
import { writeFile } from "node:fs/promises";
if (process.env.VERCEL_ENV === "production")
  throw Error("Gesture preview cannot run in production");
const records = await snapshot();
function runPreview(data) {
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const path = typeof input === "string" ? input : input.url;
    if (!path.startsWith("/api/")) return original(input, init);
    if ((init?.method || "GET") !== "GET" && path !== "/api/reports")
      return Response.json({ error: "Read-only preview" }, { status: 403 });
    if (!Object.hasOwn(data, path)) return Response.json({}, { status: 404 });
    return Response.json(data[path]);
  };
  // Keep the app's real history and layout. This preview is for tab navigation only.
  const mark = new MutationObserver(() => {
    const button = document.querySelector("header .logout");
    if (!button) return;
    mark.disconnect();
    button.disabled = true;
    button.textContent = matchMedia("(display-mode: standalone)").matches
      ? "Standalone"
      : "Browser";
  });
  mark.observe(document.body, { subtree: true, childList: true });
  document.addEventListener("submit", (event) => event.preventDefault(), true);
  document.addEventListener("submit", (event) => event.stopPropagation(), true);
}
await writeFile(
  "dist/gesture.js",
  "(" + runPreview.toString() + ")(" + JSON.stringify(records) + ");",
);

const { readFile } = await import("node:fs/promises");
const html = await readFile("dist/index.html", "utf8");
await writeFile(
  "dist/index.html",
  html.replace(
    '<script type="module"',
    '<script src="/gesture.js"></script><script type="module"',
  ),
);

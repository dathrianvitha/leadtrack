import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { window: w } = new JSDOM(readFileSync("dist/index.html", "utf8"), {
  url: "https://example.test",
  runScripts: "outside-only",
});
try {
  w.fetch = () => {
    throw Error("Unexpected network request");
  };
  w.matchMedia = () => ({ matches: true });
  w.Response = Response;
  for (const file of ["gesture.js", "main.js"])
    w.eval(readFileSync("dist/" + file, "utf8"));
  async function wait(label) {
    for (let i = 0; i < 100; i++) {
      if (w.document.body.textContent.includes(label)) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw Error("Missing " + label);
  }
  await wait("Standalone");
  await wait("Team overview");
  for (const [button, label] of [
    ["Dashboard", "Team totals"],
    ["Leads", "Test lead 12"],
    ["Meetings", "Meeting inbox"],
  ]) {
    Array.from(w.document.querySelectorAll("header nav button"))
      .find((el) => el.textContent === button)
      .click();
    await wait(label);
  }
  w.history.back();
  await wait("Test lead 12");
  w.history.back();
  await wait("Team totals");
  assert.equal((await w.fetch("/api/leads", { method: "POST" })).status, 403);
  console.log(
    "PASS standalone demo launch, three tabs, two Back actions, write rejection",
  );
} finally {
  w.close();
}

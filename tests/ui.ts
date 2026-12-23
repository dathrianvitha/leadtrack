import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { app } from "../server/http.ts";
import { open, createUser } from "../server/db.ts";

test("Role homes, generic login error and sign out", async (t) => {
  const db = open(true),
    password = randomUUID();
  const owner = createUser(
    db,
    "Owner",
    "owner@example.test",
    password,
    "owner",
    null,
  );
  createUser(db, "Officer", "do@example.test", password, "do", null);
  createUser(db, "Agent", "agent@example.test", password, "agent", owner);
  const server = app(db).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", () => resolve(true)));
  t.after(() => {
    server.close();
    db.close();
  });
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const url = "http://127.0.0.1:" + address.port;
  const { window: w } = new JSDOM(readFileSync("index.html", "utf8"), {
    url,
    runScripts: "outside-only",
  });
  t.after(() => w.close());
  let cookie = "";
  w.fetch = async (path, init) => {
    const response = await fetch(url + String(path), {
      ...init,
      headers: { ...init?.headers, cookie },
    });
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return response;
  };
  w.eval(readFileSync("dist/main.js", "utf8"));
  const doc = w.document;
  async function wait(text: string) {
    for (let i = 0; i < 100; i++) {
      if (doc.body.textContent?.includes(text)) return;
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.fail("Missing " + text);
  }
  for (const [role, title] of [
    ["bad", "Email or password is incorrect"],
    ["owner", "Workspace overview"],
    ["do", "My team"],
    ["agent", "My account"],
  ]) {
    await wait("Welcome back");
    doc.querySelector<HTMLInputElement>("input[name=email]")!.value =
      role + "@example.test";
    doc.querySelector<HTMLInputElement>("input[name=password]")!.value =
      password;
    doc.querySelector("button")!.click();
    await wait(title);
    if (role === "bad") continue;
    if (role === "agent") assert.equal(doc.querySelector("form"), null);
    doc
      .querySelector("header button")!
      .dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    await wait("Welcome back");
  }
});

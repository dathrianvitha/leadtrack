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
  createUser(db, "Owner", "owner@example.test", password, "owner", null);
  const officer = createUser(
    db,
    "Officer",
    "do@example.test",
    password,
    "do",
    null,
  );
  createUser(db, "Agent", "agent@example.test", password, "agent", officer);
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
    ["do", "My team"],
  ]) {
    await wait("Welcome back");
    doc.querySelector<HTMLInputElement>("input[name=email]")!.value =
      role + "@example.test";
    doc.querySelector<HTMLInputElement>("input[name=password]")!.value =
      password;
    doc.querySelector("button")!.click();
    await wait(title);
    if (role === "bad") continue;
    if (role === "do") {
      const clickText = (text: string) =>
        Array.from(doc.querySelectorAll("button"))
          .find((b) => b.textContent === text)!
          .click();
      if (db.prepare("select id from meetings").get()) {
        clickText("Meetings");
        await wait("Accept");
        clickText("Accept");
        await wait("Accepted");
      } else {
        clickText("Dashboard");
        await wait("Agent breakdown");
        assert.doesNotMatch(doc.body.textContent || "", /NaN|Infinity/);
        doc.querySelector<HTMLButtonElement>(".leaditem")!.click();
        await wait("Set targets");
        clickText("Set targets");
        await wait("Save targets");
        for (const key of ["leads", "meetings", "policies", "premium"])
          doc.querySelector<HTMLInputElement>(
            "input[name=" + key + "]",
          )!.value = key === "policies" ? "4" : "0";
        clickText("Save targets");
        await wait("Edit targets");
      }
    }
    if (role === "agent") {
      await wait("+ Add lead");
      const click = (text: string) =>
        Array.from(doc.querySelectorAll("button"))
          .find((b) => b.textContent === text)!
          .click();
      click("+ Add lead");
      await wait("Save lead");
      const input = (key: string) =>
        doc.querySelector<HTMLInputElement>("input[name=" + key + "]")!;
      input("name").value = "Demo customer";
      input("mobile").value = "9000000002";
      input("visit").click();
      click("Save lead");
      await wait("Visit logged");
      const stage = doc.querySelector(
        "select[name=stage]",
      ) as HTMLSelectElement;
      stage.value = "Policy Issued";
      stage.dispatchEvent(new w.Event("change", { bubbles: true }));
      await wait("Actual annual premium");
      input("actual").value = "123.45";
      click("Save changes");
      await wait("New → Policy Issued");
      click("← All leads");
      await wait("+ Add lead");
      assert.ok(doc.body.textContent?.includes("Demo customer"));
      click("Dashboard");
      await wait("25%");
      await wait("₹123.45");
      doc
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Show Annual premium"]',
        )!
        .click();
      await wait("Download CSV");
      await wait("Total ₹123.45");
      await wait("Demo customer");
      click("Close details");
      await wait("Stale leads");
      click("Meetings");
      await wait("Request meeting");
      doc.querySelector<HTMLSelectElement>("select[name=destination]")!.value =
        String(officer);
      input("scheduled").value = "2099-01-01T12:30";
      click("Request meeting");
      await wait("Pending");
      assert.doesNotMatch(
        doc.body.textContent || "",
        /NaN|Infinity|Edit targets/,
      );
    }
    doc
      .querySelector("header button")!
      .dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    await wait("Welcome back");
  }
});

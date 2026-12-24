import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { app } from "../backend/server/http.ts";
import { open, createUser } from "../backend/server/db.ts";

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
  const former = createUser(
    db,
    "Former",
    "former@example.test",
    password,
    "agent",
    1,
  );
  db.prepare("update users set active=0 where id=?").run(former);
  const server = app(db).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", () => resolve(true)));
  t.after(() => {
    server.close();
    db.close();
  });
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const url = "http://127.0.0.1:" + address.port;
  const { window: w } = new JSDOM(readFileSync("dist/index.html", "utf8"), {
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
    assert.match(
      doc.querySelector("h1")!.textContent!,
      /^Good (morning|afternoon|evening), /,
    );
    assert.equal(!!doc.querySelector(".moreNav"), role === "owner");
    assert.equal(
      doc.querySelector("nav > [aria-current]")?.textContent,
      role === "agent" ? "Leads" : "Team",
    );
    if (role === "owner") {
      const more = doc.querySelector<HTMLDetailsElement>(".catalogLinks")!;
      assert.equal(more.open, false);
      more.querySelector("summary")!.click();
      assert.equal(more.open, true);
      const links = more.querySelectorAll("button");
      assert.deepEqual(
        Array.from(links, (b) => b.textContent),
        ["Products", "Sources"],
      );
      for (const link of links) {
        link.click();
        for (
          let i = 0;
          i < 50 &&
          doc.querySelector("main h2")?.textContent !== link.textContent;
          i++
        )
          await new Promise((resolve) => setTimeout(resolve, 10));
        assert.equal(
          doc.querySelector("main h2")?.textContent,
          link.textContent,
        );
      }
      doc.querySelector<HTMLButtonElement>("nav > button")!.click();
      await wait("Team overview");
      const tiles = () => doc.querySelectorAll<HTMLButtonElement>(".teamTile");
      assert.equal(tiles().length, 2);
      assert.equal(tiles()[0].querySelector("strong")?.textContent, "1");
      assert.equal(tiles()[1].querySelector("strong")?.textContent, "2");
      assert.match(tiles()[1].textContent || "", /1 Active1 Inactive/);
      const input = doc.querySelector<HTMLInputElement>("input[name=name]")!;
      input.value = "Draft";
      tiles()[0].click();
      await wait("Assigned agents: 1");
      assert.equal(doc.querySelectorAll(".member").length, 1);
      doc.querySelector<HTMLButtonElement>(".teamBack")!.click();
      await wait("View Agents");
      tiles()[1].click();
      await wait("Reports to: Master Admin");
      assert.equal(doc.querySelectorAll(".member").length, 2);
      assert.ok(doc.body.textContent?.includes("Reports to: Officer"));
      assert.equal(
        doc.querySelector<HTMLInputElement>("input[name=name]")!.value,
        "Draft",
      );
    }
    if (role === "do") {
      assert.equal(doc.querySelector(".teamTile"), null);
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
      assert.equal(
        doc.querySelector(".prospect a")?.getAttribute("href"),
        "tel:9000000002",
      );
      assert.equal(
        doc.querySelector(".stageTag")?.textContent,
        "Policy Issued",
      );
      doc.querySelector<HTMLButtonElement>(".cardActions button")!.click();
      await wait("Save changes");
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

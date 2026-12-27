import { dailyPlan } from "../frontend/src/planner.ts";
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
  // jsdom lacks the native dialog methods. Chrome exercises the modal in offline.mjs.
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  let cookie = "";
  w.AbortController = AbortController;
  let offlineLogout = false;
  w.fetch = async (path, init) => {
    if (offlineLogout && path === "/api/logout") throw Error("offline");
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
    const field = doc.querySelector<HTMLInputElement>("#password")!;
    assert.equal(field.type, "password");
    if (role === "bad") {
      const toggle = doc.querySelector<HTMLButtonElement>(
        '[aria-label="Show password"]',
      )!;
      for (const type of ["text", "password", "text"]) {
        toggle.click();
        await new Promise((resolve) => setTimeout(resolve, 0));
        assert.equal(field.type, type);
        assert.equal(field.value, password);
        assert.equal(
          toggle.getAttribute("aria-label"),
          type === "text" ? "Hide password" : "Show password",
        );
      }
    }
    doc.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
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
        ["Products", "Sources", "Stages"],
      );
      for (const link of links) {
        link.click();
        for (
          let i = 0;
          i < 50 &&
          doc.querySelector("main h2")?.textContent !==
            (link.textContent === "Stages" ? "Lead stages" : link.textContent);
          i++
        )
          await new Promise((resolve) => setTimeout(resolve, 10));
        assert.equal(
          doc.querySelector("main h2")?.textContent,
          link.textContent === "Stages" ? "Lead stages" : link.textContent,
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
          .find(
            (b) =>
              b.textContent === text ||
              (text === "Meetings" && b.querySelector(".meetingBadge")),
          )!
          .click();
      if (db.prepare("select id from meetings").get()) {
        clickText("Meetings");
        await wait("Accept");
        clickText("Accept");
        await wait("Accepted");
        assert.ok(doc.querySelector(".acceptedCalendar svg"));
      } else {
        clickText("Dashboard");
        await wait("Agent breakdown");
        w.history.back();
        await wait("Directory");
        w.history.forward();
        await wait("Agent breakdown");
        assert.doesNotMatch(doc.body.textContent || "", /NaN|Infinity/);
        doc.querySelector<HTMLButtonElement>(".leaditem")!.click();
        await wait("Set targets");
        clickText("Set targets");
        await wait("Save targets");
        for (const key of ["leads", "meetings", "policies", "premium"])
          doc.querySelector<HTMLInputElement>(
            "input[name=" + key + "]",
          )!.value = key === "policies" ? "4" : key === "leads" ? "1" : "0";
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
      click("Dashboard");
      await wait("Monthly progress");
      w.history.back();
      await wait("+ Add lead");
      w.history.forward();
      await wait("Monthly progress");
      w.history.back();
      await wait("+ Add lead");
      click("+ Add lead");
      await wait("Save lead");
      const input = (key: string) =>
        doc.querySelector<HTMLInputElement>("input[name=" + key + "]")!;
      input("name").value = "Demo customer";
      input("name").dispatchEvent(new w.Event("input", { bubbles: true }));
      let prompted = false;
      w.confirm = () => {
        prompted = true;
        return false;
      };
      w.history.back();
      await new Promise((resolve) => setTimeout(resolve, 80));
      assert.ok(prompted);
      assert.equal(input("name").value, "Demo customer");
      w.confirm = () => true;
      input("mobile").value = "9000000002";
      input("followup").value = "2020-01-01";
      input("visit").click();
      click("Save lead");
      await wait("Visit logged");
      assert.equal(
        doc.querySelector(".saveSuccess")?.textContent,
        "Lead saved",
      );
      click("Dashboard");
      await wait("Start My Day");
      click("Start My Day");
      await wait("Overdue · 1 Jan");
      doc.querySelector<HTMLButtonElement>(".planTask")!.click();
      await wait("Save changes");
      assert.equal(input("name").value, "Demo customer");
      const stage = doc.querySelector(
        "select[name=stage]",
      ) as HTMLSelectElement;
      stage.value = "Policy Issued";
      stage.dispatchEvent(new w.Event("change", { bubbles: true }));
      await wait("Actual annual premium");
      input("actual").value = "123.45";
      click("Save changes");
      await wait("New → Policy Issued");
      assert.ok(doc.querySelector(".saveSuccess .policyStars"));
      click("← Daily plan");
      await wait("No outstanding follow-ups");
      click("Leads");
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
      await wait("No outstanding follow-ups");
      assert.equal(doc.querySelectorAll(".completedTarget").length, 1);
      await wait("₹123.45");
      w.history.back();
      await wait("Save changes");
      assert.equal(input("name").value, "Demo customer");
      w.history.forward();
      await wait("Monthly progress");
      await wait("₹123.45");
      doc
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Show Annual premium"]',
        )!
        .click();
      await wait("Download CSV");
      await wait("Total ₹123.45");
      await wait("Demo customer");
      w.history.back();
      await new Promise((resolve) => setTimeout(resolve, 80));
      assert.ok(!doc.body.textContent?.includes("Close details"));
      w.history.forward();
      await wait("Close details");
      click("Close details");
      await new Promise((resolve) => setTimeout(resolve, 80));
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
    const page = doc.querySelector("main");
    const dialog = doc.querySelector("dialog")!;
    const signOut = doc.querySelector<HTMLButtonElement>("header .logout")!;
    signOut.click();
    assert.ok(dialog.open);
    assert.equal(
      dialog.querySelector("h2")?.textContent,
      "Are you sure you want to sign out?",
    );
    const [no, yes] = dialog.querySelectorAll("button");
    assert.equal(no.textContent, "No");
    assert.equal(yes.textContent, "Yes");
    no.click();
    assert.equal(dialog.open, false);
    assert.equal(doc.querySelector("main"), page);
    assert.equal(w.localStorage.getItem("leadtrack:session"), "login");
    offlineLogout = role === "agent";
    doc
      .querySelector("header button")!
      .dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    yes.click();
    if (offlineLogout) {
      await wait("Finish sign out");
      assert.doesNotMatch(
        doc.body.textContent || "",
        /Demo customer|9000000002/,
      );
      assert.equal(w.localStorage.getItem("leadtrack:session"), "pending");
      offlineLogout = false;
      doc.querySelector<HTMLButtonElement>("button")!.click();
    }
    await wait("Welcome back");
    assert.equal(w.localStorage.getItem("leadtrack:session"), "logout");
    assert.doesNotMatch(doc.body.textContent || "", /Demo customer|9000000002/);
  }
});

test("TC26 shared session changes, history restore and cancelled CSV", async (t) => {
  const { window: w } = new JSDOM(readFileSync("dist/index.html", "utf8"), {
    url: "https://demo.example.test/",
    runScripts: "outside-only",
  });
  t.after(() => w.close());
  const doc = w.document;
  let signedIn = true;
  let pending: AbortSignal | undefined;
  const me = {
    id: 1,
    name: "Fixture",
    email: "fixture@example.test",
    role: "agent",
  };
  w.fetch = async (url, init) => {
    if (url === "/api/home")
      return signedIn
        ? Response.json({ me, users: [], catalog: [] })
        : new Response(null, { status: 401 });
    if (url === "/api/leads")
      return Response.json({
        rows: [
          { id: 2, name: "Private sample", mobile: "9000000000", stage: "New" },
        ],
        catalog: [],
        stages: [],
      });
    if (url === "/api/reports") {
      const body = JSON.parse(String(init?.body));
      if (body.export) {
        pending = init!.signal!;
        return new Promise<Response>((_, reject) =>
          pending!.addEventListener("abort", () => reject(Error("aborted"))),
        );
      }
      return Response.json({
        summary: [
          { ...me, added: 1, visits: 0, issued: 0, collected: 0, stale: 0 },
        ],
        options: {},
        all: [me],
        details: [],
        count: 1,
        page: 1,
      });
    }
    throw Error("unexpected path");
  };
  const until = async (check: () => boolean) => {
    for (let n = 0; n < 100; n++) {
      if (check()) return;
      await new Promise((r) => setTimeout(r, 20));
    }
    assert.fail("Expected session state missing");
  };
  const has = (label: string) => !!doc.body.textContent?.includes(label);
  const click = (label: string) =>
    Array.from(doc.querySelectorAll("button"))
      .find((b) => b.textContent?.includes(label))!
      .click();
  w.eval(readFileSync("dist/main.js", "utf8"));
  await until(() => has("Private sample"));
  w.dispatchEvent(new w.PageTransitionEvent("pagehide", { persisted: true }));
  assert.equal(doc.getElementById("root")!.hidden, true);
  signedIn = false;
  w.dispatchEvent(new w.PageTransitionEvent("pageshow", { persisted: true }));
  assert.ok(!has("Private sample"));
  await until(() => has("Welcome back"));
  signedIn = true;
  function notify(value: string) {
    w.localStorage.setItem("leadtrack:session", value);
    w.dispatchEvent(
      new w.StorageEvent("storage", {
        key: "leadtrack:session",
        newValue: value,
      }),
    );
  }
  notify("login");
  await until(() => has("Private sample"));
  click("Dashboard");
  await until(() => !!doc.querySelector(".metricValue"));
  doc.querySelector<HTMLButtonElement>(".metricValue")!.click();
  await until(() => has("Download CSV"));
  click("Download CSV");
  await until(() => !!pending);
  notify("pending");
  await until(() => has("Workspace locked"));
  await until(() => pending?.aborted === true);
  signedIn = false;
  notify("logout");
  await until(() => has("Welcome back"));
  assert.doesNotMatch(
    doc.body.textContent || "",
    /Private sample|Fixture|Download CSV/,
  );
});

test("Workspace and role loaders follow requests without hiding navigation", async (t) => {
  for (const role of ["owner", "do"]) {
    const { window: w } = new JSDOM(readFileSync("dist/index.html", "utf8"), {
      url: "https://example.test/",
      runScripts: "outside-only",
    });
    t.after(() => w.close());
    const doc = w.document;
    const pending = new Map<string, (r: Response) => void>();
    async function respond(path: string, response: Response) {
      for (let i = 0; i < 100; i++) {
        const resolve = pending.get(path);
        if (resolve) {
          pending.delete(path);
          resolve(response);
          return;
        }
        await new Promise((done) => setTimeout(done, 20));
      }
      assert.fail("Missing request " + path);
    }
    w.fetch = async (path) => {
      if (path === "/api/home" || path === "/api/reports")
        return new Promise<Response>((resolve) => pending.set(path, resolve));
      return Response.json(
        path === "/api/meeting-notifications" ? { count: 0, ids: [] } : [],
      );
    };
    const home = () =>
      Response.json({
        me: { id: 1, role, name: "Test" },
        users: [],
        catalog: [],
      });
    async function wait(selector: string, visible = true) {
      for (let i = 0; i < 100; i++) {
        if (Boolean(doc.querySelector(selector)) === visible) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.fail(selector);
    }
    w.eval(readFileSync("dist/main.js", "utf8"));
    await wait(".workspaceLoader");
    await respond("/api/home", home());
    await wait("header nav");
    const nav = doc.querySelector("header nav")!;
    const click = (text: string) =>
      Array.from(nav.querySelectorAll("button"))
        .find((el) => el.textContent === text)!
        .click();
    click("Dashboard");
    const loader = role === "owner" ? ".loadCard" : ".loadRing";
    await wait(loader);
    assert.equal(doc.querySelector("header nav"), nav);
    assert.equal(doc.querySelector(".workspaceLoader"), null);
    await respond(
      "/api/reports",
      Response.json({ summary: [], all: [], options: {}, details: [] }),
    );
    await wait(loader, false);
    if (role === "owner") {
      click("Team");
      await wait(".teamTile .loadLine");
      await respond("/api/home", home());
      await wait(".teamTile .loadLine", false);
    }
  }
});

test("Password recovery submits email and strips reset token from the address bar", async (t) => {
  const html = readFileSync("dist/index.html", "utf8");
  const script = readFileSync("dist/main.js", "utf8");
  for (const mode of ["request", "initial", "resume", "paste"]) {
    const reset = mode !== "request";
    const token = randomUUID();
    const { window: w } = new JSDOM(html, {
      url:
        "https://example.test/" + (mode === "initial" ? "#reset=" + token : ""),
      runScripts: "outside-only",
    });
    t.after(() => w.close());
    let sent: Record<string, string> | undefined;
    w.fetch = async (path, init) => {
      if (path === "/api/home") return new Response(null, { status: 401 });
      assert.equal(
        path,
        reset ? "/api/reset-password" : "/api/forgot-password",
      );
      sent = JSON.parse(String(init?.body));
      return new Response(null, { status: reset ? 200 : 202 });
    };
    const doc = w.document;
    const button = async (label: string) => {
      for (let i = 0; i < 100; i++) {
        const match = Array.from(doc.querySelectorAll("button")).find(
          (b) => b.textContent === label,
        );
        if (match) return match;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw Error("Missing button " + label);
    };
    w.eval(script);
    if (mode === "resume") {
      await button("Forgot password?");
      w.location.hash = "reset=" + token;
    }
    if (!reset || mode === "paste") (await button("Forgot password?")).click();
    if (mode === "paste") {
      const use = await button("Open reset link");
      const field = doc.querySelector<HTMLInputElement>('[name="link"]')!;
      field.value = "https://other.test/#reset=" + token;
      use.click();
      await new Promise((r) => setTimeout(r, 20));
      assert.match(doc.body.textContent!, /valid LeadTrack link/);
      assert.equal(sent, undefined);
      field.value = w.location.origin + "/#reset=" + token;
      use.click();
    }
    const submit = await button(reset ? "Update password" : "Send reset link");
    assert.equal(w.location.hash, "");
    const password = randomUUID();
    const email = "agent@example.test";
    for (const [name, value] of Object.entries(
      reset ? { password, confirm: password } : { email },
    )) {
      doc.querySelector<HTMLInputElement>('input[name="' + name + '"]')!.value =
        value;
    }
    submit.click();
    for (let i = 0; i < 50 && !sent; i++)
      await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(sent, reset ? { tokenHash: token, password } : { email });
  }
});

test("Planner respects IST midnight and only shows scheduled or completed meetings", () => {
  const now = Date.parse("2026-02-01T18:30:00Z");
  const rows = [
    "Accepted",
    "Pending",
    "Completed",
    "Rescheduled",
    "Declined",
    "Accepted",
  ].map((status, id) => ({
    id,
    status,
    scheduled: now + id - 1,
    title: "",
    sender: "",
    receiver: "",
    reason: null,
    outcome: null,
  }));
  const plan = dailyPlan(
    { rows: [], config: [], stages: [], catalog: [] },
    { rows, recipients: [], leads: [] },
    now,
  );
  assert.equal(plan.today, "2026-02-02");
  assert.deepEqual(
    plan.meetings.map((m) => m.id),
    [2, 3, 5],
  );
});

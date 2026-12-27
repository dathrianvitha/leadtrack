// Optional end-to-end test. Run after build with CHROME_PATH pointing to Chrome.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { app } from "../backend/server/http.ts";
import { open, createUser } from "../backend/server/db.ts";
import assert from "node:assert/strict";

async function exercise() {
  const real = window.fetch.bind(window);
  const report = (msg) => real("/result", { method: "POST", body: msg });
  const stage = Number(sessionStorage.step || 0);
  const checkBack = location.search === "?back";
  let disconnected = !checkBack && stage === 0;
  let lost = stage === 1;
  let warn = false;
  window.confirm = () => {
    warn = true;
    return false;
  };
  Object.defineProperty(navigator, "onLine", { get: () => !disconnected });
  window.fetch = async (path, init) => {
    if (disconnected && path === "/api/sync") throw Error("Disconnected");
    const response = await real(path, init);
    if (checkBack && path === "/api/leads") {
      const data = await response.json();
      await new Promise((resolve) => setTimeout(resolve, 350));
      data.rows = Array.from({ length: 20 }, (_, id) => ({
        id,
        name: "Scroll test " + id,
        followup: id === 1 ? "2020-01-01" : "",
        stage: "New",
        mobile: "",
      }));
      return Response.json(data);
    }
    if (path === "/api/sync" && lost) {
      lost = false;
      await response.json();
      throw Error("Lost acknowledgement");
    }
    return response;
  };
  const wait = async (label) => {
    for (let i = 0; i < 250; i++) {
      if (document.body?.textContent.includes(label)) return;
      await new Promise((r) => setTimeout(r, 30));
    }
    throw Error("Missing " + label);
  };
  const click = async (label) => {
    await wait(label);
    for (let i = 0; i < 100; i++) {
      const button = Array.from(document.querySelectorAll("button")).find(
        (b) =>
          b.textContent.includes(label) &&
          !b.disabled &&
          b.getClientRects().length,
      );
      if (button) return button.click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    throw Error("Unavailable " + label);
  };
  const field = (key) => document.querySelector("[name=" + key + "]");
  const add = async () => {
    await click("Add lead");
    await wait("Mobile *");
    field("name").value = "Demo offline";
    field("mobile").value = "9000000012";
    await click(disconnected ? "Save on device" : "Save lead");
  };
  try {
    await wait("Add lead");
    if (checkBack) {
      await wait("Scroll test 19");
      if (innerWidth !== 360) throw Error("Expected 360 CSS pixels");
      const artwork = document.querySelector(".welcome .leadArtwork").getBoundingClientRect();
      const greeting = document.querySelector(".welcome h1").getBoundingClientRect();
      if (!artwork.width || artwork.right > innerWidth || artwork.left < greeting.right)
        throw Error("Welcome illustration overlaps the greeting at 360px");
      const frames = [];
      let sampling = true;
      function sample() {
        const top = (selector) =>
          document.querySelector(selector).getBoundingClientRect().top;
        frames.push([
          Math.round(top(".welcome") + window.scrollY),
          Math.round(top("header nav")),
          window.scrollY,
        ]);
        if (sampling) requestAnimationFrame(sample);
      }
      sample();
      await click("Dashboard");
      await wait("My targets");
      await wait("Start My Day");
      function checkPlan(expanded) {
        const card = document.querySelector(".dayPlan");
        const toggle = card.querySelector(".planToggle");
        if (
          toggle.getAttribute("aria-expanded") !== String(expanded) ||
          card.getBoundingClientRect().right > innerWidth ||
          card.scrollWidth > card.clientWidth ||
          toggle.getBoundingClientRect().height < 44
        ) throw Error("Planner layout at 360px");
      }
      checkPlan(false);
      const filters = document.querySelector(".report > .filters");
      const background = getComputedStyle(filters).backgroundImage;
      if (background === "none" ||
          background !== getComputedStyle(document.querySelector(".dayPlan")).backgroundImage)
        throw Error("Report filters should match the planner background");
      const summary = filters.querySelector("summary");
      for (const expanded of [false, true]) {
        if (filters.open !== expanded) summary.click();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const box = filters.getBoundingClientRect();
        const style = getComputedStyle(filters);
        if (filters.open !== expanded || filters.scrollWidth > filters.clientWidth ||
            parseFloat(style.borderRadius) < 1 || style.borderLeftWidth !== "1px" ||
            style.borderRightWidth !== "1px" || style.backgroundImage !== background)
          throw Error("Filter panel edges at 360px");
        for (const el of filters.querySelectorAll(expanded ? "summary, input, select, button" : "summary")) {
          const rect = el.getBoundingClientRect();
          if (rect.width && (rect.left < box.left + 12 || rect.right > box.right - 12 ||
              rect.bottom > box.bottom - (expanded ? 12 : 0)))
            throw Error("Filter content exceeds panel inset: " + [el.tagName,expanded,box.left,box.right,box.bottom,rect.left,rect.right,rect.bottom]);
        }
      }
      summary.click();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await click("Start My Day");
      await wait("Overdue · 1 Jan");
      checkPlan(true);
      await click("Hide plan");
      await wait("Start My Day");
      await click("Meetings");
      await wait("My meetings");
      // Simulate transient Android system bars during a non-scrolled Back.
      document.documentElement.style.setProperty("--test-bar", "24px");
      history.back();
      await wait("My targets");
      await new Promise((resolve) => requestAnimationFrame(resolve));
      document.documentElement.style.removeProperty("--test-bar");
      history.back();
      await wait("Scroll test 19");
      if (frames.some((frame) => frame[2] !== 0))
        throw Error("Unexpected scroll");
      window.scrollTo(0, 1400);
      const target = window.scrollY;
      if (target < 1000) throw Error("List too short");
      await click("Dashboard");
      await wait("Monthly progress");
      await wait("My targets");
      await click("Meetings");
      await wait("My meetings");
      await new Promise((resolve) => requestAnimationFrame(resolve));
      history.back();
      await wait("My targets");
      if (window.scrollY !== 0) throw Error("Dashboard shifted after Back");
      const back = document.querySelector("header .mobileBack");
      if (
        !back?.offsetWidth ||
        back.nextElementSibling.offsetWidth ||
        document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      )
        throw Error("Mobile header layout");
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const start = frames.length;
      history.back();

      for (
        let i = 0;
        i < 100 && !document.querySelector('[aria-label="Loading leads"]');
        i++
      )
        await new Promise((resolve) => setTimeout(resolve, 10));
      if (!document.querySelector('[aria-label="Loading leads"]'))
        throw Error("Missing loader");
      const during = window.scrollY;
      await wait("Scroll test 19");
      await new Promise((resolve) => setTimeout(resolve, 80));
      if (during !== target || window.scrollY !== target)
        throw Error("Back jump: " + [target, during, window.scrollY].join("/"));
      const firstRestored = frames.findIndex(
        (frame, index) => index >= start && frame[2] === target,
      );
      if (
        firstRestored < 0 ||
        frames.slice(firstRestored).some((frame) => frame[2] !== target)
      )
        throw Error("Unstable scroll after Back");
      sampling = false;
      for (const index of [0, 1]) {
        const values = frames.map((frame) => frame[index]);
        if (Math.max(...values) - Math.min(...values) > 1)
          throw Error(
            ["Welcome", "Navigation"][index] +
              " moved " +
              Math.min(...values) +
              " to " +
              Math.max(...values),
          );
      }
      return report("ok");
    }
    if (stage === 0) {
      await click("Dashboard");
      await wait("Monthly progress");
      history.back();
      await wait("Add lead");
      history.forward();
      await wait("Monthly progress");
      history.back();
      await wait("Add lead");
      await add();
      await wait("Pending sync");
      const saved = document.querySelector(".saveSuccess path");
      if (!saved) throw Error("Missing local save checkmark");
      if (
        matchMedia("(prefers-reduced-motion: reduce)").matches &&
        getComputedStyle(saved).animationName !== "none"
      )
        throw Error("Reduced motion failed");
      const cloud = document.querySelector(".syncCloud");
      if (
        !cloud ||
        !cloud.getClientRects().length ||
        document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      )
        throw Error("Offline indicator layout failed");
      await click("Sign out");
      if (!document.querySelector("dialog:modal"))
        throw Error("Missing sign out dialog");
      await click("No");
      if (warn || document.querySelector("dialog:modal"))
        throw Error("Cancel failed");
      await click("Sign out");
      await click("Yes");
      await new Promise((r) => setTimeout(r, 200));
      if (!warn) throw Error("No logout warning");
      const registration = await navigator.serviceWorker.ready;
      const old = (await caches.keys()).find((k) =>
        k.startsWith("leadtrack-shell-"),
      );
      if (!old) throw Error("Missing initial shell");
      await real("/upgrade", { method: "POST" });
      await registration.update();
      for (let i = 0; i < 150 && (await caches.keys()).includes(old); i++)
        await new Promise((r) => setTimeout(r, 40));
      if (
        (await caches.keys()).includes(old) ||
        !(await caches.keys()).some((k) => k.startsWith("leadtrack-shell-"))
      )
        throw Error("Shell did not update");
      await real("/switch", { method: "POST" });
      sessionStorage.step = "3";
      location.reload();
    } else if (stage === 3) {
      await wait("Leads · 0");
      await new Promise((r) => setTimeout(r, 250));
      if (
        document.body.textContent.includes("Demo offline") ||
        document.body.textContent.includes("Sync paused")
      )
        throw Error("Wrong account");
      await real("/switch", { method: "POST" });
      sessionStorage.step = "1";
      location.reload();
    } else if (stage === 1) {
      await wait("Will retry automatically");
      sessionStorage.step = "2";
      location.reload();
    } else {
      await wait("Leads · 1");
      await wait("Lead synced.");
      if (!document.querySelector('.syncCloud[data-state="done"]'))
        throw Error("Missing sync checkmark");
      await add();
      await wait("Mobile already exists");
      await click("Correct lead");
      await wait("Mobile *");
      if (field("mobile").value !== "9000000012") throw Error("Lost draft");
      field("mobile").value = "9000000013";
      await click("Save lead");
      await wait("Leads · 2");
      disconnected = true;
      window.dispatchEvent(new Event("offline"));
      await wait("Offline ·");
      await add();
      await wait("Pending sync");
      disconnected = false;
      window.dispatchEvent(new Event("online"));
      await wait("Mobile already exists");
      await report("ok");
    }
  } catch (e) {
    await report(e.message);
  }
}

const db = open(true);
const password = randomUUID();
createUser(db, "Owner", "owner@example.test", password, "owner", null);
const id = createUser(db, "Demo", "demo@example.test", password, "agent", 1);
const other = createUser(
  db,
  "Other",
  "other@example.test",
  password,
  "agent",
  1,
);
let upgraded = false,
  switched = false;
const server = app(db);
let finish;
const result = new Promise((resolve) => {
  finish = resolve;
});
const portServer = createServer(async (req, res) => {
  if (req.url === "/sw.js" && !upgraded) {
    res.setHeader("Content-Type", "text/javascript");
    res.end(
      readFileSync("dist/sw.js", "utf8").replace(
        "prefix + ",
        'prefix + "old-" + ',
      ),
    );
    return;
  }
  if (req.url === "/upgrade") {
    upgraded = true;
    res.end();
    return;
  }
  if (req.url === "/switch") {
    switched = !switched;
    db.prepare("update sessions set uid=?").run(switched ? other : id);
    res.end();
    return;
  }
  if (req.url === "/result") {
    let value = "";
    for await (const part of req) value += part;
    res.end();
    finish(value);
    return;
  }
  if (req.url === "/phone") {
    res.setHeader("Content-Type", "text/html");
    res.end('<iframe width="360" height="740" src="/?back"></iframe>');
    return;
  }
  if (process.env.CHECK_BACK && req.url === "/main.css") {
    res.setHeader("Content-Type", "text/css");
    res.end(
      readFileSync("dist/main.css", "utf8")
        .replaceAll("(display-mode:fullscreen)", "(min-width:0px)")
        .replace(/env\(safe-area-inset-(top|bottom)\)/g, "var(--test-bar,0px)")
        .replace(
          /env\(safe-area-max-inset-(top|bottom),\s*var\(--test-bar,0px\)\)/g,
          "24px",
        ),
    );
    return;
  }
  if (req.url === "/" || req.url === "/?back") {
    res.setHeader("Content-Type", "text/html");
    const html = readFileSync("dist/index.html", "utf8").replace(
      "<head>",
      "<head><script>(" + exercise.toString() + ")()</script>",
    );
    res.end(html);
    return;
  }
  server.emit("request", req, res);
});
portServer.listen(0, "127.0.0.1");
await new Promise((resolve) => portServer.once("listening", resolve));
const url = "http://127.0.0.1:" + portServer.address().port;
const token = randomUUID().replaceAll("-", "").repeat(2);
db.prepare("insert into sessions values(?,?,?)").run(
  token,
  id,
  Date.now() + 90000,
);
portServer.prependListener("request", (req) => {
  req.headers.cookie = "lt=" + token;
});
const browser = spawn(
  process.env.CHROME_PATH,
  [
    "--headless",
    ...(process.env.CHECK_BACK
      ? ["--hide-scrollbars"]
      : ["--force-prefers-reduced-motion"]),
    "--window-size=390,844",
    "--disable-background-networking",
    "--no-first-run",
    "--user-data-dir=" + mkdtempSync(join(tmpdir(), "leadtrack-test-")),
    process.env.CHECK_BACK ? url + "/phone" : url,
  ],
  { stdio: "ignore" },
);
browser.once("error", (e) => finish(e.message));
browser.once("exit", () => finish("Chrome exited"));
const timer = setTimeout(() => finish("Timeout"), 45000);
try {
  assert.equal(await result, "ok");
  if (process.env.CHECK_BACK) console.log("PASS Chrome back scroll stability");
  else
    for (const table of ["leads", "sync_receipts"])
      assert.equal(db.prepare("select count(*) as n from " + table).get().n, 2);
  if (!process.env.CHECK_BACK)
    console.log(
      "PASS Chrome IndexedDB: offline save, shell upgrade, user isolation, logout warning, reload, lost acknowledgement, duplicate correction and reconnect",
    );
} finally {
  clearTimeout(timer);
  browser.kill();
  portServer.close();
  portServer.closeAllConnections();
  db.close();
}

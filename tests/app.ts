import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../backend/server/http.ts";
import { open, createUser } from "../backend/server/db.ts";

test("TC01 TC02 TC03 TC09 and team isolation", async (t) => {
  const db = open(true);
  const password = randomUUID();
  createUser(db, "owner", "owner@example.test", password, "owner", null);
  const server = app(db).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", () => resolve(true)));
  t.after(() => {
    server.close();
    db.close();
  });
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const baseUrl = "http://127.0.0.1:" + address.port;
  const request = (path: string, cookie = "", body?: object) =>
    fetch(baseUrl + path, {
      headers: { cookie, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    });
  const profile = (name: string, role = "agent") => ({
    name,
    email: name + "@example.test",
    password,
    role,
  });
  const login = async (name: string) => {
    const r = await request("/api/login", "", profile(name));
    assert.equal(r.status, 200);
    return r.headers.get("set-cookie")!.split(";")[0];
  };
  const home = async (cookie: string) =>
    (await request("/api/home", cookie)).json();
  const bad = await request("/api/login", "", {
    ...profile("owner"),
    password: "wrong",
  });
  assert.equal(bad.status, 401);
  assert.equal(bad.headers.get("set-cookie"), null);
  assert.equal((await request("/api/signup", "", profile("bad"))).status, 403);
  const owner = await login("owner");
  assert.equal((await home(owner)).me.role, "owner");
  for (const name of ["A", "B"])
    assert.equal(
      (await request("/api/users", owner, profile(name, "do"))).status,
      201,
    );
  const a = await login("A"),
    b = await login("B");
  assert.equal((await home(a)).me.role, "do");
  assert.equal(
    (
      await request("/api/users", a, {
        ...profile("X"),
        manager: (await home(b)).me.id,
      })
    ).status,
    403,
  );
  for (const [name, cookie] of [
    ["A1", a],
    ["A2", a],
    ["B1", b],
  ])
    assert.equal(
      (await request("/api/users", cookie, profile(name))).status,
      201,
    );
  const agent = await login("A1");
  const month = new Date(Date.now() + 19800000).toISOString().slice(0, 7);
  const report = async (cookie: string, period = month) =>
    (await request("/api/dashboard/" + period, cookie)).json();
  const target = {
    month,
    agent: (await home(agent)).me.id,
    leads: "3",
    meetings: "2",
    policies: "4",
    premium: "400.04",
  };
  await t.test(
    "TC06, TC10, TC23 scoped targets and empty periods",
    async () => {
      assert.deepEqual(
        (await report(a)).map((r: { name: string }) => r.name),
        ["A1", "A2"],
      );
      assert.deepEqual(
        (await report(owner)).map((r: { name: string }) => r.name).sort(),
        ["A1", "A2", "B1"],
      );
      assert.equal((await report(agent)).length, 1);
      const blank = (await report(agent, "2020-12"))[0];
      assert.equal(blank.policies, null);
      assert.equal(blank.issued, 0);
      assert.equal((await request("/api/targets", agent, target)).status, 403);
      assert.equal((await request("/api/targets", b, target)).status, 403);
      for (const invalid of [
        { month: "2026-13" },
        { leads: "-1" },
        { policies: "1.2" },
        { premium: "12.345" },
      ])
        assert.equal(
          (await request("/api/targets", a, { ...target, ...invalid })).status,
          400,
        );
      assert.equal(
        (await request("/api/targets", owner, { ...target, leads: "0" }))
          .status,
        200,
      );
      assert.equal((await request("/api/targets", a, target)).status, 200);
      assert.equal((await report(agent))[0].leads, 3);
      assert.equal((await report(agent))[0].premium, 40004);
    },
  );
  assert.equal((await home(agent)).me.manager, (await home(a)).me.id);
  assert.equal((await home(agent)).me.role, "agent");
  assert.deepEqual((await home(agent)).users, []);
  assert.deepEqual(
    (await home(a)).users.map((u: { name: string }) => u.name),
    ["A1", "A2"],
  );
  assert.equal((await home(b)).users.length, 1);
  assert.equal((await request("/admin", agent)).status, 403);
  assert.equal(
    (await request("/api/users", agent, profile("bad"))).status,
    403,
  );
  assert.equal(
    (await request("/api/users", a, profile("bad", "do"))).status,
    403,
  );
  assert.equal(
    (await request("/api/users", owner, profile("Direct"))).status,
    201,
  );
  assert.equal((await home(owner)).users.length, 7);
  for (const kind of ["Product", "Source"]) {
    const item = { name: "Test", kind };
    assert.equal((await request("/api/catalog", a, item)).status, 403);
    await request("/api/catalog", owner, item);
    const row = (await home(owner)).catalog.find(
      (c: { kind: string }) => c.kind === kind,
    );
    await request("/api/catalog", owner, {
      ...row,
      name: "Updated",
      archived: true,
    });
    assert.equal(
      (await home(owner)).catalog.find((c: { id: number }) => c.id === row.id)
        .archived,
      1,
    );
  }
  await t.test(
    "TC06–TC08 and TC10–TC14 lead access, history and reversals",
    async (t) => {
      const path = "/api/leads",
        peer = await login("A2"),
        other = await login("B1");
      const lead = {
        name: "Sample",
        mobile: "+91 90000-00001",
        note: "Private note",
        followup: "2027-01-05",
        visit: true,
        expected: "551.25",
        stage: "Lost",
      };
      for (const invalid of [
        { name: " " },
        { mobile: "123" },
        { followup: "2027-02-30" },
      ]) {
        assert.equal(
          (await request(path, agent, { ...lead, ...invalid })).status,
          400,
        );
      }
      const pending = {
        ...lead,
        creator: target.agent,
        operation: "12345678-1234-4234-8234-123456789abc",
      };
      for (const other of [peer, a, owner])
        assert.equal((await request("/api/sync", other, pending)).status, 403);
      const created = await request("/api/sync", agent, pending);
      assert.deepEqual(
        await (await request("/api/sync", agent, pending)).json(),
        await created.clone().json(),
      );
      assert.equal(
        (
          await request("/api/sync", agent, {
            ...pending,
            operation: "22345678-1234-4234-8234-123456789abc",
          })
        ).status,
        409,
      );
      assert.equal(created.status, 201);
      const detail = path + "/" + (await created.json()).id;
      const read = async () => (await request(detail, agent)).json();
      const initial = await read();
      assert.equal(initial.lead.stage, "New");
      assert.equal(initial.lead.expected, 55125);
      assert.deepEqual(
        initial.history.map((e: { kind: string }) => e.kind),
        ["Visit", "Note", "Follow-up", "Lead created"],
      );
      const duplicate = await request(path, peer, {
        ...lead,
        mobile: "9000000001",
      });
      assert.equal(duplicate.status, 409);
      assert.doesNotMatch(await duplicate.text(), /Private note/);
      const remote = await request(path, other, lead);
      assert.equal(remote.status, 201);
      const remotePath = path + "/" + (await remote.json()).id;
      for (const cookie of [a, agent, peer])
        assert.equal((await request(remotePath, cookie)).status, 404);
      for (const cookie of [peer, b, other]) {
        assert.equal((await request(detail, cookie)).status, 404);
        assert.equal((await request(detail, cookie, lead)).status, 404);
      }
      for (const [cookie, n] of [
        [a, 1],
        [owner, 2],
        [peer, 0],
        [agent, 1],
      ] as const) {
        assert.equal(
          (await (await request(path, cookie)).json()).rows.length,
          n,
        );
      }
      assert.equal((await request(detail, a, lead)).status, 403);
      const update = {
        name: "Edited",
        mobile: lead.mobile,
        stage: "Policy Issued",
        revision: 1,
      };
      assert.equal((await request(detail, agent, update)).status, 400);
      assert.equal(
        (await request(detail, agent, { ...update, actual: "100.01" })).status,
        200,
      );
      assert.equal((await report(owner)).length, 4);
      await t.test(
        "TC15–16 stage controls, historical labels, scoped funnel and shared ranks",
        async () => {
          const change = (body: object) => request("/api/stages", owner, body);
          const add = { label: "Signed", category: "won", action: "add" };
          assert.equal((await request("/api/stages", agent, add)).status, 403);
          const stages = await (await change(add)).json();
          const key = stages.at(-1).name;
          assert.equal(
            (await (await change({ action: "up", key })).json()).at(-2).name,
            key,
          );
          const rename = {
            key: "Policy Issued",
            label: "Approved",
            category: "won",
            enabled: true,
            action: "save",
          };
          assert.equal((await change(rename)).status, 200);
          assert.equal(
            (await change({ ...rename, category: "open" })).status,
            409,
          );
          assert.equal(
            (await change({ action: "delete", key: "New" })).status,
            409,
          );
          assert.equal((await report(agent))[0].issued, 1);
          assert.ok((await read()).history[1].detail.includes("Policy Issued"));
          type Stat = {
            slot: number;
            total: number;
            size: number;
            title: string;
            kind: string;
          };
          const stats = async (cookie: string): Promise<Stat[]> =>
            (await request("/api/analytics/" + month, cookie)).json();
          const all = await stats(owner);
          assert.deepEqual(
            all.filter((s) => s.kind === "agent").map((s) => s.slot),
            [1, 2, 2, 2],
          );
          assert.equal(all.find((s) => s.title === "Approved")?.total, 1);
          assert.equal(
            (await stats(b)).find((s) => s.title === "Approved")?.total,
            0,
          );
          assert.equal(
            (await stats(agent)).filter((s) => s.kind === "agent").length,
            1,
          );
          assert.equal(
            (await change({ ...rename, label: rename.key })).status,
            200,
          );
          assert.equal((await change({ action: "delete", key })).status, 200);
        },
      );
      const current = (await report(agent))[0];
      assert.equal(current.issued, 1);
      assert.equal((current.issued / current.policies) * 100, 25);
      assert.equal(current.collected, 10001);
      assert.equal(current.added, 1);
      assert.equal(current.visits, 1);
      assert.equal((await report(b))[0].issued, 0);
      const issued = await read();
      assert.equal(issued.lead.actual, 10001);
      assert.ok(issued.lead.issued);
      assert.equal(issued.history[1].previous, "New");
      assert.equal(issued.history[1].destination, "Policy Issued");
      assert.equal(issued.history[1].author, "A1");
      assert.ok(issued.history[1].time);
      assert.equal((await request(detail, agent, update)).status, 409);
      assert.equal(
        (
          await request(detail, agent, {
            ...update,
            revision: 2,
            stage: "Proposal Submitted",
          })
        ).status,
        200,
      );
      const after = (await report(agent))[0];
      assert.equal(after.issued, 0);
      assert.equal(after.collected, 0);
      const reversed = await read();
      assert.equal(reversed.lead.actual, null);
      assert.equal(reversed.lead.issued, null);
      assert.equal(reversed.history[0].previous, "Policy Issued");
      assert.equal(reversed.history[2].amount, 10001);
      assert.equal(reversed.history.length, 7);
      const midnight = Date.parse("2020-01-31T18:30:00Z");
      for (const time of [midnight - 1, midnight]) {
        db.prepare(
          "INSERT INTO events(lead,agent,actor,time,kind,detail) VALUES (?,?,?,?,'Visit','Test')",
        ).run(initial.lead.id, target.agent, target.agent, time);
      }
      assert.equal((await report(agent, "2020-01"))[0].visits, 1);
      assert.equal((await report(agent, "2020-02"))[0].visits, 1);
    },
  );

  const peer = await login("A2"),
    aid = target.agent,
    pid = (await home(peer)).me.id,
    doA = (await home(a)).me.id,
    doB = (await home(b)).me.id;
  const leadId = db.prepare("select id from leads where agent=?").get(aid)!.id;
  const path = "/api/leads/" + leadId;
  await t.test(
    "TC21–22 combined report filters, scope, pagination, premium and IST",
    async () => {
      const fetchReport = async (c: string, params: object) =>
        (
          await request("/api/reports", c, {
            month,
            metric: "visits",
            ...params,
          })
        ).json();
      for (const period of ["2020-01", "2020-02"])
        assert.equal((await fetchReport(agent, { month: period })).count, 1);
      db.exec("SAVEPOINT fixtures");
      try {
        const product = db
          .prepare("select id from catalog where kind='Product' limit 1")
          .get()!.id;
        const source = db
          .prepare("select id from catalog where kind='Source' limit 1")
          .get()!.id;
        const now = Date.now();
        db.prepare(
          "update leads set name=?,stage='Policy Issued',issued=?,actual=12345,area='North',product=?,source=? where id=?",
        ).run('=Demo,"X"', now, product, source, leadId);
        for (let i = 0; i < 12; i++)
          db.prepare(
            "insert into events(lead,agent,actor,time,kind,detail) values (?,?,?,?,'Visit','demo')",
          ).run(leadId, aid, aid, now);
        const day = new Date(now + 19800000).toISOString().slice(0, 10);
        const filters = {
          agent: aid,
          supervisor: doA,
          from: day,
          to: day,
          stage: "Policy Issued",
          area: "North",
          product: db
            .prepare("select name from catalog where id=?")
            .get(product)!.name,
          source: db.prepare("select name from catalog where id=?").get(source)!
            .name,
        };
        const first = await fetchReport(owner, filters);
        assert.ok(first.count >= 12);
        assert.equal(first.summary[0].visits, first.count);
        assert.equal(first.details.length, 10);
        const second = await fetchReport(owner, { ...filters, page: 2 });
        assert.equal(second.details.length, first.count - 10);
        const file = (await fetchReport(a, { ...filters, export: true })).csv;
        assert.equal(file.split("\r\n").length, first.count + 1);
        assert.ok(file.includes("'=Demo," + '""X""'));
        for (const user of [peer, b])
          assert.equal(
            (await fetchReport(user, { ...filters, export: true })).csv.split(
              "\r\n",
            ).length,
            1,
          );
        assert.equal(
          (await fetchReport(agent, { ...filters, area: "South" })).count,
          0,
        );
        const money = await fetchReport(agent, {
          ...filters,
          metric: "collected",
        });
        assert.equal(money.summary[0].collected, 12345);
        assert.equal(money.details[0].amount, 12345);
        assert.match(
          (
            await fetchReport(agent, {
              ...filters,
              metric: "collected",
              export: true,
            })
          ).csv,
          /123\.45/,
        );
      } finally {
        db.exec("ROLLBACK TO fixtures; RELEASE fixtures");
      }
    },
  );
  await t.test("P5 inactivity cutoff, resets and terminal stages", async () => {
    db.exec("SAVEPOINT stale");
    try {
      const stale = async () =>
        (
          await (
            await request("/api/reports", agent, { month, metric: "stale" })
          ).json()
        ).count;
      const cutoff = Date.now() - 14 * 86400000;
      db.prepare("update events set time=? where lead=?").run(
        cutoff - 1,
        leadId,
      );
      db.prepare(
        "update leads set created=?,followup='2099-01-01' where id=?",
      ).run(cutoff + 60000, leadId);
      assert.equal(await stale(), 0);
      db.prepare("update leads set created=? where id=?").run(cutoff, leadId);
      assert.equal(await stale(), 1);
      for (const kind of ["Stage changed", "Visit", "Note", "Follow-up"]) {
        const id = db
          .prepare(
            "insert into events(lead,agent,actor,time,kind,detail) values(?,?,?,?,?,'reset')",
          )
          .run(leadId, aid, aid, Date.now(), kind).lastInsertRowid;
        assert.equal(await stale(), 0);
        db.prepare("delete from events where id=?").run(id);
        assert.equal(await stale(), 1);
      }
      db.prepare("update leads set stage='Lost' where id=?").run(leadId);
      assert.equal(await stale(), 0);
      db.prepare(
        "update leads set stage='Policy Issued',actual=1,issued=1 where id=?",
      ).run(leadId);
      assert.equal(await stale(), 0);
    } finally {
      db.exec("ROLLBACK TO stale; RELEASE stale");
    }
  });
  await t.test(
    "TC17–18 private recipients, decisions and single credit",
    async () => {
      const inbox = async (c: string) =>
        (await (await request("/api/meetings", c)).json()).rows;
      const scheduled = Date.now() + 3600000;
      const ask = (destination: number) =>
        request("/api/meetings", agent, {
          id: leadId,
          destination,
          action: "request",
          scheduled,
        });
      assert.equal((await ask(doB)).status, 403);
      assert.equal((await ask(doA)).status, 200);
      const alerts = "/api/meeting-notifications";
      async function badge(cookie: string, ids?: number[]) {
        const result = await (
          await request(alerts, cookie, ids ? { ids } : undefined)
        ).json();
        return {
          count: result.count,
          ids:
            typeof result.ids === "string"
              ? JSON.parse(result.ids)
              : result.ids,
        };
      }
      async function renderedBadge(cookie: string, expected: number) {
        const { window } = new JSDOM(readFileSync("dist/index.html", "utf8"), {
          url: baseUrl,
          runScripts: "outside-only",
        });
        window.fetch = (path, init) =>
          request(
            String(path),
            cookie,
            init?.body ? JSON.parse(String(init.body)) : undefined,
          );
        try {
          window.eval(readFileSync("dist/main.js", "utf8"));
          for (let i = 0; i < 100; i++) {
            if (
              window.document.querySelector(".meetingBadge")?.textContent ===
              String(expected)
            )
              break;
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          assert.equal(
            window.document.querySelector(".meetingBadge")?.textContent,
            String(expected),
          );
        } finally {
          window.close();
        }
      }
      const unread = await badge(a);
      await renderedBadge(a, 1);
      assert.equal(unread.count, 1);
      assert.equal((await badge(owner, unread.ids)).count, 0);
      assert.equal((await badge(a)).count, 1);
      assert.equal((await badge(a, unread.ids)).count, 0);
      assert.equal((await inbox(owner)).length, 0);
      assert.equal((await inbox(peer)).length, 0);
      const id = (await inbox(a))[0].id;
      const act = (c: string, action: string, note = "") =>
        request("/api/meetings", c, {
          id,
          action,
          note,
          scheduled: scheduled + 1000,
        });
      assert.equal((await act(owner, "accept")).status, 403);
      assert.equal((await act(a, "reschedule")).status, 400);
      assert.equal((await act(a, "reschedule", "Travel")).status, 200);
      assert.equal((await inbox(agent))[0].reason, "Travel");
      assert.equal((await badge(agent)).count, 1);
      assert.equal((await badge(peer)).count, 0);
      assert.equal((await act(a, "complete", "Early")).status, 409);
      db.prepare("update meetings set scheduled=1 where id=?").run(id);
      const before = (await report(agent))[0].visits;
      assert.equal((await act(a, "complete")).status, 400);
      assert.equal((await act(a, "complete", "Discussed")).status, 200);
      assert.equal((await act(a, "complete", "Retry")).status, 409);
      assert.equal((await report(agent))[0].visits, before + 1);
      assert.equal((await inbox(agent))[0].outcome, "Discussed");
      assert.equal((await ask((await home(owner)).me.id)).status, 200);
      assert.equal((await badge(owner)).count, 1);
      assert.equal((await badge(a)).count, 0);
      await renderedBadge(owner, 1);
      const [ownerRequest] = await inbox(owner);
      assert.equal((await inbox(a)).length, 1);
      const decline = (note: string) =>
        request("/api/meetings", owner, {
          action: "decline",
          id: ownerRequest.id,
          note,
        });
      assert.equal((await decline(" ")).status, 400);
      assert.equal((await decline("Away")).status, 200);
      assert.equal((await inbox(agent))[0].status, "Declined");
      assert.equal((await inbox(agent))[0].reason, "Away");
    },
  );
  await t.test(
    "TC04–05 session revocation, preserved history and atomic team transfers",
    async () => {
      const team = (
        c: string,
        action: string,
        id: number,
        destination?: number,
      ) => request("/api/team", c, { action, id, destination });
      assert.equal((await team(owner, "deactivate", doA)).status, 409);
      assert.equal((await team(b, "deactivate", aid)).status, 403);
      assert.equal((await team(owner, "move", aid, doB)).status, 409);
      assert.equal((await home(agent)).me.manager, doA);
      const history = (await (await request(path, agent)).json()).history;
      assert.equal((await team(a, "deactivate", aid)).status, 200);
      assert.equal((await request("/api/home", agent)).status, 401);
      assert.equal(
        (await request("/api/login", "", profile("A1"))).status,
        401,
      );
      assert.equal((await request(path, a)).status, 200);
      assert.equal((await team(a, "reassign", aid, pid)).status, 200);
      assert.deepEqual(
        (await (await request(path, peer)).json()).history.slice(1),
        history,
      );
      assert.equal((await report(peer))[0].added, 0);
      assert.equal((await team(owner, "move", aid, doB)).status, 200);
      assert.equal((await team(owner, "move", pid, doB)).status, 409);
      db.prepare("update leads set mobile='9000000098' where id=?").run(leadId);
      assert.equal((await team(owner, "move", pid, doB)).status, 200);
      assert.equal((await request(path, a)).status, 404);
      assert.equal((await request(path, b)).status, 200);
      assert.equal((await team(owner, "deactivate", doA)).status, 200);
      assert.equal((await request("/api/home", a)).status, 401);
    },
  );
  await request("/api/logout", peer, {});
  assert.equal((await request("/api/home", peer)).status, 401);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../server/http.ts";
import { open, createUser } from "../server/db.ts";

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
  const request = (path: string, cookie = "", body?: object) =>
    fetch("http://127.0.0.1:" + address.port + path, {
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
    async () => {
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
      const created = await request(path, agent, lead);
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
  await request("/api/logout", agent, {});
  assert.equal((await request("/api/home", agent)).status, 401);
});

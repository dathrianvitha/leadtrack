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
  await request("/api/logout", agent, {});
  assert.equal((await request("/api/home", agent)).status, 401);
});

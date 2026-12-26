import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { open, createUser } from "../backend/server/db.ts";
import { app } from "../backend/server/http.ts";
import { leads } from "../backend/server/leads.ts";
import assert from "node:assert/strict";

// Only synthetic responses from a fresh in-memory database enter this test build.
export async function snapshot() {
  const db = open(true);
  const server = app(db);
  try {
    const owner = createUser(
      db,
      "Gesture test",
      "owner@example.test",
      randomUUID(),
      "owner",
      null,
    );
    const manager = createUser(
      db,
      "Test officer",
      "officer@example.test",
      randomUUID(),
      "do",
      null,
    );
    const id = createUser(
      db,
      "Test agent",
      "agent@example.test",
      randomUUID(),
      "agent",
      manager,
    );
    for (let i = 1; i <= 12; i++) {
      leads(
        db,
        { role: "agent", id },
        null,
        (status) => assert.ok(status < 400),
        {
          name: "Test lead " + i,
          mobile: String(i).padStart(10, "0"),
          note: "Navigation test",
        },
      );
    }
    const token = randomUUID().replaceAll("-", "").repeat(2);
    db.prepare("insert into sessions values(?,?,?)").run(
      token,
      owner,
      Date.now() + 60000,
    );
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const month = new Date(Date.now() + 19800000).toISOString().slice(0, 7);
    const records = {};
    for (const route of [
      "home",
      "leads",
      "meetings",
      "meeting-notifications",
      "stages",
      "analytics/" + month,
      "reports",
      ...Array.from({ length: 12 }, (_, i) => "leads/" + (i + 1)),
    ]) {
      const path = "/api/" + route;
      const response = await fetch(origin + path, {
        headers: { cookie: "lt=" + token, "Content-Type": "application/json" },
        ...(route === "reports"
          ? { method: "POST", body: JSON.stringify({ month, page: 1 }) }
          : {}),
      });
      assert.ok(response.ok, route + " " + response.status);
      records[path] = await response.json();
    }
    assert.equal(records["/api/leads"].rows.length, 12);
    assert.equal(records["/api/home"].me.role, "owner");
    assert.ok(!JSON.stringify(records).includes(token));
    return records;
  } finally {
    server.close();
    server.closeAllConnections();
    db.close();
  }
}

import { PGlite } from "@electric-sql/pglite";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
test("Hosted schema with simulated auth identities", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
 create role anon;
 create role authenticated;
 create schema auth;
 create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb,banned_until timestamptz);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 `);
  await db.exec(
    readFileSync("backend/supabase/migrations/001_leadtrack.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "backend/supabase/migrations/002_profile_metadata.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync("backend/supabase/migrations/003_workflow.sql", "utf8"),
  );
  await db.exec(
    readFileSync("backend/supabase/migrations/004_reports.sql", "utf8"),
  );
  await db.exec(
    readFileSync("backend/supabase/migrations/005_sync.sql", "utf8"),
  );
  await db.exec(
    readFileSync("backend/supabase/migrations/006_stages.sql", "utf8"),
  );
  await db.exec(
    readFileSync("backend/supabase/migrations/007_analytics.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "backend/supabase/migrations/008_meeting_notifications.sql",
      "utf8",
    ),
  );
  const ids = Array.from({ length: 5 }, () => randomUUID());
  await db.query(
    "insert into auth.users values($1,'owner@example.test','{}')",
    [ids[0]],
  );
  await db.query(
    "insert into leadtrack.users(identity_id,email,name,role) values($1,'owner@example.test','Owner','owner')",
    [ids[0]],
  );
  for (const i of [1, 2, 3, 4]) {
    const role = i < 3 ? "do" : "agent";
    const metadata = JSON.stringify({
      leadtrack: { name: "Demo" + i, role, manager: i < 3 ? null : i - 1 },
    });
    const delayed = i === 1 || i === 3;
    await db.query("insert into auth.users values($1,$2,$3)", [
      ids[i],
      i + "@example.test",
      delayed ? "{}" : metadata,
    ]);
    // Late metadata must provision exactly once. A repeated write must be harmless.
    await db.query("update auth.users set raw_app_meta_data=$1 where id=$2", [
      metadata,
      ids[i],
    ]);
  }
  assert.equal(
    (await db.query("select id from leadtrack.users")).rows.length,
    5,
  );
  await db.exec("set role anon");
  await assert.rejects(db.query("select public.leadtrack_api('home')"));
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from leadtrack.users"));
  async function rpc(i: number, route: string, body?: object) {
    await db.query("select set_config('test.uid',$1,false)", [ids[i]]);
    const r = await db.query<{ data: Record<string, unknown> }>(
      "select public.leadtrack_api($1,$2) as data",
      [route, body ? JSON.stringify(body) : null],
    );
    return r.rows[0].data;
  }
  assert.equal((await rpc(0, "home")).users instanceof Array, true);
  const sample = {
    name: "Demo",
    mobile: "9000000001",
    expected: "200",
    note: "Test",
    visit: true,
  };
  const sync = async (
    i: number,
    operation = "12345678-1234-4234-8234-123456789abc",
  ) => {
    await db.query("select set_config('test.uid',$1,false)", [ids[i]]);
    return (
      await db.query<{ data: Record<string, unknown> }>(
        "select public.leadtrack_sync($1) as data",
        [JSON.stringify({ ...sample, creator: 4, operation })],
      )
    ).rows[0].data;
  };
  assert.equal((await sync(4)).status, 403);
  assert.equal((await sync(3)).id, 1);
  assert.equal((await sync(3)).id, 1);
  assert.equal(
    (await sync(3, "22345678-1234-4234-8234-123456789abc")).status,
    409,
  );
  assert.equal((await rpc(3, "leads", sample)).status, 409);
  assert.equal((await rpc(2, "leads/1")).status, 404);
  assert.equal((await rpc(4, "leads/1")).status, 404);
  assert.equal((await rpc(1, "leads/1")).history instanceof Array, true);
  const month = new Date(Date.now() + 19800000).toISOString().slice(0, 7);
  const target = {
    month,
    agent: 4,
    leads: "5",
    meetings: "3",
    policies: "4",
    premium: "5000",
  };
  assert.equal((await rpc(2, "targets", target)).status, 403);
  assert.deepEqual(await rpc(1, "targets", target), {});
  await rpc(3, "leads/1", {
    ...sample,
    stage: "Policy Issued",
    actual: "100.01",
    revision: 1,
  });
  const rename = {
    action: "save",
    key: "Policy Issued",
    category: "won",
    enabled: true,
    label: "Approved",
  };
  assert.equal((await rpc(1, "stages", rename)).status, 403);
  assert.equal(
    (await rpc(0, "stages", { action: "delete", key: "New" })).status,
    409,
  );
  assert.ok(Array.isArray(await rpc(0, "stages", rename)));
  assert.ok(
    Array.isArray(
      await rpc(0, "stages", {
        action: "add",
        category: "won",
        label: "Completed",
      }),
    ),
  );
  const insights = async (i: number) => {
    await rpc(i, "home");
    return (
      await db.query<{
        data: { kind: string; title: string; total: number; size: number }[];
      }>("select public.leadtrack_analytics($1) as data", [month])
    ).rows[0].data;
  };
  const stats = await insights(1);
  assert.equal(stats.find((s) => s.title === "Approved")?.total, 1);
  assert.equal(stats.filter((s) => s.kind === "agent").length, 1);
  assert.equal(
    (await insights(2)).find((s) => s.title === "Approved")?.size,
    0,
  );
  assert.ok(
    Array.isArray(await rpc(0, "stages", { ...rename, label: rename.key })),
  );
  const [row] = Object.values(await rpc(1, "dashboard/" + month)) as Record<
    string,
    number
  >[];
  assert.equal(row.collected, 10001);
  assert.equal(row.policies, 4);
  assert.equal(row.visits, 2);
  const ask = {
    action: "request",
    id: 1,
    destination: 1,
    scheduled: Date.now() + 600000,
  };
  assert.equal((await rpc(4, "meetings", ask)).status, 403);
  assert.deepEqual(await rpc(3, "meetings", ask), {});
  async function badge(i: number, ids: number[] | null = null) {
    await rpc(i, "home");
    return (
      await db.query<{ data: { count: number; ids: number[] } }>(
        "select public.leadtrack_meeting_notifications($1) data",
        [ids],
      )
    ).rows[0].data;
  }
  assert.equal((await badge(1)).count, 0);
  assert.equal((await badge(0)).count, 1);
  assert.equal((await badge(0, (await badge(0)).ids)).count, 0);
  assert.deepEqual((await rpc(1, "meetings")).rows, []);
  const accept = { id: 1, action: "accept" };
  assert.equal((await rpc(1, "meetings", accept)).status, 403);
  assert.deepEqual(await rpc(0, "meetings", accept), {});
  assert.equal((await badge(3)).count, 1);
  assert.equal((await badge(4)).count, 0);
  await db.exec(
    "reset role;update leadtrack.meetings set scheduled=1;set role authenticated",
  );
  const complete = { id: 1, action: "complete", note: "Held" };
  assert.deepEqual(await rpc(0, "meetings", complete), {});
  assert.equal((await rpc(0, "meetings", complete)).status, 409);
  assert.equal(
    ((await rpc(3, "dashboard/" + month)) as unknown as (typeof row)[])[0]
      .visits,
    3,
  );
  const rowsFor = async (i: number) => {
    await db.query("select set_config('test.uid',$1,false)", [ids[i]]);
    return (
      await db.query<{ rows: import("../backend/server/reports.ts").Entry[] }>(
        "select public.leadtrack_report($1) as rows",
        [month],
      )
    ).rows[0].rows;
  };
  const reportRows = await rowsFor(3);
  assert.equal(reportRows.filter((r) => r.metric === "visits").length, 3);
  assert.equal(reportRows.find((r) => r.metric === "issued")?.amount, 10001);
  assert.ok((await rowsFor(2)).every((r) => !r.lead));
  assert.ok((await rowsFor(4)).every((r) => !r.lead));
  await rpc(3, "leads/1", { ...sample, stage: "Met", revision: 2 });
  await db.exec(
    "reset role;update leadtrack.leads set created=1;update leadtrack.events set time=1;set role authenticated",
  );
  assert.equal(
    (await rowsFor(1)).filter((r) => r.metric === "stale").length,
    1,
  );
  assert.equal(
    (
      Object.values(await rpc(3, "dashboard/" + month))[0] as Record<
        string,
        number
      >
    ).issued,
    0,
  );
  const move = { id: 4, action: "move", destination: 3 };
  const disable = { id: 4, action: "deactivate" };
  assert.equal((await rpc(0, "team", { ...disable, id: 2 })).status, 409);
  assert.equal((await rpc(1, "team", move)).status, 403);
  await rpc(4, "leads", sample);
  assert.equal((await rpc(0, "team", move)).status, 409);
  assert.equal((await rpc(2, "leads/1")).status, 404);
  await db.exec(
    "reset role;update leadtrack.leads set mobile='9000000099' where agent=5;set role authenticated",
  );
  assert.deepEqual(await rpc(0, "team", move), {});
  assert.equal((await rpc(1, "leads/1")).status, 404);
  assert.deepEqual(await rpc(2, "team", disable), {});
  assert.equal((await rpc(3, "home")).status, 403);
  assert.equal((await rpc(3, "leads/1")).status, 403);
  assert.deepEqual(
    await rpc(2, "team", { id: 4, action: "reassign", destination: 5 }),
    {},
  );
  assert.ok((await rpc(4, "leads/1")).history);
  const config = Object.values(await rpc(0, "stages")) as {
    name: string;
    label: string;
  }[];
  const custom = config.find((s) => s.label === "Completed")!.name;
  const lead = (await rpc(4, "leads/1")).lead as Record<string, unknown>;
  await db.exec(
    "reset role; update leadtrack.leads set created=(extract(epoch from now())*1000)::bigint where id=1; set role authenticated",
  );
  const change = { ...lead, expected: "200", stage: custom, actual: "45" };
  assert.equal((await rpc(4, "leads/1", change)).id, 1);
  const renameCustom = {
    action: "save",
    key: custom,
    label: "Paid",
    category: "won",
    enabled: false,
  };
  assert.ok(Array.isArray(await rpc(0, "stages", renameCustom)));
  assert.equal((await insights(4)).find((s) => s.kind === "agent")?.total, 1);
  assert.equal((await insights(4)).find((s) => s.title === "Paid")?.total, 1);
  assert.ok(
    JSON.stringify((await rpc(4, "leads/1")).history).includes("Completed"),
  );
  assert.equal(
    (await rpc(0, "stages", { action: "delete", key: custom })).status,
    409,
  );
  assert.deepEqual(await rpc(0, "team", { ...disable, id: 2 }), {});
});
test("Vercel output includes the HTML and its assets", () => {
  const html = readFileSync("dist/index.html", "utf8");
  for (const asset of ["main.css", "main.js"]) {
    assert.ok(html.includes("/" + asset));
    assert.ok(readFileSync("dist/" + asset).length);
  }
});

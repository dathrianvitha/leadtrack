import { test } from "node:test";
import assert from "node:assert/strict";
import { app } from "../backend/server/http.ts";
import { open } from "../backend/server/db.ts";
import { runInNewContext } from "node:vm";
test("Preview manifest, standalone launch and real PNG dimensions", async (t) => {
  const db = open(true);
  const server = app(db).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", () => r(true)));
  t.after(() => {
    server.close();
    db.close();
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error();
  const origin = "http://127.0.0.1:" + addr.port;
  async function resource(path: string, mime: string) {
    const r = await fetch(origin + path);
    assert.equal(r.status, 200);
    assert.ok(r.headers.get("content-type")?.startsWith(mime));
    return r;
  }
  const html = await (await resource("/", "text/html")).text();
  assert.match(html, /rel="manifest" href="\/manifest.webmanifest"/);
  const m = await (
    await resource("/manifest.webmanifest", "application/manifest+json")
  ).json();
  assert.equal(m.name, "LeadTrack Test");
  assert.equal(m.short_name, "LT Test");
  assert.equal(m.id, "/");
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, "/");
  assert.equal(m.scope, "/");
  const sizes = new Set<string>();
  for (const icon of m.icons) {
    const png = Buffer.from(
      await (await resource(icon.src, "image/png")).arrayBuffer(),
    );
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
    assert.equal(icon.sizes, png.readUInt32BE(16) + "x" + png.readUInt32BE(20));
    sizes.add(icon.purpose + icon.sizes);
  }
  for (const required of ["any192x192", "any512x512", "maskable512x512"])
    assert.ok(sizes.has(required));
  const sw = await (await resource("/sw.js", "text/javascript")).text();
  assert.doesNotMatch(sw, /__BUILD_ID__/);
  const handlers: Record<
    string,
    (e: { waitUntil: (p: Promise<unknown>) => void }) => void
  > = {};
  const saved: string[] = [],
    deleted: string[] = [];
  let cached = false;
  let handle!: (e: object) => void;
  runInNewContext(sw, {
    self: {
      location: { origin },
      addEventListener: (name: string, fn: typeof handle) => {
        if (name === "fetch") handle = fn;
        else handlers[name] = fn;
      },
    },
    Request: class {
      url: string;
      constructor(path: string) {
        this.url = path;
      }
    },
    caches: {
      open: async () => ({
        addAll: async (req: Request[]) => saved.push(...req.map((r) => r.url)),
        match: async (path: string) =>
          cached && saved.includes(path) ? new Response("shell") : undefined,
      }),
      keys: async () => ["leadtrack-shell-previous", "another-app"],
      delete: async (key: string) => deleted.push(key),
    },
    URL,
    Response,
    fetch: () => Promise.reject(Error("offline")),
  });
  for (const name of ["install", "activate"]) {
    let task: Promise<unknown> | undefined;
    handlers[name]({
      waitUntil: (p) => {
        task = p;
      },
    });
    await task;
  }
  assert.deepEqual(deleted, ["leadtrack-shell-previous"]);
  assert.deepEqual(
    saved.sort(),
    [
      "/",
      "/main.css",
      "/main.js",
      "/manifest.webmanifest",
      "/icon-192.png",
      "/icon-512.png",
      "/maskable-512.png",
    ].sort(),
  );
  let result: Promise<Response> | undefined;
  const navigate = (path: string) =>
    handle({
      request: { mode: "navigate", method: "GET", url: origin + path },
      respondWith: (r: Promise<Response>) => {
        result = r;
      },
    });
  for (const path of [
    "/api/leads",
    "/api/home",
    "/api/meetings",
    "/api/reports",
    "/api/dashboard/2026-01",
    "/?user=1",
  ])
    navigate(path);
  assert.equal(result, undefined);
  navigate("/");
  const offline = await (result as unknown as Promise<Response>);
  assert.match(await offline.text(), /Reconnect/);
  cached = true;
  navigate("/");
  assert.equal(
    await (await (result as unknown as Promise<Response>)).text(),
    "shell",
  );
});

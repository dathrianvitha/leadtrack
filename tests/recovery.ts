import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { once } from "node:events";

test("Recovery routes use the recovery session and reject reused links", async (t) => {
  // Node runs TypeScript directly, while Vercel resolves compiled .js imports.
  const hooks = registerHooks({
    resolve(name, context, next) {
      return next(
        name === "../server/reports.js" ? "../server/reports.ts" : name,
        context,
      );
    },
  });
  const { default: handler } = await import("../backend/api/handler.ts");
  hooks.deregister();
  const password = randomUUID(),
    tokenHash = randomUUID(),
    access = randomUUID();
  let used = false,
    updates = 0,
    requests = 0,
    outage = false;
  const auth = createServer(async (req, res) => {
    let raw = "";
    for await (const part of req) raw += part;
    const body = JSON.parse(raw);
    res.setHeader("Content-Type", "application/json");
    if (req.url?.startsWith("/auth/v1/recover")) {
      requests++;
      res.statusCode = outage ? 503 : 200;
      return res.end("{}");
    }
    if (
      req.url === "/auth/v1/verify" &&
      body.type === "recovery" &&
      body.token_hash === tokenHash &&
      !used
    ) {
      used = true;
      return res.end(
        JSON.stringify({
          access_token: access,
          refresh_token: randomUUID(),
          expires_in: 3600,
          token_type: "bearer",
          user: { id: randomUUID() },
        }),
      );
    }
    if (
      req.url?.startsWith("/auth/v1/user") &&
      req.method === "PUT" &&
      req.headers.authorization === "Bearer " + access &&
      body.password === password
    ) {
      updates++;
      return res.end(JSON.stringify({ id: randomUUID() }));
    }
    res.statusCode = 400;
    res.end(JSON.stringify({ message: "expired" }));
  });
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const part of req) raw += part;
    await handler(Object.assign(req as IncomingMessage, { body: raw }), res);
  });
  const listen = async (s: typeof auth) => {
    s.listen(0, "127.0.0.1");
    await once(s, "listening");
    t.after(() => {
      s.close();
      s.closeAllConnections();
    });
    const address = s.address();
    assert.ok(address && typeof address !== "string");
    return "http://127.0.0.1:" + address.port;
  };
  const url = await listen(server);
  const original = process.env;
  process.env = {
    ...original,
    SUPABASE_URL: await listen(auth),
    SUPABASE_PUBLISHABLE_KEY: randomUUID(),
    SUPABASE_SECRET_KEY: randomUUID(),
  };
  t.after(() => {
    process.env = original;
  });
  const post = (
    path: string,
    body: object,
    origin = "https://" + new URL(url).host,
  ) =>
    fetch(url + "/api/" + path, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const email = "agent@example.test";
  assert.equal(
    (await post("forgot-password", { email }, "https://example.test")).status,
    403,
  );
  assert.equal(
    (await post("forgot-password", { email: "invalid" })).status,
    400,
  );
  assert.equal(requests, 0);
  const result = await post("forgot-password", { email });
  assert.equal(result.status, 202);
  assert.deepEqual(await result.json(), {});
  assert.equal(requests, 1);
  outage = true;
  assert.equal((await post("forgot-password", { email })).status, 503);
  assert.equal(
    (await post("reset-password", { tokenHash, password: "short" })).status,
    400,
  );
  assert.equal(used, false);
  const updated = await post("reset-password", { tokenHash, password });
  assert.equal(updated.status, 200);
  assert.match(updated.headers.get("set-cookie") || "", /Max-Age=0/);
  assert.equal(
    (await post("reset-password", { tokenHash, password })).status,
    400,
  );
  assert.equal(updates, 1);
});

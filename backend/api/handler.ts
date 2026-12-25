import { report } from "../server/reports.js";
import { createClient } from "@supabase/supabase-js";
import type { IncomingMessage, ServerResponse } from "node:http";

const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};
type Profile = { active: boolean; role: string; id: number };
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  function send(status: number, value: unknown = {}) {
    res.statusCode = status;
    res.end(JSON.stringify(value));
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !secret)
    return send(503, { error: "Cloud configuration incomplete." });
  const post = req.method === "POST";
  if (
    post &&
    (req.headers.origin !== "https://" + req.headers.host ||
      req.headers["content-type"]?.split(";")[0] !== "application/json")
  )
    return send(403);
  if (!post && req.method !== "GET") return send(405);
  const parsed = new URL(req.url || "/", "https://localhost");
  const route =
    parsed.pathname === "/api/handler"
      ? parsed.searchParams.get("route")
      : parsed.pathname.slice(5);
  const token = req.headers.cookie?.match(
    /(?:^|; *)__Host-lt=([A-Za-z0-9._-]+)(?:;|$)/,
  )?.[1];
  const cookie = (jwt: string, seconds: number) =>
    res.setHeader(
      "Set-Cookie",
      "__Host-lt=" +
        jwt +
        "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
        seconds,
    );
  try {
    const body = post
      ? typeof req.body === "string"
        ? JSON.parse(req.body)
        : req.body
      : null;
    if (
      post &&
      (!body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        JSON.stringify(body).length > 16384)
    )
      return send(400);
    if (post && route === "forgot-password") {
      const email = typeof body.email === "string" ? body.email.trim() : "";
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return send(400);
      const client = createClient(url, key, options);
      const { error } = await client.auth.resetPasswordForEmail(email);
      // Keep recipient-specific responses indistinguishable.
      if (error && (!error.status || error.status >= 500)) return send(503);
      return send(202);
    }
    if (post && route === "reset-password") {
      const { tokenHash, password } = body;
      if (
        typeof tokenHash !== "string" ||
        !/^[A-Za-z0-9_-]{20,256}$/.test(tokenHash) ||
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128
      )
        return send(400);
      const client = createClient(url, key, options);
      const { data, error } = await client.auth.verifyOtp({
        token_hash: tokenHash,
        type: "recovery",
      });
      if (error || !data.session) return send(400);
      // Use the user-scoped recovery session, never the service key.
      const updated = await client.auth.updateUser({ password });
      if (updated.error) return send(400);
      cookie("", 0);
      return send(200);
    }
    if (post && route === "logout") {
      cookie("", 0);
      return send(200);
    }
    if (post && route === "login") {
      const client = createClient(url, key, options);
      const { data, error } = await client.auth.signInWithPassword({
        email: String(body.email).trim(),
        password: String(body.password),
      });
      if (error || !data.session)
        return send(error?.status === 429 ? 429 : 401);
      const { data: home, error: problem } = await client.rpc("leadtrack_api", {
        route: "home",
      });
      if (home?.status === 403) return send(403);
      if (problem || !home?.me) return send(503);
      cookie(data.session.access_token, data.session.expires_in);
      return send(200);
    }
    if (!token) return send(401);
    const client = createClient(url, key, {
      ...options,
      global: { headers: { Authorization: "Bearer " + token } },
    });
    if (route === "meeting-notifications") {
      const ids = post ? body.ids : null;
      if (
        post &&
        (!Array.isArray(ids) ||
          ids.length > 200 ||
          ids.some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647))
      )
        return send(400);
      const { data, error, status } = await client.rpc(
        "leadtrack_meeting_notifications",
        { seen_ids: ids },
      );
      if (error) return send(status === 401 ? 401 : 503);
      return send(data?.status ?? 200, data);
    }
    if (!post && route?.startsWith("analytics/")) {
      const { data, error } = await client.rpc("leadtrack_analytics", {
        period: route.slice(10),
      });
      if (error) return send(503);
      return send(data?.status ?? 200, data);
    }
    if (route === "reports" && post) {
      const { data, error } = await client.rpc("leadtrack_report", {
        period: body.month,
      });
      if (error) return send(503);
      if (!Array.isArray(data)) return send(data?.status ?? 403);
      return send(200, report(data, body));
    }
    if (route === "sync" && post) {
      const { data, error, status } = await client.rpc("leadtrack_sync", {
        payload: body,
      });
      if (error)
        return send(
          status === 401
            ? 401
            : error.code === "22003" ||
                error.code === "22P02" ||
                error.code === "22008"
              ? 400
              : 503,
        );
      return send(data?.status ?? 201, data);
    }
    if (route === "users" && post) {
      const { data, error } = await client.rpc("leadtrack_api", {
        route: "home",
      });
      const me: Profile = data?.me;
      if (error || !me || !["owner", "do"].includes(me.role)) return send(403);
      const role = body.role;
      if (role !== "agent" && !(role === "do" && me.role === "owner"))
        return send(403);
      const manager = role === "agent" ? Number(body.manager || me.id) : null;
      if (
        role === "agent" &&
        manager !== me.id &&
        !(
          me.role === "owner" &&
          data.users.some(
            (u: Profile) => u.active && u.role === "do" && u.id === manager,
          )
        )
      )
        return send(403);
      if (
        typeof body.password !== "string" ||
        body.password.length < 12 ||
        body.password.length > 128 ||
        typeof body.name !== "string" ||
        !body.name.trim() ||
        body.name.length > 80
      )
        return send(400);
      const admin = createClient(url, secret, options);
      const result = await admin.auth.admin.createUser({
        email: String(body.email).trim(),
        password: body.password,
        email_confirm: true,
        app_metadata: { leadtrack: { name: body.name, role, manager } },
      });
      return send(result.error ? 400 : 201);
    }
    if (
      !route ||
      !(
        post
          ? /^(stages|meetings|team|targets|catalog|leads(\/\d+)?)$/
          : /^(stages|meetings|home|dashboard\/\d{4}-\d{2}|leads(\/\d+)?)$/
      ).test(route)
    )
      return send(404);
    const { data, error, status } = await client.rpc("leadtrack_api", {
      route,
      payload: body,
    });
    if (error)
      return send(status === 401 ? 401 : status >= 500 ? 503 : 400, {
        error: "Check your access and input values.",
      });
    return send(data?.status ?? (post && route === "leads" ? 201 : 200), data);
  } catch {
    return send(503);
  }
}

import { stages } from "./stages.ts";
import { localReport } from "./reportQuery.ts";
import { workflow } from "./workflow.ts";
import { dashboard, setTarget } from "./dashboard.ts";
import { leads } from "./leads.ts";
import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createUser, open, passwordHash } from "./db.ts";

export function app(db: ReturnType<typeof open>) {
  const dummy = passwordHash(randomBytes(32).toString("hex"));
  return createServer(async (req, res) => {
    const send = (code: number, data: unknown = {}) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    const path = req.url;
    const assets = new Map([
      ["/manifest.webmanifest", "application/manifest+json"],
      ["/sw.js", "text/javascript"],
      ["/icon-192.png", "image/png"],
      ["/icon-512.png", "image/png"],
      ["/maskable-512.png", "image/png"],
    ]);
    const leadRoute = path?.match(/^\/api\/leads(?:\/(\d+))?$/);
    const leadId = leadRoute?.[1] ? Number(leadRoute[1]) : null;
    try {
      if (!/^127\.0\.0\.1:\d+$/.test(req.headers.host || "")) return send(403);
      const mime = path && assets.get(path);
      if (mime && req.method === "GET") {
        res.setHeader("Content-Type", mime);
        res.end(readFileSync("dist" + path));
        return;
      }
      if (
        req.method === "GET" &&
        (path === "/" || path === "/main.js" || path === "/main.css")
      ) {
        const file = path === "/" ? "dist/index.html" : "dist" + path;
        res.setHeader(
          "Content-Type",
          path === "/"
            ? "text/html"
            : path.endsWith("css")
              ? "text/css"
              : "text/javascript",
        );
        res.end(readFileSync(file));
        return;
      }
      const token =
        req.headers.cookie?.match(/(?:^|; *)lt=([a-f0-9]{64})(?:;|$)/)?.[1] ||
        "";
      const me = db
        .prepare(
          "select id,name,email,role,manager from users join sessions on uid=id where active and token=? and expires>?",
        )
        .get(token, Date.now());
      function meetingBadge() {
        return send(
          200,
          db
            .prepare(
              "SELECT count(*) AS count,coalesce((SELECT json_group_array(id) FROM (SELECT id FROM unread_meeting_notifications WHERE recipient=? ORDER BY id LIMIT 200)), '[]') AS ids FROM unread_meeting_notifications WHERE recipient=?",
            )
            .get(me?.id ?? null, me?.id ?? null),
        );
      }
      if (req.method === "GET") {
        if (!me) return send(401);
        if (path?.startsWith("/api/analytics/"))
          return dashboard(
            db,
            me,
            path.slice("/api/analytics/".length),
            send,
            true,
          );
        if (path?.startsWith("/api/dashboard/"))
          return dashboard(db, me, path.slice("/api/dashboard/".length), send);
        if (path === "/api/meeting-notifications") return meetingBadge();
        if (path === "/api/meetings") return workflow(db, me, false, send);
        if (path === "/api/stages") return stages(db, me.role, send);
        if (leadRoute) return leads(db, me, leadId, send);
        if (path === "/admin" && me.role === "agent") return send(403);
        if (path !== "/api/home" && path !== "/admin") return send(404);
        const columns = "select id,name,email,manager,role,active from users ";
        const users =
          me.role === "owner"
            ? db.prepare(columns + "order by name").all()
            : me.role === "do"
              ? db.prepare(columns + "where manager=? order by name").all(me.id)
              : [];
        return send(200, {
          me,
          users,
          catalog:
            me.role === "owner"
              ? db.prepare("select * from catalog order by kind,name").all()
              : [],
        });
      }
      if (
        req.method !== "POST" ||
        req.headers["content-type"] !== "application/json" ||
        (req.headers.origin &&
          req.headers.origin !== "http://" + req.headers.host)
      )
        return send(403);
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 16384) return send(413);
      }
      const b = JSON.parse(raw);
      if (path === "/api/logout") {
        db.prepare("delete from sessions where token=?").run(token);
        res.setHeader(
          "Set-Cookie",
          "lt=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        );
        return send(200);
      }
      if (path === "/api/login") {
        const user = db
          .prepare("select id,hash from users where active and email=?")
          .get(String(b.email).trim());
        const hash = String(user?.hash || dummy);
        const candidate = passwordHash(String(b.password), hash.split(":")[0]);
        if (
          !timingSafeEqual(Buffer.from(candidate), Buffer.from(hash)) ||
          !user
        )
          return send(401);
        const key = randomBytes(32).toString("hex");
        db.prepare("delete from sessions where token=? or expires<=?").run(
          token,
          Date.now(),
        );
        db.prepare("insert into sessions values(?,?,?)").run(
          key,
          user.id,
          Date.now() + 28800000,
        );
        res.setHeader(
          "Set-Cookie",
          "lt=" + key + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800",
        );
        return send(200);
      }
      if (
        me &&
        !db
          .prepare(
            "select id from users where id=? and active and manager is ?",
          )
          .get(me.id, me.manager)
      )
        return send(401);
      if (path === "/api/meeting-notifications") {
        if (!me) return send(401);
        const ids: unknown = b?.ids;
        if (
          !Array.isArray(ids) ||
          ids.length > 200 ||
          ids.some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647)
        )
          return send(400);
        db.prepare(
          "UPDATE meeting_notifications SET seen=1 WHERE recipient=? AND seen=0 AND id IN (SELECT value FROM json_each(?))",
        ).run(me.id, JSON.stringify(ids));
        return meetingBadge();
      }
      if (me && (path === "/api/team" || path === "/api/meetings") && b)
        return workflow(db, me, path === "/api/team", send, b);
      if (me && path === "/api/stages") return stages(db, me.role, send, b);
      if (me && path === "/api/reports")
        return send(200, localReport(db, me, b));
      if (path === "/api/sync") {
        if (!me) return send(401);
        if (me.role !== "agent" || me.id !== b?.creator) return send(403);
        if (
          typeof b.operation !== "string" ||
          !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(b.operation)
        )
          return send(400);
        return leads(db, me, null, send, b, b.operation);
      }
      if (leadRoute && me) return leads(db, me, leadId, send, b);
      if (!me || me.role === "agent") return send(403);
      if (path === "/api/targets") return setTarget(db, me, b, send);
      if (path === "/api/users") {
        if (b.role !== "agent" && !(me.role === "owner" && b.role === "do"))
          return send(403);
        let manager = null;
        if (b.role === "agent") {
          manager = Number(b.manager || me.id);
          if (
            manager !== me.id &&
            (me.role !== "owner" ||
              !db
                .prepare(
                  "select id from users where active and role='do' and id=?",
                )
                .get(manager))
          )
            return send(403);
        }
        if (typeof b.password !== "string") return send(400);
        createUser(db, b.name, b.email.trim(), b.password, b.role, manager);
        return send(201);
      }
      if (path === "/api/catalog" && me.role === "owner") {
        const name = b.name.trim();
        if (!name || name.length > 80) return send(400);
        if (b.id)
          db.prepare("update catalog set name=?, archived=? where id=?").run(
            name,
            b.archived ? 1 : 0,
            b.id,
          );
        else
          db.prepare("insert into catalog(kind,name) values(?,?)").run(
            b.kind,
            name,
          );
        return send(200);
      }
      return send(403);
    } catch {
      return send(400);
    }
  });
}

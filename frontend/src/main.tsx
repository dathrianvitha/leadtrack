import { Management, Meetings } from "./Workflow";
import { Dashboard } from "./Dashboard";
import { Leads } from "./Leads";
import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import "./main.css";
import { Icon, Landscape } from "./Art";

const roles = {
  owner: "Master Admin",
  do: "Development Officer",
  agent: "Agent",
};
export type User = {
  active: boolean | number;
  id: number;
  name: string;
  email: string;
  role: keyof typeof roles;
  manager: number | null;
};
type Home = {
  me: User;
  users: User[];
  catalog: { id: number; name: string; kind: string; archived: number }[];
};
const brand = (
  <strong className="brand">
    <b>↗</b> LeadTrack
  </strong>
);

function OwnerDirectory({
  users,
  load,
}: {
  users: User[];
  load: () => Promise<void>;
}) {
  const [view, open] = useState<"do" | "agent" | null>(null);
  const agents = users.filter((u) => u.role === "agent");
  const officers = users.filter((u) => u.role === "do");
  const members = view === "do" ? officers : agents;
  if (!view)
    return (
      <section>
        <h2>Team overview</h2>
        <div className="teamTiles">
          {(["do", "agent"] as const).map((role) => {
            const people = role === "do" ? officers : agents;
            const active = people.filter((u) => u.active).length;
            const title = role === "do" ? "DOs" : "Agents";
            return (
              <button
                className="teamTile"
                key={role}
                onClick={() => open(role)}
              >
                <span>
                  <Icon name={role === "do" ? "policies" : "Team"} />
                  Total {title}
                </span>
                <strong>{people.length}</strong>
                <span className="teamStats">
                  <span>{active} Active</span>
                  <span>{people.length - active} Inactive</span>
                </span>
                <span>View {title} →</span>
              </button>
            );
          })}
        </div>
      </section>
    );
  return (
    <section>
      <button className="light teamBack" onClick={() => open(null)}>
        ← Back to Team
      </button>
      <h2>
        {view === "do" ? "Development Officers" : "Agents"} · {members.length}
      </h2>
      {!members.length && (
        <p>
          {view === "do" ? "No development officers yet." : "No agents yet."}
        </p>
      )}
      {members.map((u) => {
        const manager = users.find((x) => x.id === u.manager);
        return (
          <article className="member" key={u.id}>
            <span className="avatar" aria-hidden="true">
              {u.name.trim().slice(0, 1).toUpperCase()}
            </span>
            <b>{u.name}</b>
            <p>{u.email}</p>
            <p>
              {view === "do"
                ? "Assigned agents: " +
                  agents.filter((a) => a.manager === u.id).length
                : "Reports to: " +
                  (manager?.role === "owner"
                    ? "Master Admin · " + manager.name
                    : (manager?.name ?? "Unassigned"))}
            </p>
            <em className="memberStatus">{u.active ? "Active" : "Inactive"}</em>
            <Management u={u} users={users} owner={true} load={load} />
          </article>
        );
      })}
    </section>
  );
}
function Greeting({ name }: { name: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const hour = now.getHours();
  return (
    <>
      <h1>
        Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"},{" "}
        {name}
      </h1>
      <time dateTime={now.toISOString()}>
        {now.toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      </time>
    </>
  );
}
function App() {
  const [home, setHome] = useState<Home | null>();
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("Team");
  const [role, setRole] = useState("agent");
  const [busy, setBusy] = useState(false);
  async function load() {
    const r = await fetch("/api/home");
    setHome(r.ok ? await r.json() : null);
  }
  useEffect(() => {
    load().catch(() => {
      setHome(null);
      setNotice("Could not connect. Try again.");
    });
  }, []);
  async function save(action: string, body: object, form?: HTMLFormElement) {
    setBusy(true);
    setNotice("");
    try {
      const r = await fetch("/api/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        setNotice(
          r.status === 503
            ? "Sign-in service is not configured or unavailable."
            : r.status === 429
              ? "Too many attempts. Please try later."
              : action === "login"
                ? "Email or password is incorrect."
                : "Could not save. Check permissions, fields and duplicates.",
        );
        if (action !== "login") await load();
        return;
      }
      form?.reset();
      if (action === "logout") {
        setTab("Team");
        setHome(null);
      }
      setRole("agent");
      if (action !== "logout") await load();
      if (action === "users" || action === "catalog")
        setNotice("Changes saved.");
    } catch {
      setNotice("Connection interrupted. Refresh to check your changes.");
    } finally {
      setBusy(false);
    }
  }
  const submit = (action: string) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    save(action, Object.fromEntries(new FormData(form)), form);
  };
  const message = <p role="status">{notice}</p>;
  const credentials = (
    <>
      <label>
        Email address
        <input
          name="email"
          type="email"
          autoComplete={home ? "off" : "username"}
          required
        />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          minLength={home ? 12 : 1}
          maxLength={128}
          placeholder={home ? "At least 12 characters" : ""}
          autoComplete={home ? "new-password" : "current-password"}
          required
        />
      </label>
    </>
  );
  if (home === undefined) return <main>Opening workspace…</main>;
  if (!home)
    return (
      <main className="login">
        <section>
          {brand}
          <div>
            <small>TEAM WORKSPACE</small>
            <h1>Welcome back</h1>
            <p>Sign in to your team workspace.</p>
          </div>
          <form onSubmit={submit("login")}>
            {credentials}
            <button disabled={busy}>Sign in →</button>
            {message}
          </form>
          <footer>Need access? Contact your team administrator.</footer>
        </section>
        <aside aria-hidden="true">
          <Landscape />
        </aside>
      </main>
    );
  const { me, users, catalog } = home;
  const owner = me.role === "owner";
  const current = me.role === "agent" && tab === "Team" ? "Leads" : tab;
  const primary =
    me.role === "agent"
      ? ["Leads", "Dashboard", "Meetings"]
      : ["Team", "Dashboard", "Leads", "Meetings"];
  function link(t: string) {
    return (
      <button
        key={t}
        aria-current={current === t ? "page" : undefined}
        className={current === t ? "" : "light"}
        onClick={(e) => {
          e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
          setTab(t);
          setNotice("");
          document.documentElement.scrollTop = 0;
        }}
      >
        <Icon name={t} />
        {t}
      </button>
    );
  }
  return (
    <>
      <header>
        {brand}
        <button
          className="light logout"
          disabled={busy}
          onClick={() => save("logout", {})}
        >
          <Icon name="exit" />
          Sign out
        </button>
        <nav aria-label="Workspace">
          {primary.map(link)}
          {owner && (
            <>
              <details className="catalogLinks">
                <summary>
                  <Icon name="More" />
                  More
                </summary>
                {["Products", "Sources"].map(link)}
              </details>
              <button
                className={
                  "moreNav " +
                  (["Products", "Sources"].includes(current) ? "" : "light")
                }
                popoverTarget="catalogMenu"
              >
                <Icon name="More" />
                More
              </button>
              <div id="catalogMenu" popover="auto">
                {["Products", "Sources"].map(link)}
              </div>
            </>
          )}
        </nav>
      </header>
      <main>
        <div className="welcome">
          <Landscape />
          <small>
            {roles[me.role]} ·{" "}
            {me.role === "agent"
              ? "My account"
              : owner
                ? "Workspace overview"
                : "My team"}
          </small>
          <Greeting name={me.name} />
          <p>{me.email}</p>
        </div>
        {message}
        {tab === "Meetings" ? (
          <Meetings agent={me.role === "agent"} />
        ) : tab === "Dashboard" ? (
          <Dashboard key={me.id} agent={me.role === "agent"} />
        ) : me.role === "agent" || tab === "Leads" ? (
          <Leads
            key={me.id}
            role={me.role}
            agents={users.filter((u) => u.active && u.role === "agent")}
          />
        ) : tab === "Team" ? (
          <div className="grid">
            {owner ? (
              <OwnerDirectory users={users} load={load} />
            ) : (
              <section>
                <h2>Directory · {users.length}</h2>
                {!users.length && <p>Add your first agent to get started.</p>}
                {users.map((u) => (
                  <article key={u.id} className="member">
                    <span className="avatar" aria-hidden="true">
                      {u.name.trim().slice(0, 1).toUpperCase()}
                    </span>
                    <b>{u.name}</b>
                    <p>{u.email}</p>
                    <em>
                      {roles[u.role]}{" "}
                      {u.manager &&
                        " · " +
                          (users.find((x) => x.id === u.manager)?.name ||
                            me.name)}
                    </em>
                    <Management u={u} users={users} owner={owner} load={load} />
                  </article>
                ))}
              </section>
            )}
            <section>
              <h2>Add team member</h2>
              <form onSubmit={submit("users")}>
                <label>
                  Role
                  <select
                    name="role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="agent">Agent</option>
                    {owner && <option value="do">Development Officer</option>}
                  </select>
                </label>
                {owner && role === "agent" && (
                  <label>
                    Reports to
                    <select name="manager">
                      {users
                        .filter((u) => u.active && u.role !== "agent")
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} · {u.email}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <label>
                  Full name
                  <input name="name" required maxLength={80} />
                </label>
                {credentials}
                <button disabled={busy}>Create account</button>
              </form>
            </section>
          </div>
        ) : (
          <section key={tab}>
            <h2>{tab}</h2>
            <form className="row" onSubmit={submit("catalog")}>
              <input type="hidden" name="kind" value={tab.slice(0, -1)} />
              <input
                aria-label="New name"
                name="name"
                required
                maxLength={80}
                placeholder="New name"
              />
              <button disabled={busy}>Add</button>
            </form>
            {catalog
              .filter((c) => c.kind + "s" === tab)
              .map((c) => (
                <article key={c.id + c.name}>
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save("catalog", {
                        ...c,
                        name: new FormData(e.currentTarget).get("name"),
                      });
                    }}
                  >
                    <input
                      aria-label={"Rename " + c.name}
                      name="name"
                      defaultValue={c.name}
                      maxLength={80}
                      required
                    />
                    <button disabled={busy}>Save</button>
                    <button
                      disabled={busy}
                      type="button"
                      className="light"
                      onClick={() =>
                        save("catalog", { ...c, archived: !c.archived })
                      }
                    >
                      {c.archived ? "Restore" : "Archive"}
                    </button>
                  </form>
                </article>
              ))}
          </section>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      console.warn("LeadTrack service worker registration failed.");
    });
  });
}

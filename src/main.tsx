import { Management, Meetings } from "./Workflow";
import { Dashboard } from "./Dashboard";
import { Leads } from "./Leads";
import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import "./main.css";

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
            <small>AGENT WORKSPACE</small>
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
          <div className="orbit">
            <span>↗</span>
          </div>
        </aside>
      </main>
    );
  const { me, users, catalog } = home;
  const owner = me.role === "owner";
  return (
    <>
      <header>
        {brand}
        <button
          className="light"
          disabled={busy}
          onClick={() => save("logout", {})}
        >
          Sign out
        </button>
      </header>
      <main>
        <small>{roles[me.role]}</small>
        <h1>
          {me.role === "agent"
            ? "My account"
            : owner
              ? "Workspace overview"
              : "My team"}
        </h1>
        <p>
          {me.name} · {me.email}
        </p>
        {
          <nav>
            {(owner
              ? ["Team", "Dashboard", "Leads", "Products", "Sources"]
              : me.role === "agent"
                ? ["Leads", "Dashboard"]
                : ["Team", "Dashboard", "Leads"]
            )
              .concat("Meetings")
              .map((t) => (
                <button
                  key={t}
                  className={
                    (me.role === "agent" && tab === "Team" ? "Leads" : tab) ===
                    t
                      ? ""
                      : "light"
                  }
                  onClick={() => {
                    setTab(t);
                    setNotice("");
                  }}
                >
                  {t}
                </button>
              ))}
          </nav>
        }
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
            <section>
              <h2>Directory · {users.length}</h2>
              {!users.length && <p>Add your first agent to get started.</p>}
              {users.map((u) => (
                <article key={u.id}>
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

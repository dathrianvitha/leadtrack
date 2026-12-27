import { PasswordRecovery, takeRecoveryToken } from "./PasswordRecovery";
import {
  Navigation,
  useNavigation,
  useWorkspaceNavigation,
} from "./navigation";
import { useCallback } from "react";
import { Success } from "./Success";
import { Stages } from "./Stages";
import { useOutbox } from "./outbox";
import { useMeetingBadge } from "./MeetingBadge";
import { Management, Meetings } from "./Workflow";
import { Dashboard } from "./Dashboard";
import { Leads } from "./Leads";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "./main.css";
import { WorkspaceLoader, Shimmer, SyncCloud } from "./Loading";
import { Icon, LeadArtwork } from "./Art";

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
  loading,
  users,
  load,
}: {
  loading: boolean;
  users: User[];
  load: () => Promise<void>;
}) {
  const navigation = useNavigation();
  const view = navigation.page.directory;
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
                onClick={() => navigation.push({ directory: role })}
              >
                <span>
                  <Icon name={role === "do" ? "policies" : "Team"} />
                  Total {title}
                </span>
                <strong>
                  {loading ? (
                    <Shimmer label={"Loading " + title} />
                  ) : (
                    people.length
                  )}
                </strong>
                {loading ? (
                  <Shimmer />
                ) : (
                  <span className="teamStats">
                    <span>{active} Active</span>
                    <span>{people.length - active} Inactive</span>
                  </span>
                )}
                <span>View {title} →</span>
              </button>
            );
          })}
        </div>
      </section>
    );
  return (
    <section>
      <button className="light teamBack" onClick={() => navigation.back()}>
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
const sessionKey = "leadtrack:session";
function logoutPending() {
  try {
    return localStorage.getItem(sessionKey) === "pending";
  } catch {
    return false;
  }
}
function announce(status: "login" | "logout" | "pending") {
  try {
    localStorage.setItem(sessionKey, status);
  } catch {
    // Private browsing may disable storage. The current tab still unmounts.
  }
}
function Workspace() {
  const [version, reset] = useState(0);
  const [locked, lock] = useState(logoutPending);
  const [failed, fail] = useState(false);
  const [sending, send] = useState(false);
  useEffect(() => {
    function changed(e: StorageEvent) {
      if (e.key !== sessionKey) return;
      reset((n) => n + 1);
      lock(logoutPending());
      fail(logoutPending());
    }
    function hide() {
      document.getElementById("root")!.hidden = true;
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted)
        flushSync(() => {
          reset((n) => n + 1);
          lock(logoutPending());
          fail(logoutPending());
        });
      document.getElementById("root")!.hidden = false;
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  async function logout() {
    lock(true);
    fail(false);
    send(true);
    announce("pending");
    try {
      const r = await fetch("/api/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw Error();
      announce("logout");
      lock(false);
      reset((n) => n + 1);
    } catch {
      fail(true);
    } finally {
      send(false);
    }
  }
  if (locked)
    return (
      <main>
        <section>
          {brand}
          <h1>Workspace locked</h1>
          {sending ? (
            <p role="status">Signing out…</p>
          ) : (
            <>
              <p role="alert">
                {failed ? "Sign out could not be confirmed. " : ""}Reconnect and
                finish signing out before sharing this device.
              </p>
              <button onClick={logout}>Finish sign out</button>
            </>
          )}
        </section>
      </main>
    );
  return <App key={version} logout={logout} />;
}
function App({ logout }: { logout: () => void }) {
  const signOutDialog = useRef<HTMLDialogElement>(null);
  const [recover, setRecover] = useState(false);
  const [recoveryToken, setRecoveryToken] = useState(takeRecoveryToken);
  useEffect(() => {
    function readLink() {
      const token = takeRecoveryToken();
      if (token !== null) setRecoveryToken(token);
    }
    window.addEventListener("hashchange", readLink);
    window.addEventListener("pageshow", readLink);
    readLink();
    return () => {
      window.removeEventListener("hashchange", readLink);
      window.removeEventListener("pageshow", readLink);
    };
  }, []);
  const [visible, setVisible] = useState(false);
  const [home, setHome] = useState<Home | null>();
  const queue = useOutbox(home?.me.role === "agent" ? home.me.id : undefined);
  const meetingsBadge = useMeetingBadge(home?.me.id);
  const clearSuccess = useCallback(() => showSuccess(null), []);
  const [success, showSuccess] = useState<{
    label: string;
    policy: boolean;
  } | null>(null);
  useEffect(() => {
    if (queue.revision > 0) showSuccess({ label: "Lead saved", policy: false });
  }, [queue.revision]);
  const [notice, setNotice] = useState("");
  const navigation = useWorkspaceNavigation(
    home?.me.id,
    home?.me.role === "agent" ? "Leads" : "Team",
  );
  const tab = navigation.page.tab;
  const [role, setRole] = useState("agent");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const lastTab = useRef(tab);
  const requestId = useRef(0);
  async function load() {
    const id = ++requestId.current;
    setRefreshing(true);
    try {
      const r = await fetch("/api/home", { cache: "no-store" });
      if (!r.ok && r.status !== 401 && r.status !== 403) throw Error();
      const next = r.ok ? await r.json() : null;
      if (id === requestId.current) setHome(next);
    } finally {
      if (id === requestId.current) setRefreshing(false);
    }
  }
  useEffect(() => {
    const changed = lastTab.current !== tab;
    lastTab.current = tab;
    if (changed && tab === "Team" && home?.me.role === "owner")
      load().catch(() => setNotice("Could not refresh team counts."));
  }, [tab, home?.me.role]);
  useEffect(() => {
    let active = true;
    function reconnect() {
      if (active)
        load()
          .then(() => {
            window.removeEventListener("online", reconnect);
            setNotice("");
          })
          .catch(() => {});
    }
    load().catch(() => {
      if (!active) return;
      window.addEventListener("online", reconnect);
      setHome(null);
      setNotice("Reconnect to access your workspace.");
    });
    return () => {
      active = false;
      window.removeEventListener("online", reconnect);
    };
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
      if (action === "login") announce("login");
      setRole("agent");
      await load();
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
    if (action === "login") setVisible(false);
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
      <div>
        <label htmlFor="password">Password</label>
        <div className="passwordField">
          <input
            id="password"
            type={!home && visible ? "text" : "password"}
            name="password"
            minLength={home ? 12 : 1}
            maxLength={128}
            placeholder={home ? "At least 12 characters" : ""}
            autoComplete={home ? "new-password" : "current-password"}
            required
          />
          {!home && (
            <button
              type="button"
              disabled={busy}
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible((v) => !v)}
            >
              <Icon name={visible ? "eyeOff" : "eye"} />
            </button>
          )}
        </div>
      </div>
    </>
  );
  if (recover || recoveryToken !== null)
    return (
      <main className="login">
        <section>
          {brand}
          <PasswordRecovery
            key={recoveryToken ?? "request"}
            openLink={setRecoveryToken}
            token={recoveryToken ?? undefined}
            back={() =>
              recoveryToken !== null ? location.reload() : setRecover(false)
            }
          />
        </section>
        <aside aria-hidden="true">
          <LeadArtwork />
        </aside>
      </main>
    );
  if (home === undefined || (!home && busy && refreshing))
    return <WorkspaceLoader />;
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
            <button type="submit" disabled={busy}>
              Sign in →
            </button>
            <button
              type="button"
              className="light"
              onClick={() => setRecover(true)}
            >
              Forgot password?
            </button>
            {message}
            {notice === "Reconnect to access your workspace." && (
              <button
                type="button"
                className="light"
                onClick={() => window.location.reload()}
              >
                Try again
              </button>
            )}
          </form>
          <footer>Need access? Contact your team administrator.</footer>
        </section>
        <aside aria-hidden="true">
          <LeadArtwork />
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
          if (current === t || !navigation.push({ tab: t })) return;
          setNotice("");
        }}
      >
        <Icon name={t} />
        {t}
        {t === "Meetings" && meetingsBadge.count > 0 && (
          <span
            className="meetingBadge"
            aria-label={meetingsBadge.count + " unread meeting updates"}
          >
            {meetingsBadge.count > 99 ? "99+" : meetingsBadge.count}
          </span>
        )}
      </button>
    );
  }
  const showBack =
    navigation.depth > 0 && !navigation.page.lead && !navigation.page.directory;
  return (
    <>
      <dialog
        ref={signOutDialog}
        className="signOutDialog"
        aria-labelledby="signOutQuestion"
      >
        <h2 id="signOutQuestion">Are you sure you want to sign out?</h2>
        <div>
          <button
            autoFocus
            className="light"
            onClick={() => signOutDialog.current?.close()}
          >
            No
          </button>
          <button
            onClick={() => {
              signOutDialog.current?.close();
              void queue.signOut(logout);
            }}
          >
            Yes
          </button>
        </div>
      </dialog>
      <header>
        <strong className="brand">
          {showBack && (
            <button
              className="mobileBack"
              aria-label="Back"
              onClick={navigation.back}
            >
              ←
            </button>
          )}
          <b aria-hidden="true">↗</b> LeadTrack
        </strong>
        <button
          className="light logout"
          disabled={busy}
          onClick={() => signOutDialog.current?.showModal()}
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
                {["Products", "Sources", "Stages"].map(link)}
              </details>
              <button
                className={
                  "moreNav " +
                  (["Products", "Sources", "Stages"].includes(current)
                    ? ""
                    : "light")
                }
                popoverTarget="catalogMenu"
              >
                <Icon name="More" />
                More
              </button>
              <div id="catalogMenu" popover="auto">
                {["Products", "Sources", "Stages"].map(link)}
              </div>
            </>
          )}
        </nav>
      </header>
      <Navigation.Provider value={navigation}>
        <main
          onInputCapture={(e) => {
            const form = (e.target as HTMLElement).closest("form");
            if (form) form.dataset.dirty = "true";
          }}
          onChangeCapture={(e) => {
            const form = (e.target as HTMLElement).closest("form");
            if (form) form.dataset.dirty = "true";
          }}
          onResetCapture={(e) => {
            delete (e.target as HTMLFormElement).dataset.dirty;
          }}
        >
          {showBack && (
            <button className="light desktopBack" onClick={navigation.back}>
              ← Back
            </button>
          )}
          <div className="welcome">
            <LeadArtwork />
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
          {success && (
            <Success
              key={success.label + queue.revision}
              label={success.label}
              policy={success.policy}
              clear={clearSuccess}
            />
          )}
          {me.role === "agent" &&
            (!queue.online ||
              queue.rows.length > 0 ||
              queue.message ||
              !queue.enabled) && (
              <section className="syncPanel">
                <div className="syncStatus" role="status">
                  <SyncCloud
                    running={queue.running}
                    done={
                      queue.online &&
                      !queue.running &&
                      !queue.rows.length &&
                      queue.message === "Lead synced."
                    }
                  />
                  <div>
                    <strong>
                      {queue.online ? "Online" : "Offline"} ·{" "}
                      {queue.running
                        ? "Syncing…"
                        : queue.rows.length + " pending"}
                    </strong>
                    <p>
                      {queue.enabled
                        ? queue.message
                        : "Offline saving unavailable on this device."}
                    </p>
                  </div>
                </div>
                {queue.rows.length > 0 && !queue.paused && (
                  <button
                    className="light"
                    disabled={queue.running || !queue.online}
                    onClick={queue.retry}
                  >
                    Sync now
                  </button>
                )}
                {queue.paused && (
                  <button onClick={() => window.location.reload()}>
                    Check session
                  </button>
                )}
                {queue.rows.some((r) => r.problem) && (
                  <p>Needs attention · Open Leads to review.</p>
                )}
              </section>
            )}
          {owner && tab === "Stages" ? (
            <Stages />
          ) : tab === "Meetings" ? (
            <Meetings
              agent={me.role === "agent"}
              onRead={meetingsBadge.update}
            />
          ) : tab === "Dashboard" ? (
            <Dashboard
              officer={me.role === "do"}
              key={me.id}
              agent={me.role === "agent"}
            />
          ) : me.role === "agent" || tab === "Leads" ? (
            <Leads
              onSuccess={(label, policy) => showSuccess({ label, policy })}
              key={me.id + "-" + navigation.restore}
              queue={queue}
              role={me.role}
              agents={users.filter((u) => u.active && u.role === "agent")}
            />
          ) : tab === "Team" ? (
            <div className="grid">
              {owner ? (
                <OwnerDirectory
                  loading={refreshing}
                  users={users}
                  load={load}
                />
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
                      <Management
                        u={u}
                        users={users}
                        owner={owner}
                        load={load}
                      />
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
      </Navigation.Provider>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Workspace />);

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      console.warn("LeadTrack service worker registration failed.");
    });
  });
}

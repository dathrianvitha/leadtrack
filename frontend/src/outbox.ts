import { useEffect, useRef, useState } from "react";

export type Draft = Record<string, string> & { visitFlag: string };
export type Pending = {
  creator: number;
  operation: string;
  fields: Draft;
  problem?: string;
};
const database = "leadtrack-pending";
const table = "leads";

// One transaction per change. An update is durable only after oncomplete.
function transact(
  creator: number,
  change?: (store: IDBObjectStore, rows: Pending[]) => void,
) {
  return new Promise<Pending[]>((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(table, {
        keyPath: ["creator", "operation"],
      });
      store.createIndex("creator", "creator");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(table, change ? "readwrite" : "readonly");
      db.close();
      const store = tx.objectStore(table);
      const read = () => store.index("creator").getAll(creator);
      let result = read();
      if (change)
        result.onsuccess = () => {
          change(store, result.result);
          result = read();
        };
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve(result.result);
    };
  });
}
export function useOutbox(creator?: number) {
  const [rows, show] = useState<Pending[]>([]);
  const [online, network] = useState(navigator.onLine);
  const [message, say] = useState("");
  const [revision, refresh] = useState(0);
  const [running, run] = useState(false);
  const [paused, pause] = useState(false);
  const [tick, wake] = useState(0);
  const saving = useRef(false);
  const enabled = !!creator && hasStorage();
  function hasStorage() {
    try {
      return !!window.indexedDB;
    } catch {
      return false;
    }
  }
  const retry = () => wake((n) => n + 1);
  useEffect(() => {
    show([]);
    say("");
    pause(false);
    if (!creator || !enabled) return;
    const connection = () => {
      network(navigator.onLine);
      retry();
    };
    network(navigator.onLine);
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("focus", connection);
    const timer = setInterval(retry, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("focus", connection);
    };
  }, [creator, enabled]);

  useEffect(() => {
    if (!creator || !enabled || paused) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function sync(user: number) {
      let entries = await transact(user);
      if (signal.aborted) return;
      show(entries);
      if (!online) return;
      for (const row of entries) {
        if (signal.aborted) return;
        if (row.problem) continue;
        run(true);
        let problem = "";
        try {
          const { visitFlag, ...fields } = row.fields;
          const response = await fetch("/api/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...fields,
              visit: visitFlag === "yes",
              creator: user,
              operation: row.operation,
            }),
            signal,
          });
          if (signal.aborted) return;
          if (response.status === 401 || response.status === 403) {
            pause(true);
            say("Sync paused. Sign in again with the original account.");
            return;
          }
          if (!response.ok && ![400, 409].includes(response.status))
            throw Error();
          const data = await response.json();
          if (!response.ok) problem = data.error || "Check your lead details.";
          else if (!Number.isSafeInteger(data.id)) throw Error();
        } catch {
          if (!signal.aborted)
            say("Connection interrupted. Will retry automatically.");
          return;
        }
        if (signal.aborted) return;
        entries = await transact(user, (store, current) => {
          if (!current.some((r) => r.operation === row.operation)) return;
          if (problem) store.put({ ...row, problem });
          else store.delete([user, row.operation]);
        });
        if (signal.aborted) return;
        show(entries);
        if (!problem) {
          refresh((n) => n + 1);
          say("Lead synced.");
        } else say("");
      }
    }
    run(false);
    sync(creator)
      .catch(() => {
        if (!signal.aborted)
          say("Cannot access pending leads. Check device storage.");
      })
      .finally(() => {
        if (!signal.aborted) run(false);
      });
    return () => controller.abort();
  }, [creator, enabled, online, tick, paused]);

  async function enqueue(fields: Draft, replace?: Pending) {
    if (!creator || !enabled || saving.current)
      throw Error("Cannot save on this device.");
    saving.current = true;
    try {
      const entry: Pending = {
        creator,
        fields,
        operation: crypto.randomUUID(),
      };
      const items = await transact(creator, (store, current) => {
        if (replace) {
          if (
            !current.some((r) => r.problem && r.operation === replace.operation)
          ) {
            store.transaction.abort();
            return;
          }
          store.delete([entry.creator, replace.operation]);
        }
        store.add(entry);
      });
      show(items);
      say("Saved on this device.");
      retry();
    } finally {
      saving.current = false;
    }
  }
  async function dismiss(row: Pending) {
    if (
      !creator ||
      !row.problem ||
      !confirm("Discard this unsynced lead from this device?")
    )
      return;
    try {
      show(
        await transact(creator, (store) =>
          store.delete([row.creator, row.operation]),
        ),
      );
      say("Pending lead discarded.");
    } catch {
      say("Could not discard. Check device storage.");
    }
  }
  async function signOut(logout: () => void) {
    if (!creator || !enabled) return logout();
    if (saving.current) {
      say("Wait for the local save to finish.");
      return;
    }
    try {
      const pending = await transact(creator);
      if (pending.length) {
        show(pending);
        if (
          !confirm(
            "Unsynced leads remain. Cancel to sync first. OK signs out and keeps them on this device for your account.",
          )
        ) {
          retry();
          return;
        }
      }
    } catch {
      if (
        !confirm(
          "Pending leads could not be checked. Sign out without clearing them?",
        )
      )
        return;
    }
    logout();
  }
  return {
    enabled,
    online,
    rows,
    message,
    running,
    revision,
    enqueue,
    dismiss,
    retry,
    signOut,
    paused,
  };
}
export type Outbox = ReturnType<typeof useOutbox>;

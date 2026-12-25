import { Shimmer } from "./Loading";
import { useEffect, useState } from "react";
export type Stage = {
  name: string;
  label: string;
  category: string;
  enabled: number;
};
export function Stages() {
  const [rows, set] = useState<Stage[]>([]),
    [message, say] = useState(""),
    [busy, lock] = useState(false);
  async function load(body?: object, form?: HTMLFormElement) {
    lock(true);
    try {
      const response = await fetch(
        "/api/stages",
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : undefined,
      );
      const data = await response.json();
      if (!response.ok) {
        say(data.error || "Check stage name and permissions.");
        return;
      }
      set(data);
      form?.reset();
      say(body ? "Stages updated." : "");
    } catch {
      say("Could not load stages. Reopen this page.");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  function editor(s?: Stage, index = 0) {
    const key = s?.name;
    return (
      <form
        className="stageEditor"
        key={JSON.stringify(s) ?? "add"}
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget,
            d = new FormData(f);
          load(
            {
              action: s ? "save" : "add",
              key,
              label: d.get("label"),
              category: d.get("category"),
              enabled: d.has("enabled"),
            },
            s ? undefined : f,
          );
        }}
      >
        <label>
          Stage name
          <input required name="label" maxLength={50} defaultValue={s?.label} />
        </label>
        <label>
          Classification
          <select name="category" defaultValue={s?.category}>
            {["open", "won", "lost"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {s && (
          <label>
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={!!s.enabled}
            />{" "}
            Active
          </label>
        )}
        <button disabled={busy}>{s ? "Save" : "Add stage"}</button>
        {s && (
          <>
            <button
              className="light"
              type="button"
              disabled={busy || !index}
              onClick={() => load({ key, action: "up" })}
            >
              ↑ Up
            </button>
            <button
              className="light"
              type="button"
              disabled={busy || index === rows.length - 1}
              onClick={() => load({ key, action: "down" })}
            >
              ↓ Down
            </button>
            <button
              className="light"
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirm("Delete " + s.label + "?"))
                  load({ key, action: "delete" });
              }}
            >
              Delete
            </button>
          </>
        )}
      </form>
    );
  }
  return (
    <section>
      <h2>Lead stages</h2>
      <p>
        New leads start at the first active stage. Keep it open. To retire a
        used stage, clear Active and save.
      </p>
      {editor()}
      <p role="status">{message}</p>
      {busy && !rows.length && <Shimmer label="Loading stages" />}
      {rows.map(editor)}
    </section>
  );
}

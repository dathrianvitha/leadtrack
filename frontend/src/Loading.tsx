import "./loading.css";

export function WorkspaceLoader() {
  return (
    <main
      className="workspaceLoader"
      role="status"
      aria-label="Opening workspace"
    >
      <div className="brand">
        <b aria-hidden="true">↗</b> LeadTrack
      </div>
    </main>
  );
}

export function Shimmer({ label }: { label?: string }) {
  return (
    <span
      className="loadLine"
      data-page-loading={label ? "" : undefined}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={!label}
    />
  );
}

export function LoadingRing() {
  return (
    <div
      className="loadRing"
      data-page-loading=""
      role="status"
      aria-label="Loading targets and performance"
    >
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="16" stroke="#d9ede8" />
        <circle
          cx="20"
          cy="20"
          r="16"
          stroke="currentColor"
          strokeDasharray="67 34"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function SyncCloud({
  running,
  done,
}: {
  running: boolean;
  done: boolean;
}) {
  return (
    <svg
      className="syncCloud"
      data-state={running ? "sending" : done ? "done" : "waiting"}
      viewBox="0 0 56 48"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cloudLight" x1="0" y1="0" x2=".32" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".58" stopColor="#ddf6f3" />
          <stop offset="1" stopColor="#92d8ce" />
        </linearGradient>
      </defs>
      <path
        fill="url(#cloudLight)"
        stroke="#81c9bf"
        d="M15 39a11 11 0 0 1-2-22 15 15 0 0 1 29-1 11.6 11.6 0 0 1 0 23Z"
      />
      <path
        className="syncMark"
        fill="none"
        stroke="#096454"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        d={done ? "M20 25l6 6 11-13" : "M28 32V17m-7 7 7-7 7 7"}
      />
    </svg>
  );
}

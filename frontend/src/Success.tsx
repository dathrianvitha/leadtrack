import { useEffect } from "react";
import "./success.css";

export function Success({
  label,
  policy,
  clear,
}: {
  label: string;
  policy: boolean;
  clear: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(clear, 2200);
    return () => window.clearTimeout(timer);
  }, [clear]);
  return (
    <div role="status" className="saveSuccess" data-policy={policy}>
      <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#117550" />
        <path
          d="m6.7 12 3.5 3.5 7.1-7.2"
          fill="none"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="1"
        />
      </svg>
      {label}
      {policy && (
        <span className="policyStars" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </div>
  );
}

export function CompletedTarget() {
  return (
    <svg
      className="completedTarget"
      viewBox="0 0 28 28"
      width="23"
      height="23"
      role="img"
      aria-label="Target completed"
    >
      <circle
        cx="14"
        cy="14"
        r="11"
        fill="none"
        stroke="#cfe8dc"
        strokeWidth="3"
      />
      <circle
        cx="14"
        cy="14"
        r="11"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        pathLength="1"
        transform="rotate(-90 14 14)"
      />
      <path
        d="m9 14 3.4 3.4 6.6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

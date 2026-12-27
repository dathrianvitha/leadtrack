const paths: Record<string, string> = {
  eye: "M2 12Q12 -4 22 12Q12 28 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  eyeOff:
    "M3 3l18 18M9 5Q16 3 22 12l-3 4M6 7l-4 5q6 10 15 6M9 10a3 3 0 0 0 5 5",
  More: "M4 6h16M4 12h16M4 18h16",
  phone: "M6 3H3v3c0 8 7 15 15 15h3v-5l-5-2-2 2a17 17 0 0 1-6-6l2-2-2-5z",
  Team: "M15 20v-2a6 5 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a4 4 0 0 1 0 7 M18 14q4 1 3 6",
  Dashboard: "M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z",
  Leads: "M5 3h15v18H5z M3 7h3 M3 12h3 M3 17h3 M10 8h6 M10 12h6 M10 16h3",
  Meetings: "M3 5h18v16H3z M7 3v5 M17 3v5 M3 11h18 M8 16l2 2 5-5",
  Products: "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 4.5l9 5",
  Stages: "M3 5h18M3 12h13M3 19h8",
  Sources: "M3 4h18l-7 9v6l-4 2v-8z",
  premium: "M6 4h13M6 9h13M7 4h4a5 5 0 0 1 0 10H7l8 7",
  policies: "M12 2l9 4v5q0 7-9 11-9-4-9-11V6z M8 11l3 3 5-5",
  exit: "M10 4H4v16h6 M9 12h12m-5-5 5 5-5 5",
};
export function Icon({ name }: { name: string }) {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function LeadArtwork() {
  return (
    <svg
      className="leadArtwork"
      aria-hidden="true"
      viewBox="0 0 360 272"
      fill="none"
    >
      <defs>
        <linearGradient id="ltPaper" x2=".65" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#c4efe2" />
        </linearGradient>
        <linearGradient id="ltMint" x2=".3" y2="1">
          <stop stopColor="#a5efcc" />
          <stop offset="1" stopColor="#21a58b" />
        </linearGradient>
        <linearGradient id="ltGold" x2=".7" y2="1">
          <stop stopColor="#fff5be" />
          <stop offset="1" stopColor="#ffbc60" />
        </linearGradient>
      </defs>
      <ellipse
        cx="181"
        cy="135"
        rx="166"
        ry="86"
        transform="rotate(-21 181 135)"
        stroke="#aff2dc"
        strokeOpacity=".42"
        strokeDasharray="4 8"
        strokeWidth="2"
      />
      <g transform="rotate(-7 182 133)">
        <rect
          x="80"
          y="49"
          width="218"
          height="181"
          rx="23"
          fill="#033d38"
          opacity=".35"
        />
        <rect x="80" y="39" width="218" height="181" rx="23" fill="#6bbfae" />
        <rect
          x="80"
          y="33"
          width="218"
          height="181"
          rx="23"
          fill="url(#ltPaper)"
        />
        <path
          d="M108 60h37"
          stroke="#26977f"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M252 60h16"
          stroke="#99cfc2"
          strokeWidth="7"
          strokeDasharray="1 12"
          strokeLinecap="round"
        />
        <path
          d="M106 91H270M106 124H270M106 157H270"
          stroke="#bddfd8"
          strokeWidth="2"
          strokeDasharray="5 5"
        />
        {[33, 54, 75, 97].map((height, i) => (
          <rect
            key={height}
            x={113 + i * 42}
            y={189 - height}
            width="26"
            height={height}
            rx="6"
            fill="url(#ltMint)"
          />
        ))}
        <path
          d="M112 135l45-35 30 5 59-40m-26 1 26-1-5 25"
          stroke="#08695c"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g transform="rotate(7 100 187)">
        <rect
          x="29"
          y="154"
          width="147"
          height="79"
          rx="18"
          fill="#053f3a"
          opacity=".45"
        />
        <rect
          x="29"
          y="147"
          width="147"
          height="79"
          rx="18"
          fill="url(#ltPaper)"
        />
        <circle cx="68" cy="186" r="26" fill="#c0ebdb" />
        <circle cx="68" cy="178" r="9" fill="#117966" />
        <path d="M51 199c3-15 31-15 34 0a22 22 0 0 1-34 0" fill="#117966" />
        <path
          d="M108 179h46"
          stroke="#247b6c"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M108 195h29"
          stroke="#8ac5b7"
          strokeWidth="7"
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(9 279 194)">
        <path
          d="M279 139l53 19v31q0 44-53 66-53-22-53-66v-31z"
          fill="#06483e"
          opacity=".4"
        />
        <path
          d="M279 132l53 19v31q0 44-53 66-53-22-53-66v-31z"
          fill="url(#ltGold)"
          stroke="#fff0b4"
          strokeWidth="3"
        />
        <path
          d="M279 145l41 15v22q0 34-41 53-41-19-41-53v-22z"
          fill="#11695d"
        />
        <path
          d="M258 187l15 15 28-32"
          stroke="#fff6cc"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M42 58l4 14 14 4-14 4-4 14-4-14-14-4 14-4zM322 67l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"
        fill="#c6f6dc"
      />
    </svg>
  );
}

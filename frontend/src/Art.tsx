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
export function Landscape() {
  return (
    <svg
      className="landscape"
      aria-hidden="true"
      viewBox="0 0 600 300"
      preserveAspectRatio="xMaxYMax meet"
    >
      <circle cx="448" cy="127" r="116" fill="#cdf6bc" opacity=".07" />
      <circle cx="448" cy="127" r="85" fill="#cdf6bc" opacity=".1" />
      <circle cx="448" cy="127" r="56" fill="#ffe4a4" />
      <path
        fill="#65bf9e"
        d="M0 290 Q90 178 175 204 T338 166 Q410 121 463 146 T600 97V300H0Z"
      />
      <path fill="#309882" d="M0 286Q148 140 300 207T600 130V300H0Z" />
      <path
        fill="#116c61"
        d="M0 300Q127 250 244 260T455 200Q530 130 600 172V300Z"
      />
      <path fill="#0b4b49" d="M0 300Q180 225 310 272T600 206V300Z" />
      <path
        d="M140 300C235 225 420 268 373 224S301 196 435 161"
        fill="none"
        stroke="#e0f7be"
        strokeWidth="3"
        strokeDasharray="6 9"
        strokeLinecap="round"
      />
      <circle
        cx="435"
        cy="161"
        r="11"
        fill="#174c47"
        stroke="#edffc7"
        strokeWidth="5"
      />
      <path
        d="M278 95q10-3 17 6 3-12 14-14M319 67q7-2 12 4 3-8 11-10"
        stroke="#e5ffde"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

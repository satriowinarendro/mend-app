// Browser equivalents for the small set of native symbols used by Mend.
import React from "react";

const shapes = {
  tune: <path d="M3 7h5m4 0h9M3 17h9m4 0h5M8 4v6m8 4v6" />,
  calendar_today: (
    <>
      <path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5" />
    </>
  ),
  home: <path d="M3 10 12 3l9 7v11h-6v-7H9v7H3z" />,
  description: (
    <>
      <path d="M6 3h8l5 5v13H6z" />
      <path d="M14 3v6h5M9 13h7M9 17h7" />
    </>
  ),
  schedule: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 3" />
    </>
  ),
  spa: (
    <>
      <path d="M11 20C3 19 2 13 3 5c7 1 10 7 8 15z" />
      <path d="M13 20c8-2 9-10 9-17-8 2-11 9-9 17z" />
    </>
  ),
  verified_user: (
    <>
      <path d="m12 2 9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevron_right: <path d="m9 5 7 7-7 7" />,
  arrow_back: <path d="m12 5-7 7 7 7M5 12h15" />,
  push_pin: (
    <>
      <path d="m14 3 7 7-3 1-4 4-1 4-8-8 4-1 4-4z" />
      <path d="m10 14-7 7" />
    </>
  ),
  add: <path d="M12 4v16M4 12h16" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 3" />
    </>
  ),
};
export function SymbolView({
  name,
  size = 24,
  tintColor = "currentColor",
  style,
}) {
  const key = typeof name === "string" ? name : name?.web;
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={tintColor}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      {shapes[key] || null}
    </svg>
  );
}

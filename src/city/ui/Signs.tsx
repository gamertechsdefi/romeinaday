/** The signs on the touch buttons: line drawings on a 24 by 24 grid. */
const PATHS = {
  jump: "M12 20V6M6 11l6-6 6 6",
  run: "M5 6l6 6-6 6M12 6l6 6-6 6",
  up: "M12 20V5M5 12l7-7 7 7",
  down: "M12 4v15M5 12l7 7 7-7",
  seat: "M6 4v9h11v7M6 13v7M6 9h8",
  wheel:
    "M12 4a8 8 0 1 0 .01 0ZM12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7",
  sword: "M19 4 9 14M6 11l7 7M8.5 15.5 5 19M19 4v4",
  shield: "M12 3l7 2.5v6c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5v-6Z",
  fist: "M6 11V8.5a1.7 1.7 0 0 1 3.4 0V8a1.7 1.7 0 0 1 3.4 0v.3a1.7 1.7 0 0 1 3.4 0V9a1.5 1.5 0 0 1 2.8.8V14c0 3.5-2.5 6-6 6s-7-2-7-6v-1.5A1.5 1.5 0 0 1 7.5 11H12",
  boot: "M8 4h6v8l5 3.5V19H8ZM8 15.5h6",
  door: "M7 20V5.5A1.5 1.5 0 0 1 8.5 4h7A1.5 1.5 0 0 1 17 5.5V20M4 20h16M14 12.5v.01",
  out: "M5 19 19 5M9 5h10v10",
  hand: "M8 12V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v8c0 3.5-2 6-5.5 6-3 0-4.5-1.5-5.7-3.7L4 13c.8-1.3 2.3-1.3 3.2-.2Z",
  drop: "M12 4c3 4 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0C6.5 10.8 9 8 12 4Z",
  boat: "M3 14h18l-3 5H6ZM12 14V4l6 7h-6",
  balloon:
    "M12 3a6 6 0 0 1 6 6c0 3-3 5-4 7h-4c-1-2-4-4-4-7a6 6 0 0 1 6-6ZM10 18.5h4V21h-4Z",
  eye: "M2.5 12S6 6 12 6s9.5 6 9.5 6S18 18 12 18s-9.5-6-9.5-6ZM12 9.5a2.5 2.5 0 1 0 .01 0Z",
  horse:
    "M7 20c0-5 1-7 3-9l-4 1.5L4.5 10 10 5l1-2 2 2c4 1.5 6 5 6 9v6M11 8.5v.01",
  scroll:
    "M7 4h11v13a3 3 0 0 1-3 3H6a2 2 0 0 0 2-2V6a2 2 0 0 0-4 0v2h4M11 9h4M11 13h4",
  loaf: "M4 14c0-4.5 3.5-7 8-7s8 2.5 8 7c0 2-1 3-3 3H7c-2 0-3-1-3-3ZM9 10l1.5 3M13 9.5l1.5 3",
  sack: "M9 4h6l-1.5 3.5C17 9.5 19 13 19 16c0 3-2 4-7 4s-7-1-7-4c0-3 2-6.5 5.5-8.5Z",
  box: "M4 10h16v9H4ZM4 10l2-5h12l2 5M12 13v2",
  moon: "M15 4a8 8 0 1 0 5 11.5A7 7 0 0 1 15 4Z",
  talk: "M4 5h16v11h-9l-4 4v-4H4Z",
  home: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6",
  broom: "M12 3v9M8 12h8l1.5 8h-11ZM10 16v4M14 16v4",
  hook: "M14 3v11a4 4 0 0 1-8 0v-2l3 2.5M14 3.010h.01",
  dice: "M5 5h14v14H5ZM9 9v.01M15 15v.01M12 12v.01",
  coin: "M12 4a8 8 0 1 0 .01 0ZM14.5 9.5c-3-2-5.5.5-5 2.5s2.5 4.5 5 2.5",
  fire: "M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1 2 1.5 2C11 9 11 6 12 3Z",
  whip: "M4 20l7-7c4-4-3-6 1-9 3-2 8 1 8 5",
  swap: "M4 8h14l-4-4M20 16H6l4 4",
  bag: "M5 9h14l1 11H4ZM9 9V7a3 3 0 0 1 6 0v2",
  map: "M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2ZM9 4v14M15 6v14",
  menu: "M5 7h14M5 12h14M5 17h14",
  clock: "M12 4a8 8 0 1 0 .01 0ZM12 8v4l3 2",
} as const;
export type SignId = keyof typeof PATHS;

export default function Sign({
  id,
  className = "size-6",
}: {
  id: SignId;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[id]} />
    </svg>
  );
}

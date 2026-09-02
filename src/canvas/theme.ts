export const T = {
  bg: "#EDF1F0",
  grid: "#DDE5E4",
  card: "#FFFFFF",
  note: "#FBFCFC",
  event: "#F0F6F6",
  pill: "#E9F0EF",
  border: "#CBD8D6",
  ink: "#101A1C",
  muted: "#5A6C6E",
  faint: "#8A9C9E",
  accent: "#0B6E75",
  region: "#E4EBEA",
  edge: "#A9BDBA",
  warning: "#B4762A",
  overdue: "#A33F27",
  today: "#B07A18",
  shadow: "rgba(16,26,28,0.10)",
};

export const projectColor = (hue: number, l = 42, s = 46) => `hsl(${hue} ${s}% ${l}%)`;

/** SPEC 4.5 — a task with unmet prerequisites is dimmed to about 60%, never prevented. */
export const WAITING_ALPHA = 0.6;
/** SPEC 6, 7.1 — everything outside the focus or the emphasis rules. */
export const BACKDROP_ALPHA = 0.24;

/*
  The Celery mark: one stalk, cut on the slant, with three leaves.

  Drawn by hand on a 32-unit grid in two colours. It is the only logo: the
  header, the favicon, the PWA icons, the share image and the pay stub's
  stamp are all built from the paths below, so they cannot drift apart.
*/

export const MARK_SIZE = 32;

/** Brand greens for places CSS variables cannot reach (icons, canvas, OG). */
export const MARK_COLORS = {
  /** --primary, the green of every kept dollar. */
  stalk: "#0e6d2c",
  leaf: "#8cc14a",
  /** Stalk on a dark ground, where the brand green would sink into it. */
  stalkOnDark: "#2e9848",
  /** --background in the light theme. */
  cream: "#fbf9f5",
  /** --background in the dark theme. */
  forest: "#071009",
  ink: "#1d1b13",
  soft: "#6c6960",
} as const;

/** One three-lobed leaf, pointing up from its stem at the origin. */
const LEAF =
  "M0 0C-1.6-1.2-3.6-1.6-4.4-3.6c1-.4 1.8-.4 2.6-.1C-2.6-5.2-2.2-7-.2-9c1.8 1.6 2.4 3.6 1.8 5.2.8-.4 1.7-.5 2.7-.2C3.700-2 1.8-1 0 0z";

export interface MarkLeaf {
  x: number;
  y: number;
  /** Degrees clockwise. */
  rotate: number;
  scale: number;
}

/* Deliberately uneven: three sizes at three angles. */
export const MARK_LEAVES: readonly MarkLeaf[] = [
  { x: 18.6, y: 11.5, rotate: 24, scale: 1.36 },
  { x: 16.8, y: 11.4, rotate: -46, scale: 1.26 },
  { x: 20.8, y: 15.4, rotate: 72, scale: 0.78 },
];

export const MARK_LEAF_PATH = LEAF;
export const MARK_STALK_PATH =
  "M15.9 10.3c1.2.5 2.5.6 3.900.2 2.200 6.200 1.800 13.800-2.300 20l-7.900-3.400c5.400-4.700 7.100-11 6.300-16.800z";
export const MARK_RIB_PATH = "M17.9 13.4c.6 4.600-.6 9.300-3.700 13.200";
export const MARK_RIB_WIDTH = 1.05;
/** Nudge that centres the drawing in its 32-unit square. */
export const MARK_OFFSET = { x: -1.7, y: 0.4 } as const;

interface MarkSvgOptions {
  stalk?: string;
  leaf?: string;
  /** Stalk colour under prefers-color-scheme: dark (favicon only). */
  stalkDark?: string;
  /** Full-bleed background, for app icons. */
  background?: string;
  /** Fraction of the square the mark fills; the rest is padding. */
  fill?: number;
  size?: number;
}

/** The mark as a standalone SVG document. */
export function markSvg({
  stalk = MARK_COLORS.stalk,
  leaf = MARK_COLORS.leaf,
  stalkDark,
  background,
  fill = 1,
  size,
}: MarkSvgOptions = {}): string {
  const inset = (MARK_SIZE * (1 - fill)) / 2;
  const leaves = MARK_LEAVES.map(
    (l) =>
      `<path class="l" transform="translate(${l.x} ${l.y}) rotate(${l.rotate}) scale(${l.scale})" d="${LEAF}"/>`,
  ).join("");
  const style = `.l{fill:${leaf}}.s{fill:${stalk}}.r{fill:none;stroke:${leaf};stroke-width:${MARK_RIB_WIDTH};stroke-linecap:round}${
    stalkDark ? `@media (prefers-color-scheme:dark){.s{fill:${stalkDark}}}` : ""
  }`;
  const dims = size ? ` width="${size}" height="${size}"` : "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK_SIZE} ${MARK_SIZE}"${dims}>`,
    `<style>${style}</style>`,
    background
      ? `<rect width="${MARK_SIZE}" height="${MARK_SIZE}" fill="${background}"/>`
      : "",
    `<g transform="translate(${inset} ${inset}) scale(${fill}) translate(${MARK_OFFSET.x} ${MARK_OFFSET.y})">`,
    leaves,
    `<path class="s" d="${MARK_STALK_PATH}"/>`,
    `<path class="r" d="${MARK_RIB_PATH}"/>`,
    `</g></svg>`,
  ].join("");
}

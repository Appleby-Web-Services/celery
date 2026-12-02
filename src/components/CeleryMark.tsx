import {
  MARK_LEAF_PATH,
  MARK_LEAVES,
  MARK_OFFSET,
  MARK_RIB_PATH,
  MARK_RIB_WIDTH,
  MARK_SIZE,
  MARK_STALK_PATH,
} from "@/lib/mark";

interface CeleryMarkProps {
  className?: string;
  /** Accessible name. Leave it out where the wordmark sits beside the mark. */
  title?: string;
}

/** The mark, coloured from the theme (--mark-stalk, --mark-leaf). */
export function CeleryMark({ className, title }: CeleryMarkProps) {
  return (
    <svg
      viewBox={`0 0 ${MARK_SIZE} ${MARK_SIZE}`}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <g transform={`translate(${MARK_OFFSET.x} ${MARK_OFFSET.y})`}>
        {MARK_LEAVES.map((l, i) => (
          <path
            key={i}
            fill="var(--mark-leaf)"
            transform={`translate(${l.x} ${l.y}) rotate(${l.rotate}) scale(${l.scale})`}
            d={MARK_LEAF_PATH}
          />
        ))}
        <path fill="var(--mark-stalk)" d={MARK_STALK_PATH} />
        <path
          fill="none"
          stroke="var(--mark-leaf)"
          strokeWidth={MARK_RIB_WIDTH}
          strokeLinecap="round"
          d={MARK_RIB_PATH}
        />
      </g>
    </svg>
  );
}

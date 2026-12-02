import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name, or the id of the element that names the group. */
  label?: string;
  labelledBy?: string;
  size?: "default" | "sm";
  className?: string;
}

/*
  One choice out of a few, shown as a single track with a thumb that slides to
  the chosen option.

  It is a radio group, not a row of toggle buttons: Tab lands on the chosen
  option, the arrow keys move the choice, and a screen reader announces
  "2 of 3". The thumb is measured from the chosen button so options can be
  any width.
*/
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  size = "default",
  className,
}: SegmentedProps<T>) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(
    null,
  );

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current.get(value);
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    /* Fonts swapping in, or the track wrapping at a narrow width, move the
       buttons without changing the value. */
    const el = refs.current.get(value)?.parentElement;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [value, options]);

  const move = (from: number, step: number) => {
    const next = options[(from + step + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    refs.current.get(next.value)?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={cn(
        "relative inline-flex max-w-full rounded-md border border-input bg-muted p-0.5",
        className,
      )}
    >
      {thumb && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 bottom-0.5 left-0 rounded-[calc(var(--radius)-2px)] bg-primary transition-[transform,width] duration-200 ease-out motion-reduce:transition-none"
          style={{
            width: thumb.width,
            transform: `translateX(${thumb.left}px)`,
          }}
        />
      )}
      {options.map((option, index) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              if (el) refs.current.set(option.value, el);
              else refs.current.delete(option.value);
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(index, 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(index, -1);
              }
            }}
            className={cn(
              "relative z-10 rounded-[calc(var(--radius)-2px)] font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
              checked
                ? "text-primary-foreground"
                : "text-secondary-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

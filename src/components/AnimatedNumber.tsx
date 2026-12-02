import { useSpring, useReducedMotion, MotionValue } from "framer-motion";
import { useEffect, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  formatter: (n: number) => string;
  /**
   * How the exact figure is written for assistive technology and in
   * `data-value`, when that should say more than the visible digits do (the
   * currency code, say). Defaults to `formatter`.
   */
  exact?: (n: number) => string;
  className?: string;
}

function AnimatedValue({
  motionValue,
  formatter,
}: {
  motionValue: MotionValue<number>;
  formatter: (n: number) => string;
}) {
  const [current, setCurrent] = useState(motionValue.get());

  useEffect(() => motionValue.on("change", setCurrent), [motionValue]);

  /* Formatted during render, not when the value last moved, so a new
     formatter (a currency switch) applies at once. */
  return <>{formatter(current)}</>;
}

/*
  A number that springs to its new value.

  The moving digits are decoration. While the spring runs they are simply
  wrong: lowering a salary from $150,000 to $100,000 shows $100,016 on the
  way down, and anything that read the page in that half second — a screen
  reader, a test, a screenshot — reported a gross that disagreed with the
  Compare view. So the real figure is always in the DOM for assistive
  technology and the animated one is hidden from it, the spring stops once it
  is within half a unit of a whole-number display instead of creeping through
  the last few dollars, and reduced-motion users get no animation at all.
*/
export function AnimatedNumber({
  value,
  formatter,
  exact = formatter,
  className,
}: AnimatedNumberProps) {
  const reduceMotion = useReducedMotion();
  const spring = useSpring(value, {
    stiffness: 300,
    damping: 30,
    mass: 0.8,
    restDelta: 0.5,
    restSpeed: 2,
  });

  useEffect(() => {
    if (reduceMotion) spring.jump(value);
    else spring.set(value);
  }, [value, spring, reduceMotion]);

  return (
    <span className={className} data-value={exact(value)}>
      <span aria-hidden="true">
        <AnimatedValue motionValue={spring} formatter={formatter} />
      </span>
      <span className="sr-only">{exact(value)}</span>
    </span>
  );
}

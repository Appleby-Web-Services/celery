import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { AnimatedNumber } from "./AnimatedNumber";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** The figure assistive technology reads: everything not aria-hidden. */
function accessibleText(container: HTMLElement): string {
  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove());
  return clone.textContent ?? "";
}

describe("AnimatedNumber", () => {
  it("displays formatted initial value", () => {
    const { container } = render(
      <AnimatedNumber value={1000} formatter={usd} />,
    );
    expect(accessibleText(container)).toBe("$1,000");
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent(
      "$1,000",
    );
  });

  it("exposes the exact new value at once, not a mid-animation one", () => {
    /* Regression: a salary lowered from $150,000 to $100,000 read as
       $100,016 while the spring was still settling. */
    const { container, rerender } = render(
      <AnimatedNumber value={150000} formatter={usd} />,
    );
    rerender(<AnimatedNumber value={100000} formatter={usd} />);
    expect(accessibleText(container)).toBe("$100,000");
    expect(container.firstElementChild).toHaveAttribute(
      "data-value",
      "$100,000",
    );
  });

  it("applies a new formatter without waiting for the value to change", () => {
    const { container, rerender } = render(
      <AnimatedNumber value={1000} formatter={usd} />,
    );
    rerender(<AnimatedNumber value={1000} formatter={(n) => `${n} CAD`} />);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent(
      "1000 CAD",
    );
  });
});

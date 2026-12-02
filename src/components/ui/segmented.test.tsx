import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Segmented } from "./segmented";

const OPTIONS = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
] as const;

describe("Segmented", () => {
  it("is a radio group with one option checked and one tab stop", () => {
    render(
      <Segmented label="Pick" options={OPTIONS} value="b" onChange={vi.fn()} />,
    );
    expect(
      screen.getByRole("radiogroup", { name: "Pick" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Beta" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Alpha" })).not.toBeChecked();
    expect(
      screen.getAllByRole("radio").map((r) => r.getAttribute("tabindex")),
    ).toEqual(["-1", "0", "-1"]);
  });

  it("moves the choice with the arrow keys, wrapping at the ends", async () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Pick"
        options={OPTIONS}
        value="c"
        onChange={onChange}
      />,
    );
    screen.getByRole("radio", { name: "Gamma" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("a");
    await userEvent.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith("c");
  });

  it("reports a click", async () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Pick"
        options={OPTIONS}
        value="a"
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole("radio", { name: "Gamma" }));
    expect(onChange).toHaveBeenCalledWith("c");
  });
});

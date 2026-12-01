import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useScenarios } from "./useScenarios";

const california = () => ({
  country: "US" as const,
  region: "CA",
  currency: "USD" as const,
  holidaysPerYear: 12,
});

describe("useScenarios", () => {
  it("starts a new visitor on Current Job, in the detected location", () => {
    const { result } = renderHook(() => useScenarios(california));

    expect(result.current.scenarios.map((s) => s.name)).toEqual([
      "Current Job",
      "New Job",
    ]);
    expect(result.current.getActiveScenario()?.name).toBe("Current Job");
    for (const s of result.current.scenarios) {
      expect(s.state).toMatchObject(california());
    }
  });

  it("gives a new scenario the current location and currency", () => {
    const { result } = renderHook(() => useScenarios());
    act(() =>
      result.current.updateAllScenarios({
        country: "US",
        region: "TX",
        currency: "USD",
        holidaysPerYear: 11,
      }),
    );
    act(() => {
      result.current.createScenario();
    });

    const added = result.current.scenarios[2];
    expect(added?.state).toMatchObject({
      country: "US",
      region: "TX",
      currency: "USD",
      holidaysPerYear: 11,
    });
    // ...but not the job-specific inputs
    expect(result.current.getActiveScenario()?.id).toBe(added?.id);
  });

  it("lets a suggested name through until the user names the scenario", () => {
    const { result } = renderHook(() => useScenarios());
    const id = result.current.scenarios[0]!.id;

    act(() => result.current.suggestScenarioName(id, "$50/hr in Ontario"));
    expect(result.current.scenarios[0]?.name).toBe("$50/hr in Ontario");

    act(() => result.current.renameScenario(id, "Acme offer"));
    act(() => result.current.suggestScenarioName(id, "$60/hr in Ontario"));
    expect(result.current.scenarios[0]?.name).toBe("Acme offer");
  });
});

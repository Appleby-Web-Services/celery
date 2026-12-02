import { useMemo } from "react";
import type { CalculatorState } from "@/types";
import {
  calculateCompensation,
  type CalculationResult,
} from "@/lib/compensation";

export type { CalculationResult };

export function useCalculation(state: CalculatorState): CalculationResult {
  return useMemo(() => calculateCompensation(state), [state]);
}

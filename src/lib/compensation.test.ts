import { describe, it, expect } from "vitest";
import {
  calculateCompensation,
  calculateTakeHome,
  type ConvertCurrency,
} from "./compensation";
import { getTaxBreakdown } from "./tax";
import { DEFAULT_STATE, type CalculatorState, type Currency } from "@/types";

// Fixed rates relative to USD so the expectations are exact
const RATES: Partial<Record<Currency, number>> = { USD: 1, CAD: 1.4 };
const convert: ConvertCurrency = (amount, from, to) =>
  (amount / (RATES[from] ?? 1)) * (RATES[to] ?? 1);

const takeHome = (state: CalculatorState) =>
  calculateTakeHome(state, calculateCompensation(state), convert);

describe("calculateTakeHome", () => {
  const usdPayInOntario: CalculatorState = {
    ...DEFAULT_STATE,
    country: "CA",
    region: "ON",
    currency: "USD",
    employmentType: "employee-salary",
    calculationMode: "salaryToHourly",
    isSelfEmployed: false,
    targetSalary: 100000,
  };

  it("taxes USD pay as its CAD value for a Canadian tax location", () => {
    const result = takeHome(usdPayInOntario);
    const expectedTax = getTaxBreakdown("CA", "ON", 140000, false);

    expect(result.homeCurrency).toBe("CAD");
    expect(result.currenciesDiffer).toBe(true);
    expect(result.grossInHomeCurrency).toBeCloseTo(140000, 6);
    expect(result.taxBreakdown.total).toBeCloseTo(expectedTax.total, 6);
    expect(result.netBaseInHomeCurrency).toBeCloseTo(
      140000 - expectedTax.total,
      6,
    );
    expect(result.netBaseInJobCurrency).toBeCloseTo(
      (140000 - expectedTax.total) / 1.4,
      6,
    );
  });

  it("does not tax the raw USD figure as if it were CAD", () => {
    /* What the Compare view used to show: Canadian brackets applied to
       100,000 instead of to the 140,000 CAD it is worth. */
    const naive = calculateCompensation(usdPayInOntario);
    const result = takeHome(usdPayInOntario);

    expect(naive.taxBreakdown.total).toBeCloseTo(
      getTaxBreakdown("CA", "ON", 100000, false).total,
      6,
    );
    expect(result.taxBreakdown.total).toBeGreaterThan(naive.taxBreakdown.total);
    expect(result.taxBreakdown.effectiveRate).toBeGreaterThan(
      naive.taxBreakdown.effectiveRate,
    );
  });

  it("converts extras before taxing them", () => {
    const state: CalculatorState = {
      ...usdPayInOntario,
      annualBonus: 10000, // taxable by default
      equityAnnualValue: 5000, // non-cash
    };
    const result = takeHome(state);
    const taxWithBonus = getTaxBreakdown("CA", "ON", 154000, false).total;

    expect(result.netCash).toBeCloseTo(154000 - taxWithBonus, 6);
    expect(result.totalComp).toBeCloseTo(154000 - taxWithBonus + 7000, 6);
    expect(result.extrasTaxInHomeCurrency).toBeCloseTo(
      taxWithBonus - getTaxBreakdown("CA", "ON", 140000, false).total,
      6,
    );
  });

  it("matches the plain calculation when pay and home currency agree", () => {
    const state: CalculatorState = {
      ...usdPayInOntario,
      country: "US",
      region: "CA",
      annualBonus: 10000,
    };
    const calculation = calculateCompensation(state);
    const result = calculateTakeHome(state, calculation, convert);

    expect(result.currenciesDiffer).toBe(false);
    expect(result.grossInHomeCurrency).toBe(100000);
    expect(result.taxBreakdown).toBe(calculation.taxBreakdown);
    expect(result.netBaseInHomeCurrency).toBe(calculation.netBaseAnnual);
    expect(result.netCash).toBe(calculation.netCashAnnual);
    expect(result.totalComp).toBe(calculation.totalCompAnnual);
  });

  it("keeps a salary's gross exactly as entered", () => {
    const state: CalculatorState = {
      ...usdPayInOntario,
      country: "US",
      region: "CA",
    };
    expect(calculateCompensation(state).grossBaseAnnual).toBe(100000);
    expect(takeHome(state).grossInHomeCurrency).toBe(100000);
  });
});

describe("country Other", () => {
  const eurElsewhere: CalculatorState = {
    ...DEFAULT_STATE,
    country: "OTHER",
    region: "",
    currency: "EUR",
    hourlyRate: 60,
  };

  it("keeps a EUR scenario in EUR instead of converting it to CAD", () => {
    /* A converter that would visibly change the amount if it were called. */
    const loud: ConvertCurrency = (amount) => amount * 1000;
    const calculation = calculateCompensation(eurElsewhere);
    const result = calculateTakeHome(eurElsewhere, calculation, loud);

    expect(result.homeCurrency).toBe("EUR");
    expect(result.currenciesDiffer).toBe(false);
    expect(result.grossInHomeCurrency).toBe(calculation.grossBaseAnnual);
    // No tax is modelled outside the US and Canada
    expect(result.taxBreakdown.total).toBe(0);
    expect(result.netBaseInHomeCurrency).toBe(calculation.grossBaseAnnual);
  });
});

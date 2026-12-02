import { describe, it, expect } from "vitest";
import {
  buildStub,
  EMPLOYMENT_LABELS,
  rateLabel,
  scenarioAutoName,
} from "./stub";
import {
  calculateCompensation,
  calculateTakeHome,
  type ConvertCurrency,
} from "./compensation";
import { DEFAULT_STATE, type CalculatorState } from "@/types";

const identity: ConvertCurrency = (amount) => amount;

const stubFor = (state: CalculatorState, convert = identity) => {
  const calculation = calculateCompensation(state);
  const takeHome = calculateTakeHome(state, calculation, convert);
  return { stub: buildStub(state, calculation, takeHome, convert), takeHome };
};

const californiaContractor: CalculatorState = {
  ...DEFAULT_STATE,
  country: "US",
  region: "CA",
  currency: "USD",
  holidaysPerYear: 12,
  hourlyRate: 85,
};

const dollars = (text: string) => Number(text.replace(/[^\d]/g, ""));

describe("buildStub", () => {
  it("prints the figure the share image quotes: $85/hr in California", () => {
    const { stub } = stubFor(californiaContractor);

    expect(stub.kind).toBe("Contractor, hourly");
    expect(stub.rate).toBe("$85/hr");
    expect(stub.place).toBe("California, United States");
    expect(Math.round(stub.gross)).toBe(168640);
    /* By hand, from the 2026 tables: self-employment tax is
       168,640 x 92.35% x 15.3% = 23,828.07, half of it deducted.
       Federal: 140,625.96 taxable, 17,966 + 34,925.96 x 24% = 26,348.23.
       California: 150,825.96 taxable,
       3,310.88 + 75,628.96 x 9.3% - 158 = 10,186.37.
       168,640 - 60,362.67 = 108,277.33. */
    expect(stub.year).toBe(2026);
    expect(Math.round(stub.net)).toBe(108277);
    expect(stub.totalTax?.label).toBe("Total tax, 35.8% of pay");
  });

  it("adds no arithmetic of its own: the lines are the calculation's", () => {
    const { stub, takeHome } = stubFor(californiaContractor);
    const tax = takeHome.taxBreakdown;

    expect(stub.deductions.map((d) => d.label)).toEqual([
      "Federal income tax",
      "California income tax",
      "Self-employment tax",
    ]);
    expect(stub.deductions.map((d) => dollars(d.amount))).toEqual(
      [tax.federal, tax.provincialState, tax.selfEmployment].map(Math.round),
    );
    expect(stub.net).toBe(takeHome.netBaseInHomeCurrency);
    expect(stub.gross - tax.total).toBeCloseTo(stub.net, 6);
    // Every deduction is written as a subtraction
    for (const d of stub.deductions)
      expect(d.amount.startsWith("−")).toBe(true);
  });

  it("names payroll lines for the country and the kind of work", () => {
    const ontarioEmployee: CalculatorState = {
      ...DEFAULT_STATE,
      employmentType: "employee-salary",
      calculationMode: "salaryToHourly",
      isSelfEmployed: false,
      targetSalary: 90000,
    };
    expect(stubFor(ontarioEmployee).stub.deductions.at(-1)?.label).toBe(
      "CPP and EI",
    );
    expect(stubFor(ontarioEmployee).stub.rate).toBe("$90,000/yr");
    expect(stubFor(DEFAULT_STATE).stub.deductions.at(-1)?.label).toBe(
      "CPP, both halves",
    );
  });

  it("names Quebec's own plans", () => {
    const quebec = { ...DEFAULT_STATE, region: "QC" };
    expect(stubFor(quebec).stub.deductions.at(-1)?.label).toBe(
      "QPP, both halves, and QPIP",
    );
    expect(
      stubFor({
        ...quebec,
        employmentType: "employee-salary",
        isSelfEmployed: false,
      }).stub.deductions.at(-1)?.label,
    ).toBe("QPP, QPIP and EI");
  });

  it("prints the latest tax year the place has, or the one asked for", () => {
    expect(stubFor(DEFAULT_STATE).stub.year).toBe(2027);
    expect(stubFor({ ...DEFAULT_STATE, taxYear: 2026 }).stub.year).toBe(2026);
    // Quebec had published nothing for 2027
    expect(stubFor({ ...DEFAULT_STATE, region: "QC" }).stub.year).toBe(2026);
    expect(
      stubFor({ ...DEFAULT_STATE, region: "QC", taxYear: 2027 }).stub.year,
    ).toBe(2026);
  });

  it("says so where a place's figures are approximate", () => {
    expect(stubFor(californiaContractor).stub.approximate).toBeNull();
    expect(
      stubFor({ ...californiaContractor, region: "RI" }).stub.approximate,
    ).toMatch(/Rhode Island/);
    // Quebec is approximate for contractors only
    const quebec = { ...DEFAULT_STATE, region: "QC" };
    expect(stubFor(quebec).stub.approximate).toMatch(/Quebec/);
    expect(
      stubFor({
        ...quebec,
        employmentType: "employee-salary",
        isSelfEmployed: false,
      }).stub.approximate,
    ).toBeNull();
  });

  it("says a state with no wage tax has none, not $0 of it", () => {
    const { stub } = stubFor({ ...californiaContractor, region: "TX" });
    expect(stub.deductions[1]).toEqual({
      label: "Texas income tax",
      amount: "none",
    });
  });

  it("has no deductions outside the US and Canada", () => {
    const { stub } = stubFor({
      ...DEFAULT_STATE,
      country: "OTHER",
      region: "",
      currency: "EUR",
      hourlyRate: 60,
    });
    expect(stub.taxed).toBe(false);
    expect(stub.deductions).toEqual([]);
    expect(stub.totalTax).toBeNull();
    expect(stub.homeCurrency).toBe("EUR");
    expect(stub.net).toBe(stub.gross);
    expect(stub.rate).toBe("€60/hr");
  });

  it("splits take-home into the four pay periods", () => {
    const { stub } = stubFor(californiaContractor);
    expect(stub.periods.map((p) => p.label)).toEqual([
      "Monthly",
      "Bi-weekly",
      "Weekly",
      "Daily",
    ]);
    expect(stub.periods.map((p) => p.amount)).toEqual([
      // 108,277.33 over 12, 26 and 52 periods, and over 248 worked days
      "$9,023",
      "$4,165",
      "$2,082",
      "$437",
    ]);
  });

  it("lists extras only when there are some", () => {
    expect(stubFor(californiaContractor).stub.totals).toEqual([]);
    const { stub, takeHome } = stubFor({
      ...californiaContractor,
      annualBonus: 10000,
      equityAnnualValue: 20000,
    });
    expect(stub.extras.map((e) => e.label)).toEqual([
      "Bonus",
      "Equity, per year",
      "Tax on extras",
    ]);
    expect(stub.totals.map((t) => dollars(t.amount))).toEqual(
      [takeHome.netCash, takeHome.totalComp].map(Math.round),
    );
  });
});

describe("EMPLOYMENT_LABELS", () => {
  it("has a human label for every employment type", () => {
    expect(EMPLOYMENT_LABELS).toEqual({
      "contractor-hourly": "Contractor, hourly",
      "contractor-retainer": "Contractor, retainer",
      "employee-hourly": "Employee, hourly",
      "employee-salary": "Employee, salaried",
    });
  });
});

describe("scenarioAutoName", () => {
  const base = {
    ...DEFAULT_STATE,
    country: "CA" as const,
    region: "NL",
    currency: "CAD" as const,
  };

  it("names an hourly scenario by its rate and region", () => {
    expect(scenarioAutoName({ ...base, hourlyRate: 45 })).toBe(
      "$45/hr in Newfoundland & Labrador",
    );
  });

  it("follows the pay basis, so a salary is never named by an old hourly rate", () => {
    expect(
      scenarioAutoName({
        ...base,
        employmentType: "employee-salary",
        calculationMode: "salaryToHourly",
        targetSalary: 2_500_000,
      }),
    ).toBe("$2,500,000/yr in Newfoundland & Labrador");
    expect(
      scenarioAutoName({
        ...base,
        employmentType: "contractor-retainer",
        monthlyRetainer: 9500,
      }),
    ).toBe("$9,500/mo in Newfoundland & Labrador");
  });

  it("uses the pay currency's symbol and drops the region where there is none", () => {
    expect(
      scenarioAutoName({
        ...base,
        country: "OTHER",
        region: "",
        currency: "GBP",
        hourlyRate: 60,
      }),
    ).toBe("£60/hr");
  });

  it("keeps the cents of an hourly rate", () => {
    expect(rateLabel({ ...base, hourlyRate: 62.5 })).toBe("$62.50/hr");
    expect(rateLabel({ ...base, hourlyRate: 62 })).toBe("$62/hr");
  });

  it("has no name to offer while the rate is empty", () => {
    expect(scenarioAutoName({ ...base, hourlyRate: 0 })).toBeNull();
  });
});

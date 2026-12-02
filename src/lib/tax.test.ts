import { describe, it, expect } from "vitest";
import {
  calcBracketTax,
  getFederalBracketDetails,
  getProvincialStateBracketDetails,
  getTaxBreakdown,
  hasRegionalIncomeTax,
} from "./tax";

/*
  Every expected figure below was worked by hand from the official tables
  named in src/data/tax/sources.json, not copied from the app's output. The
  arithmetic is in the comment above each case. Canadian cases follow CRA's
  T4127 Option 1 formulas for a full year; Quebec's own tax follows Revenu
  Québec's TP-1015.F-V.
*/

/** Within a cent or two: the hand sums were rounded to the cent. */
const cents = (actual: number, expected: number) =>
  expect(Math.abs(actual - expected)).toBeLessThan(0.02);

/** Within a few dollars: the official schedule rounds its base amounts. */
const dollars = (actual: number, expected: number) =>
  expect(Math.abs(actual - expected)).toBeLessThan(3);

describe("calcBracketTax", () => {
  const brackets = [
    { min: 0, max: 50000, rate: 0.1 },
    { min: 50000, max: 100000, rate: 0.2 },
    { min: 100000, max: null, rate: 0.3 },
  ];

  it("taxes income inside one bracket", () => {
    expect(calcBracketTax(30000, brackets)).toBe(3000);
  });

  it("taxes income across brackets", () => {
    // 50,000 x 10% + 50,000 x 20% + 50,000 x 30%
    expect(calcBracketTax(150000, brackets)).toBe(30000);
  });

  it("is zero on no income", () => {
    expect(calcBracketTax(0, brackets)).toBe(0);
  });
});

describe("Canada 2026, employees (T4127, 122nd and 123rd editions)", () => {
  /*
    CPP on 100,000: (74,600 - 3,500) x 4.95% = 3,519.45 base,
    x 1% = 711.00 first additional, (85,000 - 74,600) x 4% = 416.00 second.
    EI: 68,900 x 1.63% = 1,123.07. Total 5,769.52.
    A = 100,000 - 711 - 416 = 98,873.
    Federal: 58,523 x 14% + 40,350 x 20.5% = 16,464.97
      - 14% x (16,452 + 1,501) - 14% x (3,519.45 + 1,123.07) = 13,301.60
  */
  it("BC at $100,000", () => {
    /* BC: 50,363 x 5.6% + 48,510 x 7.7% = 6,555.60
       - 5.6% x 13,216 - 5.6% x 4,642.52 = 5,555.52. No reduction over 44,952. */
    const tax = getTaxBreakdown("CA", "BC", 100000, false, 2026);
    cents(tax.payroll, 5769.52);
    cents(tax.federal, 13301.6);
    cents(tax.provincialState, 5555.52);
    cents(tax.total, 24626.64);
  });

  it("Ontario at $100,000, with surtax and health premium", () => {
    /* T4 = 53,891 x 5.05% + 44,982 x 9.15% - 5.05% x 12,989
            - 5.05% x 4,642.52 = 5,946.96
       Surtax: 20% x (5,946.96 - 5,818) = 25.79
       Health premium: min(750, 600 + 25% x (98,873 - 72,000)) = 750
       Tax reduction: 600 - 5,972.75 < 0, so none. Total 6,722.75. */
    const tax = getTaxBreakdown("CA", "ON", 100000, false, 2026);
    cents(tax.provincialState, 6722.75);
    cents(tax.federal, 13301.6);
    cents(tax.total, 25793.87);
  });

  it("Ontario at $40,000, where the health premium is $450", () => {
    /* CPP 36,500 x 5.95% = 2,171.75 (base 1,806.75, additional 365);
       EI 652. A = 39,635.
       T4 = 2,001.57 - 655.94 - 124.17 = 1,221.46; no surtax; reduction
       2 x 300 - 1,221.46 < 0. Premium min(450, 300 + 6% x 3,635) = 450.
       Federal: 5,548.90 - 2,513.42 - 344.23 = 2,691.25. */
    const tax = getTaxBreakdown("CA", "ON", 40000, false, 2026);
    dollars(tax.provincialState, 1671.46);
    dollars(tax.federal, 2691.25);
    cents(tax.payroll, 2823.75);
  });

  it("Ontario at $250,000, where the basic personal amount shrinks", () => {
    /* A = 248,873. BPAF = 16,452 - (248,873 - 181,440) x 1,623 / 77,042
       = 15,031.43. Federal 53,524.01.
       T4 = 23,785.29; surtax 20% x 17,967.29 + 36% x 16,339.29 = 9,475.60;
       premium 900. Total 34,160.89. */
    const tax = getTaxBreakdown("CA", "ON", 250000, false, 2026);
    cents(tax.federal, 53524.01);
    cents(tax.provincialState, 34160.89);
  });

  it("Alberta at $120,000, with the 8% first bracket", () => {
    /* A = 118,873. 61,200 x 8% + 57,673 x 10% = 10,663.30
       - 8% x 22,769 - 8% x 4,642.52 = 8,470.38.
       Credits of 2,192.92 are under 4,896, so no supplemental credit. */
    const tax = getTaxBreakdown("CA", "AB", 120000, false, 2026);
    cents(tax.provincialState, 8470.38);
    cents(tax.federal, 17502.14);
  });

  it("Quebec at $80,000: QPP, QPIP, reduced EI and the abatement", () => {
    /* QPP: 71,100 x 5.3% = 3,768.30 base, 711 first additional,
       5,400 x 4% = 216 second. EI 68,900 x 1.3% = 895.70.
       QPIP 80,000 x 0.43% = 344. Total 5,935.00.
       Federal: A = 79,073; T3 = 12,405.97 - 14% x 17,953
         - 14% x (3,768.30 + 895.70 + 344) = 9,191.43; less 16.5% = 7,674.84.
       Quebec: I = 80,000 - 1,450 - 927 = 77,623;
         54,345 x 14% + 23,278 x 19% - 14% x 18,952 = 9,377.84. */
    const tax = getTaxBreakdown("CA", "QC", 80000, false, 2026);
    cents(tax.payroll, 5935);
    cents(tax.federal, 7674.84);
    cents(tax.provincialState, 9377.84);
  });

  it("takes BC's low-income reduction off, to nothing at low pay", () => {
    /* At 20,000: A = 19,835; BC tax before reduction is
       19,835 x 5.6% - 5.6% x 13,216 - 5.6% x (816.75 + 326) = 306.67,
       under the 690 reduction, so nothing is owed. */
    expect(getTaxBreakdown("CA", "BC", 20000, false, 2026).provincialState).toBe(
      0,
    );
  });
});

describe("Canada 2026, contractors (CRA Schedule 8)", () => {
  it("Ontario at $100,000: both halves of CPP, half deducted", () => {
    /* CPP: 2 x (3,519.45 + 711 + 416) = 9,292.90. No EI.
       Deduction: 3,519.45 + 2 x 711 + 2 x 416 = 5,773.45; A = 94,226.55.
       Credit on the other 3,519.45 of base. No Canada employment amount.
       Federal 12,716.44. Ontario T4 5,523.77 + health premium 750
       + surtax 0 = 6,328.52 (T4 is under 5,818). */
    const tax = getTaxBreakdown("CA", "ON", 100000, true, 2026);
    cents(tax.selfEmployment, 9292.9);
    expect(tax.payroll).toBe(0);
    cents(tax.federal, 12716.44);
    cents(tax.provincialState, 6328.52);
  });
});

describe("Canada 2027 (T4127, 124th edition)", () => {
  it("uses the lower CPP base rate and higher ceilings", () => {
    /* (76,700 - 3,500) x 5.75% = 4,209.00; (87,400 - 76,700) x 4% = 428;
       EI 70,800 x 1.64% = 1,161.12. Total 5,798.12. */
    cents(getTaxBreakdown("CA", "ON", 100000, false, 2027).payroll, 5798.12);
  });

  it("has no Quebec data, so Quebec stays on 2026", () => {
    expect(getTaxBreakdown("CA", "QC", 80000, false, 2027)).toEqual(
      getTaxBreakdown("CA", "QC", 80000, false, 2026),
    );
  });
});

describe("US federal 2026 (Rev. Proc. 2025-32)", () => {
  it("taxes an employee on $90,000", () => {
    /* 90,000 - 16,100 = 73,900. 1,240 + 38,000 x 12% + 23,500 x 22%
       = 10,970. FICA 90,000 x 7.65% = 6,885. */
    const tax = getTaxBreakdown("US", "TX", 90000, false, 2026);
    cents(tax.federal, 10970);
    cents(tax.payroll, 6885);
    expect(tax.provincialState).toBe(0);
  });

  it("stops Social Security at the wage base and adds 0.9% Medicare", () => {
    /* 184,500 x 6.2% = 11,439; 250,000 x 1.45% = 3,625;
       50,000 x 0.9% = 450. */
    cents(getTaxBreakdown("US", "TX", 250000, false, 2026).payroll, 15514);
  });

  it("charges a contractor self-employment tax and deducts half", () => {
    /* $85/hr x 2,080 h = 176,800. 92.35% = 163,274.80.
       x 15.3% = 24,981.04. AGI = 176,800 - 12,490.52 = 164,309.48.
       Taxable 148,209.48: 17,966 + 42,509.48 x 24% = 28,168.27. */
    const tax = getTaxBreakdown("US", "TX", 176800, true, 2026);
    cents(tax.selfEmployment, 24981.04);
    cents(tax.federal, 28168.27);
  });

  it("uses the 2027 tables when asked (Rev. Proc. 2026-35)", () => {
    /* 90,000 - 16,600 = 73,400. 1,280 + 39,225 x 12% + 21,375 x 22%
       = 10,689.50. */
    cents(getTaxBreakdown("US", "TX", 90000, false, 2027).federal, 10689.5);
  });
});

describe("US states 2026, single filer on $90,000 of wages", () => {
  /* [state, tax, the sum]. Each sum uses that state's own 2026 schedule. */
  const cases: Array<[string, number, string]> = [
    ["CA", 3980.86, "84,100 taxable: 3,310.88 + 8,903 x 9.3% - 158 credit"],
    ["NY", 4269.75, "82,000 taxable: 4,190.10 + 1,350 x 5.9%"],
    ["OR", 6272.75, "90,000 - 2,910 - 8,750 = 78,340: 678.13 + 66,940 x 8.75% - 263"],
    ["MN", 4596.6, "74,700 taxable: 1,782.09 + 41,390 x 6.8%"],
    ["CT", 4375, "2,000 + 40,000 x 5.5% + 175 add-back"],
    ["MA", 4180, "(90,000 - 2,000 - 4,400) x 5%"],
    ["OH", 2038.38, "88,100 taxable: 332 + 62,050 x 2.75%"],
    ["SC", 3651.62, "deduction 15,000 - 13,630 = 1,370; 88,630 x 5.21% - 966"],
    ["WI", 3833.92, "deduction 13,960 - 12% x 69,880 = 5,574.40; less 700"],
    ["AL", 3711.5, "90,000 - 2,500 - 1,500 - 10,970 federal tax = 75,030"],
    ["NJ", 3543.05, "89,000 x 6.37% - 2,126.25"],
    ["MD", 3909, "83,400 taxable: 90 + 80,400 x 4.75%"],
    ["IL", 4310.21, "(90,000 - 2,925) x 4.95%"],
    ["DE", 4599, "86,750 taxable: 2,943.50 + 26,750 x 6.6% - 110"],
    ["NE", 3215.46, "81,150 taxable: 1,514.58 + 41,250 x 4.55% - 176"],
    ["OK", 3504.5, "82,650 taxable: 28.75 + 80.50 + 75,450 x 4.5%"],
    ["VA", 4360.9, "80,320 taxable: 720 + 63,320 x 5.75%"],
    ["WV", 3232.9, "88,000 taxable: 1,950.50 + 28,000 x 4.58%"],
    ["KS", 4222.31, "77,235 taxable: 1,196 + 54,235 x 5.58%"],
    ["NM", 3079.1, "73,900 taxable: 2,716.50 + 7,400 x 4.9%"],
    ["ND", 474.34, "(73,900 - 49,575) x 1.95%"],
    ["IA", 2768.2, "73,900 x 3.8% - 40"],
    ["GA", 3742.5, "75,000 x 4.99%"],
    ["LA", 2314.86, "77,162 x 3%"],
    ["KY", 3032.4, "86,640 x 3.5%"],
    ["NC", 3082.28, "77,250 x 3.99%"],
    ["MI", 3574.25, "84,100 x 4.25%"],
    ["IN", 2625.5, "89,000 x 2.95%"],
    ["MS", 2868, "(81,700 - 10,000) x 4%"],
    ["MT", 3724.1, "73,900 taxable: 47,500 x 4.7% + 26,400 x 5.65%"],
    ["PA", 2763, "90,000 x 3.07%"],
    ["HI", 5036.26, "80,856 taxable: 2,539.20 + 32,856 x 7.6%"],
    ["ME", 4413.8, "69,000 taxable: 4,117.08 + 4,150 x 7.15%"],
    ["MO", 3215.33, "90,000 - 16,100 - 15% x 10,970 = 72,254.50"],
  ];

  it.each(cases)("%s owes %d (%s)", (state, expected) => {
    cents(getTaxBreakdown("US", state, 90000, false, 2026).provincialState, expected);
  });
});

describe("US states 2026, rules beyond the brackets", () => {
  it("California on $150,000 of wages", () => {
    // 144,100 taxable: 3,310.88 + 68,903 x 9.3% - 158 = 9,560.86
    cents(getTaxBreakdown("US", "CA", 150000, false, 2026).provincialState, 9560.86);
  });

  it("California contractor at $85 an hour deducts half of SE tax", () => {
    // AGI 164,309.48 - 5,900 = 158,409.48: 3,310.88 + 83,212.48 x 9.3% - 158
    cents(getTaxBreakdown("US", "CA", 176800, true, 2026).provincialState, 10891.64);
  });

  it("New York phases in its recapture above $107,650", () => {
    /* 120,000 - 8,000 = 112,000. Schedule: 6,039.75.
       5.9% x 112,000 = 6,608; fraction (120,000 - 107,650) / 50,000 = 0.247.
       6,039.75 + 568.25 x 0.247 = 6,180.11. */
    cents(getTaxBreakdown("US", "NY", 120000, false, 2026).provincialState, 6180.11);
  });

  it("New York adds the second recapture above $215,400", () => {
    // 292,000 taxable: 12,140.35 + 76,600 x 6.85% + 567 + 2,047 = 20,001.45
    cents(getTaxBreakdown("US", "NY", 300000, false, 2026).provincialState, 20001.45);
  });

  it("Oregon drops the exemption credit and federal subtraction on high pay", () => {
    /* 150,000: no credit over 100,000, no subtraction at 145,000 or more.
       147,090 taxable: 216.13 + 462.38 + 9,940.00 + 22,090 x 9.9%
       = 12,805.41 (the state's chart rounds the first three to 10,618). */
    cents(getTaxBreakdown("US", "OR", 150000, false, 2026).provincialState, 12805.41);
  });

  it("Ohio charges nothing in its zero bracket, then a fixed $332", () => {
    // 28,000 - 2,400 = 25,600, under 26,050
    expect(getTaxBreakdown("US", "OH", 28000, false, 2026).provincialState).toBe(0);
    // 30,000 - 2,400 = 27,600: 332 + 1,550 x 2.75% = 374.63
    cents(getTaxBreakdown("US", "OH", 30000, false, 2026).provincialState, 374.63);
  });

  it("Ohio deducts a contractor's first $250,000 of business income", () => {
    expect(getTaxBreakdown("US", "OH", 90000, true, 2026).provincialState).toBe(0);
    // (300,000 - 250,000) x 3%
    cents(getTaxBreakdown("US", "OH", 300000, true, 2026).provincialState, 1500);
  });

  it("Massachusetts charges nothing at $8,000 and caps tax just above it", () => {
    expect(getTaxBreakdown("US", "MA", 8000, false, 2026).provincialState).toBe(0);
    // 10,000: (10,000 - 765 - 4,400) x 5% = 241.75, capped at 10% x 2,000
    cents(getTaxBreakdown("US", "MA", 10000, false, 2026).provincialState, 200);
  });

  it("Pennsylvania taxes a contractor's whole profit", () => {
    cents(getTaxBreakdown("US", "PA", 90000, true, 2026).provincialState, 2763);
  });

  it("Connecticut applies its exemption and personal credit on low pay", () => {
    /* 40,000: exemption 15,000 - 10 x 1,000 = 5,000; 35,000 taxable:
       200 + 25,000 x 4.5% = 1,325; credit share 10%: 1,192.50. */
    cents(getTaxBreakdown("US", "CT", 40000, false, 2026).provincialState, 1192.5);
  });

  it("has no state tax in the nine states that do not tax wages", () => {
    for (const state of ["AK", "FL", "NV", "NH", "SD", "TN", "TX", "WA", "WY"]) {
      expect(getTaxBreakdown("US", state, 150000, false, 2026).provincialState).toBe(0);
      expect(hasRegionalIncomeTax("US", state)).toBe(false);
    }
    expect(hasRegionalIncomeTax("US", "CA")).toBe(true);
  });
});

describe("US states 2027, where published", () => {
  it("Montana, Mississippi and Indiana use their 2027 rates", () => {
    // 90,000 - 16,600 = 73,400: 65,000 x 4.7% + 8,400 x 5.4% = 3,508.60
    cents(getTaxBreakdown("US", "MT", 90000, false, 2027).provincialState, 3508.6);
    // (81,700 - 10,000) x 3.75%
    cents(getTaxBreakdown("US", "MS", 90000, false, 2027).provincialState, 2688.75);
    // 89,000 x 2.9%
    cents(getTaxBreakdown("US", "IN", 90000, false, 2027).provincialState, 2581);
  });

  it("falls back to 2026 for a state with nothing published", () => {
    expect(getTaxBreakdown("US", "CA", 90000, false, 2027)).toEqual(
      getTaxBreakdown("US", "CA", 90000, false, 2026),
    );
  });
});

describe("breakdown shape", () => {
  it("is all zero outside the US and Canada and on no income", () => {
    expect(getTaxBreakdown("OTHER", "", 100000, false).total).toBe(0);
    expect(getTaxBreakdown("US", "CA", 0, false).total).toBe(0);
    expect(getTaxBreakdown("CA", "ON", 0, true).effectiveRate).toBe(0);
  });

  it("totals its parts and puts contributions on the right line", () => {
    const employee = getTaxBreakdown("CA", "ON", 100000, false, 2026);
    expect(employee.selfEmployment).toBe(0);
    expect(employee.total).toBeCloseTo(
      employee.federal + employee.provincialState + employee.payroll,
      6,
    );
    expect(employee.effectiveRate).toBeCloseTo(employee.total / 100000, 9);
  });

  it("lists brackets on the income they apply to", () => {
    // US federal: after the standard deduction
    const federal = getFederalBracketDetails("US", "CA", 90000, false, 2026);
    expect(federal.reduce((sum, b) => sum + b.taxableAmount, 0)).toBeCloseTo(
      73900,
      6,
    );
    // California: after its own standard deduction
    const state = getProvincialStateBracketDetails("US", "CA", 90000, false, 2026);
    expect(state.reduce((sum, b) => sum + b.taxableAmount, 0)).toBeCloseTo(
      84100,
      6,
    );
    expect(getProvincialStateBracketDetails("US", "TX", 90000, false)).toEqual([]);
  });
});

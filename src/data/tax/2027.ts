import { provinces2026 } from "./2026";
import { brackets, flat, type CaProvince, type TaxYear, type UsState } from "./types";

/*
  Tax year 2027: only what was officially published by 2026-12-02.

  Canada: CRA's T4127, 124th edition (effective January 1, 2027), covers
  federal tax, CPP, EI and every province and territory except Quebec.
  Revenu Québec had not published its 2027 formulas, so Quebec is absent
  and stays on 2026.

  United States: the IRS and SSA have published 2027 federal figures. Most
  states publish theirs in December or January. A state is listed here only
  if it levies no tax on wages or has published its own 2027 figures.

  A jurisdiction missing from this file is not extrapolated: the app falls
  back to the latest year that has it.
*/

/** A province as it stood in 2026, for those whose law did not change. */
function from2026(code: string, changes: Partial<CaProvince> = {}): CaProvince {
  const base = provinces2026[code];
  if (!base) throw new Error(`No 2026 data for ${code}`);
  return { ...base, ...changes };
}

const provinces: Record<string, CaProvince> = {
  AB: from2026("AB", {
    brackets: brackets(
      [0, 62424, 157344, 188813, 251750, 377625],
      [0.08, 0.1, 0.12, 0.13, 0.14, 0.15],
    ),
    basicPersonalAmount: 23225,
    supplementalCredit: { threshold: 4993.92, rate: 0.25 },
  }),
  // BC paused indexation at 2026 levels for 2027 to 2030
  BC: from2026("BC"),
  // Manitoba no longer indexes its brackets or basic personal amount
  MB: from2026("MB"),
  NB: from2026("NB", {
    brackets: brackets(
      [0, 53693, 107388, 198902],
      [0.094, 0.14, 0.16, 0.195],
    ),
    basicPersonalAmount: 14019,
  }),
  NL: from2026("NL", {
    brackets: brackets(
      [0, 46152, 92303, 164792, 230710, 294734, 589469, 1178938],
      [0.087, 0.145, 0.158, 0.178, 0.198, 0.208, 0.213, 0.218],
    ),
    basicPersonalAmount: 15495,
  }),
  NS: from2026("NS", {
    brackets: brackets(
      [0, 32080, 64160, 100827, 162624],
      [0.0879, 0.1495, 0.1667, 0.175, 0.21],
    ),
    basicPersonalAmount: 12350,
  }),
  NT: from2026("NT", {
    brackets: brackets(
      [0, 54381, 108765, 176827],
      [0.059, 0.086, 0.122, 0.1405],
    ),
    basicPersonalAmount: 18672,
  }),
  NU: from2026("NU", {
    brackets: brackets(
      [0, 57252, 114503, 186156],
      [0.04, 0.07, 0.09, 0.115],
    ),
    basicPersonalAmount: 20170,
  }),
  ON: from2026("ON", {
    brackets: brackets(
      [0, 55023, 110049, 150000, 220000],
      [0.0505, 0.0915, 0.1116, 0.1216, 0.1316],
    ),
    basicPersonalAmount: 13261,
    surtax: [
      { over: 5940, rate: 0.2 },
      { over: 7603, rate: 0.36 },
    ],
    taxReductionBasic: 306,
  }),
  // PEI does not index; the 20% bracket over $200,000 arrived in 2026
  PE: from2026("PE"),
  SK: from2026("SK", {
    brackets: brackets([0, 55950, 159856], [0.105, 0.125, 0.145]),
    basicPersonalAmount: 21411,
  }),
  YT: from2026("YT", {
    brackets: brackets(
      [0, 60044, 120088, 186157, 500000],
      [0.064, 0.09, 0.109, 0.128, 0.15],
    ),
  }),
};

const NO_WAGE_TAX: UsState = { brackets: [], base: "agi" };

const states: Record<string, UsState> = {
  AK: NO_WAGE_TAX,
  FL: NO_WAGE_TAX,
  NV: NO_WAGE_TAX,
  NH: NO_WAGE_TAX,
  SD: NO_WAGE_TAX,
  TN: NO_WAGE_TAX,
  TX: NO_WAGE_TAX,
  WA: NO_WAGE_TAX,
  WY: NO_WAGE_TAX,
  IN: { brackets: flat(0.029), base: "agi", personalExemption: 1000 },
  MS: {
    brackets: brackets([0, 10000], [0, 0.0375]),
    base: "agi",
    standardDeduction: 2300,
    personalExemption: 6000,
  },
  MT: {
    brackets: brackets([0, 65000], [0.047, 0.054]),
    base: "agi",
    standardDeduction: "federal",
  },
};

export const taxYear2027: TaxYear = {
  year: 2027,
  CA: {
    federal: {
      brackets: brackets(
        [0, 60044, 120088, 186157, 265203],
        [0.14, 0.205, 0.26, 0.29, 0.33],
      ),
      basicPersonalAmount: {
        max: 16879,
        min: 15214,
        phaseOutStart: 186157,
        phaseOutEnd: 265203,
      },
      canadaEmploymentAmount: 1540,
      quebecAbatement: 0.165,
    },
    cpp: {
      ympe: 76700,
      yampe: 87400,
      basicExemption: 3500,
      baseRate: 0.0475,
      firstAdditionalRate: 0.01,
      secondAdditionalRate: 0.04,
    },
    qpp: null,
    ei: { rate: 0.0164, quebecRate: 0.0129, maxInsurable: 70800 },
    qpip: null,
    provinces,
  },
  US: {
    federal: {
      brackets: brackets(
        [0, 12800, 52025, 109125, 208325, 264550, 661375],
        [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37],
      ),
      standardDeduction: 16600,
    },
    payroll: {
      socialSecurityRate: 0.062,
      socialSecurityWageBase: 192300,
      medicareRate: 0.0145,
      additionalMedicareRate: 0.009,
      additionalMedicareThreshold: 200000,
      selfEmploymentShare: 0.9235,
    },
    states,
  },
};

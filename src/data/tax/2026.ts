import {
  brackets,
  flat,
  type CaProvince,
  type TaxYear,
  type UsState,
} from "./types";

/*
  Tax year 2026. Where each figure came from is in sources.json, keyed by
  the same jurisdiction codes. Do not edit a number here without updating
  its entry there: `data.test.ts` checks the two agree on coverage.

  Canadian figures are the annual amounts. Three provinces changed 2026 law
  after January (BC, Newfoundland and Labrador, PEI); the values below are
  the full-year ones from the July 2026 edition of CRA's T4127, not the
  prorated second-half withholding figures.
*/

const ONTARIO_HEALTH_PREMIUM = [
  { over: 20000, base: 0, rate: 0.06, max: 300 },
  { over: 36000, base: 300, rate: 0.06, max: 450 },
  { over: 48000, base: 450, rate: 0.25, max: 600 },
  { over: 72000, base: 600, rate: 0.25, max: 750 },
  { over: 200000, base: 750, rate: 0.25, max: 900 },
];

const provinces: Record<string, CaProvince> = {
  AB: {
    brackets: brackets(
      [0, 61200, 154259, 185111, 246813, 370220],
      [0.08, 0.1, 0.12, 0.13, 0.14, 0.15],
    ),
    basicPersonalAmount: 22769,
    supplementalCredit: { threshold: 4896, rate: 0.25 },
  },
  BC: {
    brackets: brackets(
      [0, 50363, 100728, 115648, 140430, 190405, 265545],
      [0.056, 0.077, 0.105, 0.1229, 0.147, 0.168, 0.205],
    ),
    basicPersonalAmount: 13216,
    lowIncomeReduction: { amount: 690, threshold: 25570, rate: 0.0356 },
  },
  MB: {
    brackets: brackets([0, 47000, 100000], [0.108, 0.1275, 0.174]),
    basicPersonalAmount: {
      max: 15780,
      min: 0,
      phaseOutStart: 200000,
      phaseOutEnd: 400000,
    },
  },
  NB: {
    brackets: brackets(
      [0, 52333, 104666, 193861],
      [0.094, 0.14, 0.16, 0.195],
    ),
    basicPersonalAmount: 13664,
  },
  NL: {
    brackets: brackets(
      [0, 44678, 89354, 159528, 223340, 285319, 570638, 1141275],
      [0.087, 0.145, 0.158, 0.178, 0.198, 0.208, 0.213, 0.218],
    ),
    basicPersonalAmount: 13094,
  },
  NS: {
    brackets: brackets(
      [0, 30995, 61991, 97417, 157124],
      [0.0879, 0.1495, 0.1667, 0.175, 0.21],
    ),
    basicPersonalAmount: 11932,
  },
  NT: {
    brackets: brackets(
      [0, 53003, 106009, 172346],
      [0.059, 0.086, 0.122, 0.1405],
    ),
    basicPersonalAmount: 18198,
  },
  NU: {
    brackets: brackets(
      [0, 55801, 111602, 181439],
      [0.04, 0.07, 0.09, 0.115],
    ),
    basicPersonalAmount: 19659,
  },
  ON: {
    brackets: brackets(
      [0, 53891, 107785, 150000, 220000],
      [0.0505, 0.0915, 0.1116, 0.1216, 0.1316],
    ),
    basicPersonalAmount: 12989,
    surtax: [
      { over: 5818, rate: 0.2 },
      { over: 7446, rate: 0.36 },
    ],
    healthPremium: ONTARIO_HEALTH_PREMIUM,
    taxReductionBasic: 300,
  },
  PE: {
    brackets: brackets(
      [0, 33928, 65820, 106890, 142520, 200000],
      [0.095, 0.1347, 0.166, 0.1762, 0.19, 0.2],
    ),
    basicPersonalAmount: 15000,
  },
  QC: {
    brackets: brackets(
      [0, 54345, 108680, 132245],
      [0.14, 0.19, 0.24, 0.2575],
    ),
    basicPersonalAmount: 18952,
    workerDeduction: { rate: 0.06, max: 1450 },
    approximate: {
      scope: "selfEmployed",
      reason:
        "Quebec's own rules for deducting a contractor's QPP and QPIP could not be checked, so the federal ones are used for both.",
    },
  },
  SK: {
    brackets: brackets([0, 54532, 155805], [0.105, 0.125, 0.145]),
    basicPersonalAmount: 20381,
  },
  YT: {
    brackets: brackets(
      [0, 58523, 117045, 181440, 500000],
      [0.064, 0.09, 0.109, 0.128, 0.15],
    ),
    basicPersonalAmount: "federal",
    canadaEmploymentCredit: true,
  },
};

const NO_WAGE_TAX: UsState = { brackets: [], base: "agi" };

const states: Record<string, UsState> = {
  // No tax on wages or self-employment earnings
  AK: NO_WAGE_TAX,
  FL: NO_WAGE_TAX,
  NV: NO_WAGE_TAX,
  NH: NO_WAGE_TAX,
  SD: NO_WAGE_TAX,
  TN: NO_WAGE_TAX,
  TX: NO_WAGE_TAX,
  WA: NO_WAGE_TAX,
  WY: NO_WAGE_TAX,

  AL: {
    brackets: brackets([0, 500, 3000], [0.02, 0.04, 0.05]),
    base: "gross",
    standardDeduction: {
      amount: 3000,
      stepDown: { start: 25999, width: 500, perStep: 25, floor: 2500 },
    },
    personalExemption: 1500,
    federalTaxDeduction: {
      share: [{ upTo: null, share: 1 }],
      cap: [{ upTo: null, cap: null }],
    },
  },
  AZ: {
    brackets: flat(0.025),
    base: "agi",
    standardDeduction: "federal",
    approximate: {
      reason:
        "Arizona's 2026 standard deduction could not be confirmed, so the federal one is used.",
    },
  },
  AR: {
    brackets: brackets(
      [0, 5600, 11200, 16000, 26400],
      [0, 0.02, 0.03, 0.034, 0.037],
    ),
    base: "gross",
    standardDeduction: 2470,
    personalCredit: 29,
    bracketAdjustment: { start: 94700, range: 2900, amount: 287 },
    approximate: {
      reason:
        "Arkansas has not published its 2026 brackets. This uses the state's 2026 estimated-tax schedule, which has the new 3.7% top rate on 2025 thresholds.",
    },
  },
  CA: {
    // The top three rates include the 1% Behavioral Health Services Tax
    // on taxable income over $1,000,000.
    brackets: brackets(
      [0, 11456, 27157, 42861, 59498, 75197, 384109, 460927, 768213, 1000000],
      [0.01, 0.02, 0.04, 0.06, 0.08, 0.093, 0.103, 0.113, 0.123, 0.133],
    ),
    base: "agi",
    standardDeduction: 5900,
    personalCredit: 158,
  },
  CO: {
    brackets: flat(0.044),
    base: "agi",
    standardDeduction: "federal",
    approximate: {
      reason:
        "Colorado can cut its 4.4% rate for a year when the state runs a surplus, and the final 2026 rate could not be confirmed.",
    },
  },
  CT: {
    brackets: brackets(
      [0, 10000, 50000, 100000, 200000, 250000, 500000],
      [0.02, 0.045, 0.055, 0.06, 0.065, 0.069, 0.0699],
    ),
    base: "agi",
    personalExemption: {
      amount: 15000,
      stepDown: { start: 30000, width: 1000, perStep: 1000, floor: 0 },
    },
    connecticut: {
      addBack: [
        { over: 56500, upTo: 101500, base: 0, width: 5000, perStep: 25 },
        { over: 101500, upTo: null, base: 250 },
      ],
      recapture: [
        { over: 105000, upTo: 150000, base: 0, width: 5000, perStep: 25 },
        { over: 150000, upTo: 200000, base: 250 },
        { over: 200000, upTo: 345000, base: 250, width: 5000, perStep: 90 },
        { over: 345000, upTo: 500000, base: 2950 },
        { over: 500000, upTo: 540000, base: 2950, width: 5000, perStep: 50 },
        { over: 540000, upTo: null, base: 3400 },
      ],
      creditShare: [
        { over: 15000, upTo: 18800, share: 0.75 },
        { over: 18800, upTo: 19300, share: 0.7 },
        { over: 19300, upTo: 19800, share: 0.65 },
        { over: 19800, upTo: 20300, share: 0.6 },
        { over: 20300, upTo: 20800, share: 0.55 },
        { over: 20800, upTo: 21300, share: 0.5 },
        { over: 21300, upTo: 21800, share: 0.45 },
        { over: 21800, upTo: 22300, share: 0.4 },
        { over: 22300, upTo: 25000, share: 0.35 },
        { over: 25000, upTo: 25500, share: 0.3 },
        { over: 25500, upTo: 26000, share: 0.25 },
        { over: 26000, upTo: 26500, share: 0.2 },
        { over: 26500, upTo: 31300, share: 0.15 },
        { over: 31300, upTo: 31800, share: 0.14 },
        { over: 31800, upTo: 32300, share: 0.13 },
        { over: 32300, upTo: 32800, share: 0.12 },
        { over: 32800, upTo: 33300, share: 0.11 },
        { over: 33300, upTo: 60000, share: 0.1 },
        { over: 60000, upTo: 60500, share: 0.09 },
        { over: 60500, upTo: 61000, share: 0.08 },
        { over: 61000, upTo: 61500, share: 0.07 },
        { over: 61500, upTo: 62000, share: 0.06 },
        { over: 62000, upTo: 62500, share: 0.05 },
        { over: 62500, upTo: 63000, share: 0.04 },
        { over: 63000, upTo: 63500, share: 0.03 },
        { over: 63500, upTo: 64000, share: 0.02 },
        { over: 64000, upTo: 64500, share: 0.01 },
      ],
    },
  },
  DE: {
    brackets: brackets(
      [0, 2000, 5000, 10000, 20000, 25000, 60000],
      [0, 0.022, 0.039, 0.048, 0.052, 0.0555, 0.066],
    ),
    base: "agi",
    standardDeduction: 3250,
    personalCredit: 110,
  },
  DC: {
    brackets: brackets(
      [0, 10000, 40000, 60000, 250000, 500000, 1000000],
      [0.04, 0.06, 0.065, 0.085, 0.0925, 0.0975, 0.1075],
    ),
    base: "agi",
    standardDeduction: 15000,
    approximate: {
      reason:
        "DC's law sets a $15,000 standard deduction for 2026, but its own estimated-tax form still says $16,100. This uses $15,000.",
    },
  },
  GA: { brackets: flat(0.0499), base: "agi", standardDeduction: 15000 },
  HI: {
    brackets: brackets(
      [
        0, 9600, 14400, 19200, 24000, 36000, 48000, 125000, 175000, 225000,
        275000, 325000,
      ],
      [
        0.014, 0.032, 0.055, 0.064, 0.068, 0.072, 0.076, 0.079, 0.0825, 0.09,
        0.1, 0.11,
      ],
    ),
    base: "agi",
    standardDeduction: 8000,
    personalExemption: 1144,
  },
  ID: {
    brackets: brackets([0, 4811], [0, 0.053]),
    base: "agi",
    standardDeduction: "federal",
    approximate: {
      reason:
        "Idaho has not published the 2026 income its 5.3% rate starts at. This uses the 2025 figure, $4,811.",
    },
  },
  IL: {
    brackets: flat(0.0495),
    base: "agi",
    personalExemption: { amount: 2925, zeroAbove: 250000 },
  },
  IN: { brackets: flat(0.0295), base: "agi", personalExemption: 1000 },
  IA: {
    brackets: flat(0.038),
    base: "agi",
    standardDeduction: "federal",
    personalCredit: 40,
  },
  KS: {
    brackets: brackets([0, 23000], [0.052, 0.0558]),
    base: "agi",
    standardDeduction: 3605,
    personalExemption: 9160,
  },
  KY: { brackets: flat(0.035), base: "agi", standardDeduction: 3360 },
  LA: { brackets: flat(0.03), base: "agi", standardDeduction: 12838 },
  ME: {
    // The top rate includes the 2% surcharge on taxable income over
    // $1,000,000, new for 2026.
    brackets: brackets(
      [0, 27400, 64850, 1000000],
      [0.058, 0.0675, 0.0715, 0.0915],
    ),
    base: "agi",
    standardDeduction: {
      amount: 15700,
      phaseOut: { start: 102250, rate: 15700 / 75000 },
    },
    personalExemption: {
      amount: 5300,
      phaseOut: { start: 341000, rate: 5300 / 125000 },
    },
  },
  MD: {
    brackets: brackets(
      [0, 1000, 2000, 3000, 100000, 125000, 150000, 250000, 500000, 1000000],
      [0.02, 0.03, 0.04, 0.0475, 0.05, 0.0525, 0.055, 0.0575, 0.0625, 0.065],
    ),
    base: "agi",
    standardDeduction: 3400,
    personalExemption: {
      amount: 3200,
      byIncome: [
        { upTo: 100000, amount: 3200 },
        { upTo: 125000, amount: 1600 },
        { upTo: 150000, amount: 800 },
        { upTo: null, amount: 0 },
      ],
    },
  },
  MA: {
    // 5%, plus the 4% surtax on taxable income over $1,107,750.
    brackets: brackets([0, 1107750], [0.05, 0.09]),
    base: "gross",
    personalExemption: 4400,
    payrollTaxDeductionCap: 2000,
    noTaxUpTo: 8000,
    taxCap: { over: 8000, rate: 0.1, upTo: 14000 },
  },
  MI: { brackets: flat(0.0425), base: "agi", personalExemption: 5900 },
  MN: {
    brackets: brackets(
      [0, 33310, 109430, 203150],
      [0.0535, 0.068, 0.0785, 0.0985],
    ),
    base: "agi",
    standardDeduction: 15300,
    standardDeductionLimit: {
      start: 244400,
      rate: 0.03,
      secondStart: 337800,
      secondRate: 0.1,
      maxShare: 0.8,
    },
  },
  MS: {
    brackets: brackets([0, 10000], [0, 0.04]),
    base: "agi",
    standardDeduction: 2300,
    personalExemption: 6000,
  },
  MO: {
    brackets: brackets(
      [0, 1348, 2696, 4044, 5392, 6740, 8088, 9436],
      [0, 0.02, 0.025, 0.03, 0.035, 0.04, 0.045, 0.047],
    ),
    base: "agi",
    standardDeduction: "federal",
    federalTaxDeduction: {
      share: [
        { upTo: 25000, share: 0.35 },
        { upTo: 50000, share: 0.25 },
        { upTo: 100000, share: 0.15 },
        { upTo: 125000, share: 0.05 },
        { upTo: null, share: 0 },
      ],
      cap: [{ upTo: null, cap: 5000 }],
    },
  },
  MT: {
    brackets: brackets([0, 47500], [0.047, 0.0565]),
    base: "agi",
    standardDeduction: "federal",
  },
  NE: {
    brackets: brackets([0, 4130, 24760], [0.0246, 0.0351, 0.0455]),
    base: "agi",
    standardDeduction: 8850,
    personalCredit: 176,
  },
  NJ: {
    brackets: brackets(
      [0, 20000, 35000, 40000, 75000, 500000, 1000000],
      [0.014, 0.0175, 0.035, 0.05525, 0.0637, 0.0897, 0.1075],
    ),
    base: "gross",
    personalExemption: 1000,
    noTaxUpTo: 10000,
  },
  NM: {
    brackets: brackets(
      [0, 5500, 16500, 33500, 66500, 210000],
      [0.015, 0.032, 0.043, 0.047, 0.049, 0.059],
    ),
    base: "agi",
    standardDeduction: "federal",
    // Low- and middle-income exemption; gone by $36,667 of income
    personalExemption: {
      amount: 2500,
      phaseOut: { start: 20000, rate: 0.15 },
      zeroAbove: 36667,
    },
  },
  NY: {
    brackets: brackets(
      [0, 8500, 11700, 13900, 80650, 215400, 1077550, 5000000, 25000000],
      [0.039, 0.044, 0.0515, 0.054, 0.059, 0.0685, 0.0965, 0.103, 0.109],
    ),
    base: "agi",
    standardDeduction: 8000,
    newYork: {
      start: 107650,
      band: 50000,
      flatRate: 0.059,
      flatUpTo: 215400,
      tiers: [
        {
          taxableUpTo: 1077550,
          agiOver: 215400,
          recaptureBase: 567,
          incrementalBenefit: 2047,
        },
        {
          taxableUpTo: 5000000,
          agiOver: 1077550,
          recaptureBase: 2614,
          incrementalBenefit: 30172,
        },
        {
          taxableUpTo: null,
          agiOver: 5000000,
          recaptureBase: 32786,
          incrementalBenefit: 32500,
        },
      ],
      topAgiOver: 25000000,
      topRate: 0.109,
    },
  },
  NC: { brackets: flat(0.0399), base: "agi", standardDeduction: 12750 },
  ND: {
    brackets: brackets([0, 49575, 250400], [0, 0.0195, 0.025]),
    base: "agi",
    standardDeduction: "federal",
  },
  OH: {
    brackets: brackets([0, 26050], [0, 0.0275]),
    base: "agi",
    cliff: { over: 26050, amount: 332 },
    personalExemption: {
      amount: 2400,
      byIncome: [
        { upTo: 40000, amount: 2400 },
        { upTo: 80000, amount: 2150 },
        { upTo: 499999, amount: 1900 },
        { upTo: null, amount: 0 },
      ],
    },
    businessIncome: { deduction: 250000, rate: 0.03 },
  },
  OK: {
    brackets: brackets([0, 3750, 4900, 7200], [0, 0.025, 0.035, 0.045]),
    base: "agi",
    standardDeduction: 6350,
    personalExemption: 1000,
  },
  OR: {
    brackets: brackets(
      [0, 4550, 11400, 125000],
      [0.0475, 0.0675, 0.0875, 0.099],
    ),
    base: "agi",
    standardDeduction: 2910,
    personalCredit: { amount: 263, zeroAbove: 100000 },
    federalTaxDeduction: {
      share: [{ upTo: null, share: 1 }],
      cap: [
        { upTo: 124999.99, cap: 8750 },
        { upTo: 129999.99, cap: 7000 },
        { upTo: 134999.99, cap: 5250 },
        { upTo: 139999.99, cap: 3500 },
        { upTo: 144999.99, cap: 1750 },
        { upTo: null, cap: 0 },
      ],
    },
  },
  PA: { brackets: flat(0.0307), base: "gross" },
  RI: {
    brackets: flat(0.0599),
    base: "agi",
    standardDeduction: "federal",
    approximate: {
      reason:
        "Rhode Island's 2026 brackets could not be confirmed. Until they are, the state is charged its top rate, 5.99%, on everything, which overstates the tax.",
    },
  },
  SC: {
    brackets: brackets([0, 30000], [0.0199, 0.0521]),
    base: "agi",
    standardDeduction: {
      amount: 15000,
      phaseOut: {
        start: 40000,
        rate: 15000 / 55000,
        roundReductionDownTo: 10,
      },
      zeroAbove: 94999.99,
    },
  },
  UT: {
    brackets: flat(0.0445),
    base: "agi",
    taxpayerCredit: { rate: 0.06, phaseOutRate: 0.013, phaseOutBase: 18213 },
    approximate: {
      reason:
        "Utah has not published the 2026 income its taxpayer credit starts to shrink at. This uses the 2025 figure, $18,213.",
    },
  },
  VT: {
    brackets: brackets(
      [0, 50750, 122850, 256300],
      [0.0335, 0.066, 0.076, 0.0875],
    ),
    base: "agi",
    standardDeduction: 7650,
    personalExemption: 5300,
    approximate: {
      reason:
        "Vermont's 2026 brackets are the state's preliminary ones, and its 2026 standard deduction and exemption could not be confirmed. This uses the 2025 amounts, $7,650 and $5,300.",
    },
  },
  VA: {
    brackets: brackets([0, 3000, 5000, 17000], [0.02, 0.03, 0.05, 0.0575]),
    base: "agi",
    standardDeduction: 8750,
    personalExemption: 930,
  },
  WV: {
    brackets: brackets(
      [0, 10000, 25000, 40000, 60000],
      [0.0211, 0.0281, 0.0316, 0.0422, 0.0458],
    ),
    base: "agi",
    personalExemption: 2000,
  },
  WI: {
    brackets: brackets(
      [0, 15110, 51950, 332720],
      [0.035, 0.044, 0.053, 0.0765],
    ),
    base: "agi",
    standardDeduction: {
      amount: 13960,
      phaseOut: { start: 20120, rate: 0.12 },
      zeroAbove: 136453,
    },
    personalExemption: 700,
  },
};

export const provinces2026 = provinces;

export const taxYear2026: TaxYear = {
  year: 2026,
  CA: {
    federal: {
      brackets: brackets(
        [0, 58523, 117045, 181440, 258482],
        [0.14, 0.205, 0.26, 0.29, 0.33],
      ),
      basicPersonalAmount: {
        max: 16452,
        min: 14829,
        phaseOutStart: 181440,
        phaseOutEnd: 258482,
      },
      canadaEmploymentAmount: 1501,
      quebecAbatement: 0.165,
    },
    cpp: {
      ympe: 74600,
      yampe: 85000,
      basicExemption: 3500,
      baseRate: 0.0495,
      firstAdditionalRate: 0.01,
      secondAdditionalRate: 0.04,
    },
    qpp: {
      ympe: 74600,
      yampe: 85000,
      basicExemption: 3500,
      baseRate: 0.053,
      firstAdditionalRate: 0.01,
      secondAdditionalRate: 0.04,
    },
    ei: { rate: 0.0163, quebecRate: 0.013, maxInsurable: 68900 },
    qpip: {
      maxInsurable: 103000,
      employeeRate: 0.0043,
      selfEmployedRate: 0.00764,
    },
    provinces,
  },
  US: {
    federal: {
      brackets: brackets(
        [0, 12400, 50400, 105700, 201775, 256225, 640600],
        [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37],
      ),
      standardDeduction: 16100,
    },
    payroll: {
      socialSecurityRate: 0.062,
      socialSecurityWageBase: 184500,
      medicareRate: 0.0145,
      additionalMedicareRate: 0.009,
      additionalMedicareThreshold: 200000,
      selfEmploymentShare: 0.9235,
    },
    states,
  },
};

/*
  Shapes for a year of tax data. One file per year lives beside this one;
  `index.ts` is the only way in. Every figure in a year file is listed, with
  the document it came from, in `sources.json`.

  The data is declarative: the maths that reads it is in `src/lib/tax/`.
*/

export interface TaxBracket {
  min: number;
  max: number | null; // null = no upper limit
  rate: number; // decimal, e.g. 0.15 = 15%
}

/** Set when a jurisdiction's figures could not all be confirmed from a
    primary source, or when a rule that moves the result is left out. */
export interface Approximate {
  /** Shown to the user, so it is written as a plain sentence. */
  reason: string;
  /** Limits the note to contractors when only their rules are uncertain. */
  scope?: "selfEmployed";
}

/* ------------------------------- Canada -------------------------------- */

export interface PensionPlan {
  /** Year's maximum pensionable earnings. */
  ympe: number;
  /** Year's additional maximum pensionable earnings (CPP2/QPP2 ceiling). */
  yampe: number;
  basicExemption: number;
  /** Employee rates. A self-employed person pays each of them twice. */
  baseRate: number;
  firstAdditionalRate: number;
  secondAdditionalRate: number;
}

export interface IncomeTestedAmount {
  max: number;
  min: number;
  /** Net income at which the amount starts to shrink, and where it stops. */
  phaseOutStart: number;
  phaseOutEnd: number;
}

export interface HealthPremiumTier {
  over: number;
  base: number;
  rate: number;
  max: number;
}

export interface CaProvince {
  brackets: TaxBracket[];
  /** A fixed amount, an income-tested one (Manitoba), or the federal amount
      (Yukon mirrors it). */
  basicPersonalAmount: number | IncomeTestedAmount | "federal";
  /** Ontario: a tax on the basic provincial tax above each threshold. */
  surtax?: Array<{ over: number; rate: number }>;
  /** Ontario Health Premium, by taxable income. */
  healthPremium?: HealthPremiumTier[];
  /** BC: a credit that shrinks as income rises past `threshold`. */
  lowIncomeReduction?: { amount: number; threshold: number; rate: number };
  /** Ontario: tax is reduced by twice the basic amount, less the tax. */
  taxReductionBasic?: number;
  /** Alberta: credits above `threshold` earn a further `rate`. */
  supplementalCredit?: { threshold: number; rate: number };
  /** Yukon: a territorial credit on the Canada employment amount. */
  canadaEmploymentCredit?: boolean;
  /** Quebec: deduction for workers, a share of pay up to a maximum. */
  workerDeduction?: { rate: number; max: number };
  approximate?: Approximate;
}

export interface CaYear {
  federal: {
    brackets: TaxBracket[];
    basicPersonalAmount: IncomeTestedAmount;
    /** Canada employment amount: a credit for employees only. */
    canadaEmploymentAmount: number;
    /** Share of basic federal tax refunded to Quebec residents. */
    quebecAbatement: number;
  };
  cpp: PensionPlan;
  /** Null in a year for which Quebec's figures are not published. */
  qpp: PensionPlan | null;
  ei: { rate: number; quebecRate: number; maxInsurable: number };
  qpip: {
    maxInsurable: number;
    employeeRate: number;
    selfEmployedRate: number;
  } | null;
  provinces: Record<string, CaProvince>;
}

/* --------------------------- United States ----------------------------- */

/** A deduction, exemption or credit that may depend on income. */
export interface SteppedAmount {
  amount: number;
  /** Picks the amount by income before anything below applies. */
  byIncome?: Array<{ upTo: number | null; amount: number }>;
  /** Shrinks by `rate` for each dollar of income over `start`. */
  phaseOut?: { start: number; rate: number; roundReductionDownTo?: number };
  /** Shrinks by `perStep` for each `width` (or part) of income over `start`. */
  stepDown?: { start: number; width: number; perStep: number; floor: number };
  /** Nothing at all once income is above this. */
  zeroAbove?: number;
}
export type Amount = number | SteppedAmount;

/** A table that climbs in equal steps across a band of income. */
export interface StepSegment {
  over: number;
  upTo: number | null;
  base: number;
  /** With `perStep`: add `perStep` for each `width` (or part) over `over`. */
  width?: number;
  perStep?: number;
}

export interface UsState {
  /** Single-filer brackets on state taxable income. Empty = no tax on wages. */
  brackets: TaxBracket[];
  /**
    Where state income starts.
    "agi": federal adjusted gross income (wages; for a contractor, profit less
    half of self-employment tax).
    "gross": the state's own definition, with no deduction for half of
    self-employment tax.
  */
  base: "agi" | "gross";
  /** "federal" = the state uses the federal standard deduction. */
  standardDeduction?: Amount | "federal";
  /** Minnesota: the standard deduction shrinks on high incomes. */
  standardDeductionLimit?: {
    start: number;
    rate: number;
    secondStart: number;
    secondRate: number;
    maxShare: number;
  };
  personalExemption?: Amount;
  /** A credit against tax, not a deduction from income. */
  personalCredit?: Amount;
  /** Deduction for federal income tax (Alabama, Missouri, Oregon). */
  federalTaxDeduction?: {
    share: Array<{ upTo: number | null; share: number }>;
    cap: Array<{ upTo: number | null; cap: number | null }>;
  };
  /** Massachusetts: Social Security and Medicare paid, up to a cap. */
  payrollTaxDeductionCap?: number;
  /** No tax at all at or below this income (Massachusetts, New Jersey). */
  noTaxUpTo?: number;
  /** Massachusetts: tax is at most `rate` of income over `over`, up to `upTo`. */
  taxCap?: { over: number; rate: number; upTo: number };
  /** Ohio: a fixed amount added once taxable income passes the zero bracket. */
  cliff?: { over: number; amount: number };
  /** Ohio: business income is deducted up to a limit, then taxed flat. */
  businessIncome?: { deduction: number; rate: number };
  /** Arkansas: the benefit of the lower brackets is taken back. */
  bracketAdjustment?: { start: number; range: number; amount: number };
  /** Utah: a credit on the federal standard deduction that phases out. */
  taxpayerCredit?: { rate: number; phaseOutRate: number; phaseOutBase: number };
  /** Connecticut: add-back, recapture and personal credit tables, by AGI. */
  connecticut?: {
    addBack: StepSegment[];
    recapture: StepSegment[];
    /** Share of tax removed by the personal credit. */
    creditShare: Array<{ over: number; upTo: number | null; share: number }>;
  };
  /** New York: tax benefit recapture worksheets, by AGI and taxable income. */
  newYork?: {
    /** AGI over which the benefit of the lower brackets starts to go. */
    start: number;
    /** Width of AGI over which each recapture phases in. */
    band: number;
    /** Rate on all taxable income once the first recapture is complete. */
    flatRate: number;
    /** The first worksheet applies while taxable income is at most this. */
    flatUpTo: number;
    tiers: Array<{
      taxableUpTo: number | null;
      agiOver: number;
      recaptureBase: number;
      incrementalBenefit: number;
    }>;
    /** Above this AGI the top rate applies to all taxable income. */
    topAgiOver: number;
    topRate: number;
  };
  approximate?: Approximate;
}

export interface UsYear {
  federal: { brackets: TaxBracket[]; standardDeduction: number };
  payroll: {
    socialSecurityRate: number;
    socialSecurityWageBase: number;
    medicareRate: number;
    additionalMedicareRate: number;
    additionalMedicareThreshold: number;
    /** Share of self-employment profit that self-employment tax applies to. */
    selfEmploymentShare: number;
  };
  states: Record<string, UsState>;
}

export interface TaxYear {
  year: number;
  /** Either country may be missing from a year that is not published yet. */
  CA?: CaYear;
  US?: UsYear;
}

export type TaxCountry = "CA" | "US";

/** Builds brackets from the income each one starts at and its rate. */
export function brackets(starts: number[], rates: number[]): TaxBracket[] {
  return starts.map((min, i) => ({
    min,
    max: starts[i + 1] ?? null,
    rate: rates[i] ?? 0,
  }));
}

/** A single rate on all taxable income. */
export function flat(rate: number): TaxBracket[] {
  return [{ min: 0, max: null, rate }];
}

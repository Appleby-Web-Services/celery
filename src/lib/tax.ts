import {
  getCanada,
  getUnitedStates,
  resolveTaxYear,
  type Amount,
  type CaProvince,
  type CaYear,
  type IncomeTestedAmount,
  type StepSegment,
  type TaxBracket,
  type UsState,
  type UsYear,
} from "@/data/tax";

/*
  Tax maths. The figures are in src/data/tax/<year>.ts; this file only knows
  the formulas.

  Canada follows CRA's payroll deductions formulas (T4127, Option 1) applied
  to a whole year, with Revenu Québec's formulas (TP-1015.F-V) for Quebec's
  own tax. The US follows Form 1040 for a single filer taking the standard
  deduction, Schedule SE for contractors, and each state's return.
*/

export type Country = "CA" | "US" | "OTHER";

export interface BracketDetail {
  rate: number;
  min: number;
  max: number | null;
  taxableAmount: number;
  taxAmount: number;
}

export interface TaxBreakdown {
  federal: number;
  provincialState: number;
  selfEmployment: number;
  payroll: number;
  total: number;
  effectiveRate: number;
}

interface TaxResult {
  breakdown: TaxBreakdown;
  federalBrackets: BracketDetail[];
  regionalBrackets: BracketDetail[];
}

const NO_TAX: TaxResult = {
  breakdown: {
    federal: 0,
    provincialState: 0,
    selfEmployment: 0,
    payroll: 0,
    total: 0,
    effectiveRate: 0,
  },
  federalBrackets: [],
  regionalBrackets: [],
};

const clamp = (n: number, low: number, high: number) =>
  Math.min(Math.max(n, low), high);

/** Tax on `income` through progressive brackets, bracket by bracket. */
export function calcBracketTaxDetailed(
  income: number,
  brackets: TaxBracket[],
): BracketDetail[] {
  const details: BracketDetail[] = [];
  for (const bracket of brackets) {
    if (income <= bracket.min) break;
    const top = bracket.max ?? Infinity;
    const taxableAmount = Math.min(income, top) - bracket.min;
    details.push({
      rate: bracket.rate,
      min: bracket.min,
      max: bracket.max,
      taxableAmount,
      taxAmount: taxableAmount * bracket.rate,
    });
  }
  return details;
}

export function calcBracketTax(income: number, brackets: TaxBracket[]): number {
  return calcBracketTaxDetailed(income, brackets).reduce(
    (sum, b) => sum + b.taxAmount,
    0,
  );
}

/* ------------------------------- Canada -------------------------------- */

/** An amount that shrinks in a straight line between two incomes. */
function incomeTested(amount: IncomeTestedAmount, netIncome: number): number {
  if (netIncome <= amount.phaseOutStart) return amount.max;
  if (netIncome >= amount.phaseOutEnd) return amount.min;
  const share =
    (netIncome - amount.phaseOutStart) /
    (amount.phaseOutEnd - amount.phaseOutStart);
  return amount.max - (amount.max - amount.min) * share;
}

function provincialBasicAmount(
  province: CaProvince,
  federalAmount: number,
  netIncome: number,
): number {
  const amount = province.basicPersonalAmount;
  if (amount === "federal") return federalAmount;
  return typeof amount === "number" ? amount : incomeTested(amount, netIncome);
}

function calcCanada(
  data: CaYear,
  province: CaProvince,
  inQuebec: boolean,
  income: number,
  selfEmployed: boolean,
): TaxResult {
  const plan = inQuebec ? data.qpp : data.cpp;
  if (!plan) return NO_TAX;

  /* Pension contributions. An employee pays one share; a contractor pays
     the employee's and the employer's. */
  const shares = selfEmployed ? 2 : 1;
  const contributory = clamp(
    income - plan.basicExemption,
    0,
    plan.ympe - plan.basicExemption,
  );
  const base = contributory * plan.baseRate;
  const firstAdditional = contributory * plan.firstAdditionalRate;
  const secondAdditional =
    clamp(income - plan.ympe, 0, plan.yampe - plan.ympe) *
    plan.secondAdditionalRate;
  const pension = shares * (base + firstAdditional + secondAdditional);

  // Contractors pay no EI unless they opt in, which is not modelled
  const ei = selfEmployed
    ? 0
    : Math.min(income, data.ei.maxInsurable) *
      (inQuebec ? data.ei.quebecRate : data.ei.rate);

  /* QPIP, Quebec only. A contractor pays a higher rate; the part above the
     employee rate is deducted from income, the rest earns a credit. */
  const qpipEarnings =
    inQuebec && data.qpip ? Math.min(income, data.qpip.maxInsurable) : 0;
  const qpipCreditable = qpipEarnings * (data.qpip?.employeeRate ?? 0);
  const qpip = selfEmployed
    ? qpipEarnings * (data.qpip?.selfEmployedRate ?? 0)
    : qpipCreditable;

  /* Deducted from income: the enhanced (additional) contributions, and for
     a contractor the employer's half of the base contribution too. The
     employee's half of the base earns a credit instead (CRA Schedule 8). */
  const pensionDeduction =
    shares * (firstAdditional + secondAdditional) + (selfEmployed ? base : 0);
  const deductions = pensionDeduction + (qpip - qpipCreditable);
  const taxable = Math.max(0, income - deductions);
  const creditable = base + ei + qpipCreditable;

  // Federal
  const federal = data.federal;
  const lowestFederal = federal.brackets[0]?.rate ?? 0;
  const federalBasic = incomeTested(federal.basicPersonalAmount, taxable);
  const employmentAmount = selfEmployed
    ? 0
    : Math.min(federal.canadaEmploymentAmount, income);
  const basicFederalTax = Math.max(
    0,
    calcBracketTax(taxable, federal.brackets) -
      lowestFederal * (federalBasic + employmentAmount + creditable),
  );
  const federalTax = inQuebec
    ? basicFederalTax * (1 - federal.quebecAbatement)
    : basicFederalTax;

  // Provincial or territorial
  const lowest = province.brackets[0]?.rate ?? 0;
  let regionalTaxable = taxable;
  let regionalTax: number;

  if (inQuebec) {
    /* Quebec's basic amount already stands in for QPP, EI and QPIP
       credits, so only the deductions and the basic amount apply. */
    const worker =
      province.workerDeduction && !selfEmployed
        ? Math.min(
            income * province.workerDeduction.rate,
            province.workerDeduction.max,
          )
        : 0;
    regionalTaxable = Math.max(0, taxable - worker);
    regionalTax = Math.max(
      0,
      calcBracketTax(regionalTaxable, province.brackets) -
        lowest * provincialBasicAmount(province, federalBasic, taxable),
    );
  } else {
    const basicCredit =
      lowest * provincialBasicAmount(province, federalBasic, taxable);
    const contributionCredit = lowest * (base + ei);
    const employmentCredit = province.canadaEmploymentCredit
      ? lowest * employmentAmount
      : 0;
    const supplemental = province.supplementalCredit
      ? Math.max(
          0,
          basicCredit +
            contributionCredit -
            province.supplementalCredit.threshold,
        ) * province.supplementalCredit.rate
      : 0;
    const basicTax = Math.max(
      0,
      calcBracketTax(taxable, province.brackets) -
        basicCredit -
        contributionCredit -
        employmentCredit -
        supplemental,
    );

    const surtax = (province.surtax ?? []).reduce(
      (sum, tier) => sum + Math.max(0, basicTax - tier.over) * tier.rate,
      0,
    );

    let reduction = 0;
    if (province.lowIncomeReduction) {
      const r = province.lowIncomeReduction;
      reduction = Math.min(
        basicTax,
        Math.max(0, r.amount - Math.max(0, taxable - r.threshold) * r.rate),
      );
    }
    if (province.taxReductionBasic !== undefined) {
      const beforeReduction = basicTax + surtax;
      reduction = Math.min(
        beforeReduction,
        Math.max(0, 2 * province.taxReductionBasic - beforeReduction),
      );
    }

    // Not reduced by the tax reduction above (T4127, Ontario)
    const premiumTier = [...(province.healthPremium ?? [])]
      .reverse()
      .find((tier) => taxable > tier.over);
    const healthPremium = premiumTier
      ? Math.min(
          premiumTier.max,
          premiumTier.base + (taxable - premiumTier.over) * premiumTier.rate,
        )
      : 0;

    regionalTax = Math.max(0, basicTax + surtax - reduction) + healthPremium;
  }

  const contributions = pension + ei + qpip;
  return finish(
    income,
    federalTax,
    regionalTax,
    contributions,
    selfEmployed,
    calcBracketTaxDetailed(taxable, federal.brackets),
    calcBracketTaxDetailed(regionalTaxable, province.brackets),
  );
}

/* --------------------------- United States ----------------------------- */

/** Resolves a deduction, exemption or credit that depends on income. */
function resolveAmount(amount: Amount | undefined, income: number): number {
  if (amount === undefined) return 0;
  if (typeof amount === "number") return amount;
  if (amount.zeroAbove !== undefined && income > amount.zeroAbove) return 0;

  let value = amount.amount;
  if (amount.byIncome) {
    const row = amount.byIncome.find(
      (r) => r.upTo === null || income <= r.upTo,
    );
    value = row?.amount ?? 0;
  }
  if (amount.phaseOut && income > amount.phaseOut.start) {
    let reduction = (income - amount.phaseOut.start) * amount.phaseOut.rate;
    const step = amount.phaseOut.roundReductionDownTo;
    if (step) reduction = Math.floor(reduction / step) * step;
    value -= reduction;
  }
  if (amount.stepDown && income > amount.stepDown.start) {
    const { start, width, perStep, floor } = amount.stepDown;
    const steps = Math.ceil((income - start) / width);
    value = Math.max(floor, value - steps * perStep);
  }
  return Math.max(0, value);
}

/** Looks an income up in a table that climbs in steps. */
function stepTable(segments: StepSegment[], income: number): number {
  const segment = segments.find(
    (s) => income > s.over && (s.upTo === null || income <= s.upTo),
  );
  if (!segment) return 0;
  if (!segment.width || !segment.perStep) return segment.base;
  return (
    segment.base +
    Math.ceil((income - segment.over) / segment.width) * segment.perStep
  );
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

interface StateInputs {
  /** Pay before anything is taken off. */
  gross: number;
  /** Federal adjusted gross income. */
  agi: number;
  federalStandardDeduction: number;
  federalIncomeTax: number;
  /** Social Security and Medicare, or self-employment tax, paid. */
  payrollTax: number;
  selfEmployed: boolean;
}

function calcState(
  state: UsState,
  inputs: StateInputs,
): { tax: number; brackets: BracketDetail[] } {
  if (state.brackets.length === 0) return { tax: 0, brackets: [] };

  // Ohio taxes a sole proprietor's profit as business income
  if (state.businessIncome && inputs.selfEmployed) {
    const taxable = Math.max(0, inputs.gross - state.businessIncome.deduction);
    const tax = taxable * state.businessIncome.rate;
    return {
      tax,
      brackets:
        taxable > 0
          ? [
              {
                rate: state.businessIncome.rate,
                min: state.businessIncome.deduction,
                max: null,
                taxableAmount: taxable,
                taxAmount: tax,
              },
            ]
          : [],
    };
  }

  const income = state.base === "gross" ? inputs.gross : inputs.agi;
  if (state.noTaxUpTo !== undefined && income <= state.noTaxUpTo) {
    return { tax: 0, brackets: [] };
  }

  let standardDeduction =
    state.standardDeduction === "federal"
      ? inputs.federalStandardDeduction
      : resolveAmount(state.standardDeduction, income);
  if (state.standardDeductionLimit && income > state.standardDeductionLimit.start) {
    const limit = state.standardDeductionLimit;
    const reduction =
      (Math.min(income, limit.secondStart) - limit.start) * limit.rate +
      Math.max(0, income - limit.secondStart) * limit.secondRate;
    standardDeduction -= Math.min(
      reduction,
      standardDeduction * limit.maxShare,
    );
  }

  let federalTaxDeduction = 0;
  if (state.federalTaxDeduction) {
    const pick = <T extends { upTo: number | null }>(rows: T[]) =>
      rows.find((r) => r.upTo === null || income <= r.upTo);
    const share = pick(state.federalTaxDeduction.share)?.share ?? 0;
    const cap = pick(state.federalTaxDeduction.cap)?.cap ?? null;
    federalTaxDeduction = inputs.federalIncomeTax * share;
    if (cap !== null) federalTaxDeduction = Math.min(federalTaxDeduction, cap);
  }

  const payrollDeduction =
    state.payrollTaxDeductionCap !== undefined
      ? Math.min(inputs.payrollTax, state.payrollTaxDeductionCap)
      : 0;

  const taxable = Math.max(
    0,
    income -
      standardDeduction -
      resolveAmount(state.personalExemption, income) -
      federalTaxDeduction -
      payrollDeduction,
  );

  const brackets = calcBracketTaxDetailed(taxable, state.brackets);
  let tax = brackets.reduce((sum, b) => sum + b.taxAmount, 0);

  if (state.cliff && taxable > state.cliff.over) tax += state.cliff.amount;

  if (state.bracketAdjustment && taxable > state.bracketAdjustment.start) {
    const a = state.bracketAdjustment;
    tax += a.amount * Math.min(1, (taxable - a.start) / a.range);
  }

  if (state.newYork) {
    const ny = state.newYork;
    const phase = (over: number) =>
      round4(Math.min(1, Math.max(0, (income - over) / ny.band)));
    if (income > ny.topAgiOver) {
      tax = taxable * ny.topRate;
    } else if (income > ny.start) {
      if (taxable <= ny.flatUpTo) {
        tax += Math.max(0, taxable * ny.flatRate - tax) * phase(ny.start);
      } else {
        const tier = ny.tiers.find(
          (t) => t.taxableUpTo === null || taxable <= t.taxableUpTo,
        );
        if (tier) {
          tax +=
            tier.recaptureBase + tier.incrementalBenefit * phase(tier.agiOver);
        }
      }
    }
  }

  if (state.connecticut) {
    const ct = state.connecticut;
    const share =
      ct.creditShare.find(
        (r) => income > r.over && (r.upTo === null || income <= r.upTo),
      )?.share ?? 0;
    tax =
      (tax + stepTable(ct.addBack, income) + stepTable(ct.recapture, income)) *
      (1 - share);
  }

  tax -= resolveAmount(state.personalCredit, income);

  if (state.taxpayerCredit) {
    const c = state.taxpayerCredit;
    tax -= Math.max(
      0,
      inputs.federalStandardDeduction * c.rate -
        Math.max(0, taxable - c.phaseOutBase) * c.phaseOutRate,
    );
  }

  if (state.taxCap && income <= state.taxCap.upTo) {
    tax = Math.min(tax, (income - state.taxCap.over) * state.taxCap.rate);
  }

  return { tax: Math.max(0, tax), brackets };
}

function calcUnitedStates(
  data: UsYear,
  state: UsState,
  income: number,
  selfEmployed: boolean,
): TaxResult {
  const p = data.payroll;

  /* Employees pay half of Social Security and Medicare. Contractors pay
     both halves as self-employment tax, on 92.35% of profit, and deduct
     half of it (not the extra 0.9%) before income tax. */
  const earnings = selfEmployed ? income * p.selfEmploymentShare : income;
  const halves = selfEmployed ? 2 : 1;
  const socialSecurity =
    Math.min(earnings, p.socialSecurityWageBase) *
    p.socialSecurityRate *
    halves;
  const medicare = earnings * p.medicareRate * halves;
  const additionalMedicare =
    Math.max(0, earnings - p.additionalMedicareThreshold) *
    p.additionalMedicareRate;
  const contributions = socialSecurity + medicare + additionalMedicare;

  const agi = selfEmployed ? income - (socialSecurity + medicare) / 2 : income;
  const taxable = Math.max(0, agi - data.federal.standardDeduction);
  const federalBrackets = calcBracketTaxDetailed(taxable, data.federal.brackets);
  const federalTax = federalBrackets.reduce((sum, b) => sum + b.taxAmount, 0);

  const regional = calcState(state, {
    gross: income,
    agi,
    federalStandardDeduction: data.federal.standardDeduction,
    federalIncomeTax: federalTax,
    payrollTax: contributions,
    selfEmployed,
  });

  return finish(
    income,
    federalTax,
    regional.tax,
    contributions,
    selfEmployed,
    federalBrackets,
    regional.brackets,
  );
}

/* ------------------------------ Entry points --------------------------- */

function finish(
  income: number,
  federal: number,
  provincialState: number,
  contributions: number,
  selfEmployed: boolean,
  federalBrackets: BracketDetail[],
  regionalBrackets: BracketDetail[],
): TaxResult {
  const total = federal + provincialState + contributions;
  return {
    breakdown: {
      federal,
      provincialState,
      selfEmployment: selfEmployed ? contributions : 0,
      payroll: selfEmployed ? 0 : contributions,
      total,
      effectiveRate: income > 0 ? total / income : 0,
    },
    federalBrackets,
    regionalBrackets,
  };
}

/**
  Everything the app shows about tax on one income. `taxYear` is the year
  asked for; a place without it gets its latest year (see resolveTaxYear).
*/
export function calcTax(
  country: Country,
  region: string,
  income: number,
  isSelfEmployed: boolean,
  taxYear?: number,
): TaxResult {
  const year = resolveTaxYear(country, region, taxYear);
  if (year === null || !(income > 0)) return NO_TAX;

  if (country === "CA") {
    const found = getCanada(year, region);
    return found
      ? calcCanada(
          found.data,
          found.province,
          region === "QC",
          income,
          isSelfEmployed,
        )
      : NO_TAX;
  }
  const found = getUnitedStates(year, region);
  return found
    ? calcUnitedStates(found.data, found.state, income, isSelfEmployed)
    : NO_TAX;
}

export function getTaxBreakdown(
  country: Country,
  region: string,
  income: number,
  isSelfEmployed: boolean,
  taxYear?: number,
): TaxBreakdown {
  return calcTax(country, region, income, isSelfEmployed, taxYear).breakdown;
}

/** Federal brackets, on income after the deductions that come before them. */
export function getFederalBracketDetails(
  country: Country,
  region: string,
  income: number,
  isSelfEmployed: boolean,
  taxYear?: number,
): BracketDetail[] {
  return calcTax(country, region, income, isSelfEmployed, taxYear)
    .federalBrackets;
}

/** Provincial or state brackets, on that jurisdiction's taxable income. */
export function getProvincialStateBracketDetails(
  country: Country,
  region: string,
  income: number,
  isSelfEmployed: boolean,
  taxYear?: number,
): BracketDetail[] {
  return calcTax(country, region, income, isSelfEmployed, taxYear)
    .regionalBrackets;
}

/** Whether a place taxes wages at all (false for Texas, Florida and so on). */
export function hasRegionalIncomeTax(
  country: Country,
  region: string,
  taxYear?: number,
): boolean {
  const year = resolveTaxYear(country, region, taxYear);
  if (year === null) return false;
  if (country === "CA") return getCanada(year, region) !== null;
  return (getUnitedStates(year, region)?.state.brackets.length ?? 0) > 0;
}

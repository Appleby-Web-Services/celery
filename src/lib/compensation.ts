import type { CalculatorState, Currency } from "@/types";
import { getCountry } from "@/data/holidays-2026";
import {
  calcBillableHours,
  calcGrossAnnual,
  calcNetAnnual,
} from "@/lib/calculate";
import {
  getTaxBreakdown,
  getFederalBracketDetails,
  getProvincialStateBracketDetails,
  type TaxBreakdown,
  type BracketDetail,
} from "@/lib/tax";

/*
  The one place compensation is worked out.

  The calculator and the Compare view used to do this separately: the
  calculator re-ran tax on the home-currency amount whenever pay currency and
  tax residence differed, Compare did not, and the two showed different
  take-home for the same scenario. Both now call the functions below.
*/

export interface CalculationResult {
  billableHours: number;
  grossAnnual: number;
  netAnnual: number;
  grossBaseAnnual: number;
  netBaseAnnual: number;
  grossTaxableAnnual: number;
  grossCashAnnual: number;
  extrasCashTaxable: number;
  extrasCashNonTaxable: number;
  extrasNonCash: number;
  netCashAnnual: number;
  totalCompAnnual: number;
  equityAnnualized: number;
  extrasTax: number;
  taxBreakdownBase: TaxBreakdown;
  taxBreakdown: TaxBreakdown;
  federalBrackets: BracketDetail[];
  provincialStateBrackets: BracketDetail[];
  // For reverse calculation mode
  calculatedHourlyRate: number;
  // Effective hourly rate range (for retainer mode)
  effectiveHourlyMin: number;
  effectiveHourlyMax: number;
}

/** Compensation in the pay currency, taxed as if that were the home currency. */
export function calculateCompensation(
  state: CalculatorState,
): CalculationResult {
  // Calculate billable hours
  // If fixed monthly hours is enabled, use that × 12
  // If unlimited PTO, time off doesn't reduce billable hours (paid time off)
  const billableHours = state.useFixedMonthlyHours
    ? (state.fixedMonthlyHours || 160) * 12
    : calcBillableHours(
        52,
        state.daysPerWeek,
        state.hoursPerDay,
        state.unlimitedPTO ? 0 : state.holidaysPerYear,
        state.unlimitedPTO ? 0 : state.ptoDays,
        state.unlimitedPTO ? 0 : state.sickDays,
      );

  let grossAnnual: number;
  let calculatedHourlyRate: number;
  let effectiveHourlyMin = 0;
  let effectiveHourlyMax = 0;

  // Handle different employment types
  if (state.employmentType === "contractor-retainer") {
    // Retainer mode: monthly retainer × 12
    grossAnnual = state.monthlyRetainer * 12;
    // Calculate effective hourly rate range
    const monthlyHoursMin = state.expectedHoursMin || 1;
    const monthlyHoursMax = state.expectedHoursMax || monthlyHoursMin;
    effectiveHourlyMin = state.monthlyRetainer / monthlyHoursMax;
    effectiveHourlyMax = state.monthlyRetainer / monthlyHoursMin;
    calculatedHourlyRate = (effectiveHourlyMin + effectiveHourlyMax) / 2;
  } else if (
    state.employmentType === "employee-salary" ||
    state.calculationMode === "salaryToHourly"
  ) {
    // Salary mode: target salary → hourly rate
    grossAnnual = state.targetSalary;
    calculatedHourlyRate = billableHours > 0 ? grossAnnual / billableHours : 0;
    effectiveHourlyMin = calculatedHourlyRate;
    effectiveHourlyMax = calculatedHourlyRate;
  } else {
    // Hourly mode: hourly rate → salary
    grossAnnual = calcGrossAnnual(state.hourlyRate, billableHours);
    calculatedHourlyRate = state.hourlyRate;
    effectiveHourlyMin = state.hourlyRate;
    effectiveHourlyMax = state.hourlyRate;
  }

  // Calculate standard tax breakdown
  const taxBreakdownBase = getTaxBreakdown(
    state.country,
    state.region,
    grossAnnual,
    state.isSelfEmployed,
    state.taxYear,
  );

  // Get detailed bracket breakdowns
  const federalBrackets = getFederalBracketDetails(
    state.country,
    state.region,
    grossAnnual,
    state.isSelfEmployed,
    state.taxYear,
  );
  const provincialStateBrackets = getProvincialStateBracketDetails(
    state.country,
    state.region,
    grossAnnual,
    state.isSelfEmployed,
    state.taxYear,
  );

  const netBaseAnnual = calcNetAnnual(grossAnnual, taxBreakdownBase.total);

  // Extras handling
  const signOnYears = Math.max(1, state.signOnYears || 1);
  const signOnAnnualized = state.signOnBonus / signOnYears;

  const equityAnnualized =
    state.equityMode === "annual"
      ? state.equityAnnualValue
      : state.equityVestYears > 0
        ? state.equityGrantValue / state.equityVestYears
        : 0;

  const extrasTaxTreatment = state.extrasTaxTreatment;
  const extraAmounts = {
    bonus: state.annualBonus,
    signOn: signOnAnnualized,
    stipend: state.stipendAnnual,
    match: state.employerMatchAnnual,
  };

  const extrasCashTaxable =
    (extrasTaxTreatment.bonus === "taxable" ? extraAmounts.bonus : 0) +
    (extrasTaxTreatment.signOn === "taxable" ? extraAmounts.signOn : 0) +
    (extrasTaxTreatment.stipend === "taxable" ? extraAmounts.stipend : 0) +
    (extrasTaxTreatment.match === "taxable" ? extraAmounts.match : 0);

  const extrasCashNonTaxable =
    (extrasTaxTreatment.bonus === "nonTaxable" ? extraAmounts.bonus : 0) +
    (extrasTaxTreatment.signOn === "nonTaxable" ? extraAmounts.signOn : 0) +
    (extrasTaxTreatment.stipend === "nonTaxable" ? extraAmounts.stipend : 0) +
    (extrasTaxTreatment.match === "nonTaxable" ? extraAmounts.match : 0);

  const extrasNonCash =
    (extrasTaxTreatment.bonus === "nonCash" ? extraAmounts.bonus : 0) +
    (extrasTaxTreatment.signOn === "nonCash" ? extraAmounts.signOn : 0) +
    (extrasTaxTreatment.stipend === "nonCash" ? extraAmounts.stipend : 0) +
    (extrasTaxTreatment.match === "nonCash" ? extraAmounts.match : 0) +
    equityAnnualized;

  const grossTaxableAnnual = grossAnnual + extrasCashTaxable;
  const taxBreakdownWithExtras = getTaxBreakdown(
    state.country,
    state.region,
    grossTaxableAnnual,
    state.isSelfEmployed,
    state.taxYear,
  );
  const extrasTax = Math.max(
    0,
    taxBreakdownWithExtras.total - taxBreakdownBase.total,
  );

  const grossCashAnnual =
    grossAnnual + extrasCashTaxable + extrasCashNonTaxable;
  const netCashAnnual =
    netBaseAnnual + extrasCashTaxable + extrasCashNonTaxable - extrasTax;
  const totalCompAnnual = netCashAnnual + extrasNonCash;

  // Sanitize all numeric values to prevent NaN from propagating to UI
  const safe = (n: number) => (Number.isFinite(n) ? n : 0);

  return {
    billableHours: safe(billableHours),
    grossAnnual: safe(grossAnnual),
    netAnnual: safe(netBaseAnnual),
    grossBaseAnnual: safe(grossAnnual),
    netBaseAnnual: safe(netBaseAnnual),
    grossTaxableAnnual: safe(grossTaxableAnnual),
    grossCashAnnual: safe(grossCashAnnual),
    extrasCashTaxable: safe(extrasCashTaxable),
    extrasCashNonTaxable: safe(extrasCashNonTaxable),
    extrasNonCash: safe(extrasNonCash),
    netCashAnnual: safe(netCashAnnual),
    totalCompAnnual: safe(totalCompAnnual),
    equityAnnualized: safe(equityAnnualized),
    extrasTax: safe(extrasTax),
    taxBreakdownBase,
    taxBreakdown: taxBreakdownBase,
    federalBrackets,
    provincialStateBrackets,
    calculatedHourlyRate: safe(calculatedHourlyRate),
    effectiveHourlyMin: safe(effectiveHourlyMin),
    effectiveHourlyMax: safe(effectiveHourlyMax),
  };
}

/** Converts an amount between currencies at the mid-market rate. */
export type ConvertCurrency = (
  amount: number,
  from: Currency,
  to: Currency,
) => number;

export interface TakeHomeResult {
  /** Currency of the tax residence; taxes are owed, and results shown, in it. */
  homeCurrency: Currency;
  currenciesDiffer: boolean;
  grossInHomeCurrency: number;
  /** Tax on base income, computed on the home-currency amount. */
  taxBreakdown: TaxBreakdown;
  federalBrackets: BracketDetail[];
  provincialStateBrackets: BracketDetail[];
  netBaseInHomeCurrency: number;
  netBaseInJobCurrency: number;
  /** Net cash including cash extras, in home currency. */
  netCash: number;
  /** Net cash plus non-cash extras (equity etc.), in home currency. */
  totalComp: number;
  extrasTaxInHomeCurrency: number;
  /** Fee lost to the conversion margin, in the pay currency. */
  conversionFeeAmount: number;
  /** Net cash per billable hour, in home currency. */
  effectiveHourly: number;
}

/**
 * Home currency for a scenario: that of the country where tax is paid.
 *
 * "Other" has no country record and no tax, so there is nothing to convert
 * into: the home currency is the one the user picked. It used to fall back to
 * CAD, which showed a EUR scenario converted to Canadian dollars.
 */
export function getHomeCurrency(state: CalculatorState): Currency {
  return getCountry(state.country)?.currency ?? state.currency;
}

/**
 * Take-home pay in the home currency.
 *
 * Tax is owed where you live, on what your pay is worth there, so when the
 * pay currency differs the gross is converted first and tax is run on the
 * converted amount.
 */
export function calculateTakeHome(
  state: CalculatorState,
  calculation: CalculationResult,
  convert: ConvertCurrency,
): TakeHomeResult {
  const homeCurrency = getHomeCurrency(state);
  const currenciesDiffer = state.currency !== homeCurrency;
  const toHome = (amount: number) =>
    currenciesDiffer ? convert(amount, state.currency, homeCurrency) : amount;

  const grossInHomeCurrency = toHome(calculation.grossBaseAnnual);

  const taxBreakdown = currenciesDiffer
    ? getTaxBreakdown(
        state.country,
        state.region,
        grossInHomeCurrency,
        state.isSelfEmployed,
        state.taxYear,
      )
    : calculation.taxBreakdown;

  const federalBrackets = currenciesDiffer
    ? getFederalBracketDetails(
        state.country,
        state.region,
        grossInHomeCurrency,
        state.isSelfEmployed,
        state.taxYear,
      )
    : calculation.federalBrackets;

  const provincialStateBrackets = currenciesDiffer
    ? getProvincialStateBracketDetails(
        state.country,
        state.region,
        grossInHomeCurrency,
        state.isSelfEmployed,
        state.taxYear,
      )
    : calculation.provincialStateBrackets;

  const netBaseInHomeCurrency = calcNetAnnual(
    grossInHomeCurrency,
    taxBreakdown.total,
  );

  const netBaseInJobCurrency = currenciesDiffer
    ? convert(netBaseInHomeCurrency, homeCurrency, state.currency)
    : calculation.netBaseAnnual;

  // Extras-aware tax, again on home-currency amounts
  const taxBreakdownWithExtras = getTaxBreakdown(
    state.country,
    state.region,
    toHome(calculation.grossTaxableAnnual),
    state.isSelfEmployed,
    state.taxYear,
  );

  const netCash = currenciesDiffer
    ? calcNetAnnual(
        toHome(calculation.grossCashAnnual),
        taxBreakdownWithExtras.total,
      )
    : calculation.netCashAnnual;

  const totalComp = netCash + toHome(calculation.extrasNonCash);

  const extrasTaxInHomeCurrency = Math.max(
    0,
    taxBreakdownWithExtras.total - taxBreakdown.total,
  );

  const conversionFeeAmount = netBaseInJobCurrency * (state.traderMargin / 100);

  const effectiveHourly =
    calculation.billableHours > 0 ? netCash / calculation.billableHours : 0;

  const safe = (n: number) => (Number.isFinite(n) ? n : 0);

  return {
    homeCurrency,
    currenciesDiffer,
    grossInHomeCurrency: safe(grossInHomeCurrency),
    taxBreakdown,
    federalBrackets,
    provincialStateBrackets,
    netBaseInHomeCurrency: safe(netBaseInHomeCurrency),
    netBaseInJobCurrency: safe(netBaseInJobCurrency),
    netCash: safe(netCash),
    totalComp: safe(totalComp),
    extrasTaxInHomeCurrency: safe(extrasTaxInHomeCurrency),
    conversionFeeAmount: safe(conversionFeeAmount),
    effectiveHourly: safe(effectiveHourly),
  };
}

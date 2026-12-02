import type { CalculatorState, Currency, EmploymentType } from "@/types";
import { getCountry, getRegion } from "@/data/holidays-2026";
import { approximateNote, resolveTaxYear } from "@/data/tax";
import { formatCurrency, formatPercent } from "@/lib/calculate";
import type {
  CalculationResult,
  ConvertCurrency,
  TakeHomeResult,
} from "@/lib/compensation";
import { hasRegionalIncomeTax, type BracketDetail } from "@/lib/tax";

/*
  The pay stub as data.

  The on-page stub and the copied image are two drawings of the same slip, so
  both are built from this one model: what the rows are, what they are called
  and how each figure is written. Nothing here calculates pay or tax; every
  number comes from calculateCompensation and calculateTakeHome.
*/

/** Employment types as a person would say them, not as the enum spells them. */
export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  "contractor-hourly": "Contractor, hourly",
  "contractor-retainer": "Contractor, retainer",
  "employee-hourly": "Employee, hourly",
  "employee-salary": "Employee, salaried",
};

export interface StubRow {
  label: string;
  amount: string;
}

export interface StubBracketGroup {
  heading: string;
  rows: StubRow[];
}

export interface StubModel {
  kind: string;
  /** What was entered: "$85/hr", "$165,000/yr", "$10,000/mo". */
  rate: string;
  place: string;
  /** The tax year the figures use; null where no tax is modelled. */
  year: number | null;
  /** Why this place's tax figures are approximate, or null when they are
      verified against the official tables. */
  approximate: string | null;
  payCurrency: Currency;
  homeCurrency: Currency;
  currenciesDiffer: boolean;
  /** False outside the US and Canada, where no tax is modelled. */
  taxed: boolean;
  /** Gross in the pay currency, then in the home currency. */
  grossPay: number;
  gross: number;
  deductions: StubRow[];
  brackets: StubBracketGroup[];
  totalTax: StubRow | null;
  conversionFee: StubRow | null;
  /** Take-home in the home currency, then in the pay currency. */
  net: number;
  netPay: number;
  extras: StubRow[];
  totals: StubRow[];
  periods: StubRow[];
}

const plain = (amount: number, currency: Currency) =>
  formatCurrency(amount, currency, { showCode: false });

const minus = (amount: number, currency: Currency) =>
  `−${plain(amount, currency)}`;

/** The pay as entered, in the pay currency: "$85/hr", "$165,000/yr". */
export function rateLabel(state: CalculatorState): string {
  if (state.employmentType === "contractor-retainer") {
    return `${plain(state.monthlyRetainer, state.currency)}/mo`;
  }
  if (
    state.employmentType === "employee-salary" ||
    state.calculationMode === "salaryToHourly"
  ) {
    return `${plain(state.targetSalary, state.currency)}/yr`;
  }
  /* An hourly rate keeps its cents: $62.50/hr printed as "$63/hr" would
     name a rate nobody typed. Whole rates still print without decimals. */
  const whole = Number.isInteger(state.hourlyRate);
  const symbol = plain(0, state.currency).replace("0", "");
  const rate = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(state.hourlyRate);
  return `${symbol}${rate}/hr`;
}

/**
 * The name a scenario gets until the user types one: the pay as entered and
 * where it is taxed, "$85/hr in California". Outside the US and Canada there
 * is no region, so the name is the rate alone. Null while the rate is empty,
 * so a half-typed figure never renames a tab to "$0/hr".
 */
export function scenarioAutoName(state: CalculatorState): string | null {
  const entered =
    state.employmentType === "contractor-retainer"
      ? state.monthlyRetainer
      : state.employmentType === "employee-salary" ||
          state.calculationMode === "salaryToHourly"
        ? state.targetSalary
        : state.hourlyRate;
  if (!(entered > 0)) return null;
  const region = getRegion(state.country, state.region)?.name;
  const rate = rateLabel(state);
  return region ? `${rate} in ${region}` : rate;
}

function placeLabel(state: CalculatorState): string {
  const country = getCountry(state.country);
  if (!country) return "Outside the US and Canada";
  const region = getRegion(state.country, state.region);
  return region ? `${region.name}, ${country.name}` : country.name;
}

function bracketRows(
  brackets: BracketDetail[],
  currency: Currency,
  digits: number,
): StubRow[] {
  return brackets.map((b) => ({
    label: `${(b.rate * 100).toFixed(digits)}% on ${plain(b.taxableAmount, currency)}`,
    amount: plain(b.taxAmount, currency),
  }));
}

export function buildStub(
  state: CalculatorState,
  calculation: CalculationResult,
  takeHome: TakeHomeResult,
  convert: ConvertCurrency,
): StubModel {
  const { homeCurrency, currenciesDiffer, taxBreakdown: tax } = takeHome;
  const taxed = state.country !== "OTHER";
  const inCanada = state.country === "CA";
  const regionName =
    getRegion(state.country, state.region)?.name ??
    (inCanada ? "Provincial" : "State");

  const year = resolveTaxYear(state.country, state.region, state.taxYear);
  const inQuebec = inCanada && state.region === "QC";

  const deductions: StubRow[] = [];
  const brackets: StubBracketGroup[] = [];
  if (taxed) {
    deductions.push({
      label: "Federal income tax",
      amount: minus(tax.federal, homeCurrency),
    });
    deductions.push({
      label: `${regionName} income tax`,
      amount: hasRegionalIncomeTax(state.country, state.region, state.taxYear)
        ? minus(tax.provincialState, homeCurrency)
        : "none",
    });
    deductions.push(
      state.isSelfEmployed
        ? {
            label: inQuebec
              ? "QPP, both halves, and QPIP"
              : inCanada
                ? "CPP, both halves"
                : "Self-employment tax",
            amount: minus(tax.selfEmployment, homeCurrency),
          }
        : {
            label: inQuebec
              ? "QPP, QPIP and EI"
              : inCanada
                ? "CPP and EI"
                : "Social Security and Medicare",
            amount: minus(tax.payroll, homeCurrency),
          },
    );

    if (takeHome.federalBrackets.length > 0) {
      brackets.push({
        heading: inCanada
          ? "Federal brackets, before credits"
          : "Federal brackets, after the standard deduction",
        rows: bracketRows(takeHome.federalBrackets, homeCurrency, 1),
      });
    }
    if (takeHome.provincialStateBrackets.length > 0) {
      brackets.push({
        heading: inCanada
          ? `${regionName} brackets, before credits`
          : `${regionName} brackets, after deductions`,
        rows: bracketRows(takeHome.provincialStateBrackets, homeCurrency, 2),
      });
    }
  }

  // Extras are entered in the pay currency and shown in the home currency
  const toHome = (amount: number) =>
    currenciesDiffer ? convert(amount, state.currency, homeCurrency) : amount;
  const signOnYears = Math.max(1, state.signOnYears || 1);
  const extra = (label: string, amount: number): StubRow[] =>
    amount > 0 ? [{ label, amount: plain(toHome(amount), homeCurrency) }] : [];

  const hasExtras =
    calculation.extrasCashTaxable +
      calculation.extrasCashNonTaxable +
      calculation.extrasNonCash >
    0;

  const extras = hasExtras
    ? [
        ...extra("Bonus", state.annualBonus),
        ...extra(
          `Sign-on, spread over ${signOnYears} ${signOnYears === 1 ? "year" : "years"}`,
          state.signOnBonus / signOnYears,
        ),
        ...extra("Stipend", state.stipendAnnual),
        ...extra("Employer match", state.employerMatchAnnual),
        ...extra("Equity, per year", calculation.equityAnnualized),
        ...(takeHome.extrasTaxInHomeCurrency > 0
          ? [
              {
                label: "Tax on extras",
                amount: minus(takeHome.extrasTaxInHomeCurrency, homeCurrency),
              },
            ]
          : []),
      ]
    : [];

  const totals = hasExtras
    ? [
        {
          label: "Take-home with cash extras",
          amount: plain(takeHome.netCash, homeCurrency),
        },
        {
          label: "Total, counting equity",
          amount: plain(takeHome.totalComp, homeCurrency),
        },
      ]
    : [];

  /* Per-period take-home. Daily divides by the days actually worked. */
  const net = takeHome.netBaseInHomeCurrency;
  const workedDays =
    state.hoursPerDay > 0 ? calculation.billableHours / state.hoursPerDay : 0;
  const periods: StubRow[] = [
    { label: "Monthly", amount: plain(net / 12, homeCurrency) },
    { label: "Bi-weekly", amount: plain(net / 26, homeCurrency) },
    { label: "Weekly", amount: plain(net / 52, homeCurrency) },
    {
      label: "Daily",
      amount: plain(workedDays > 0 ? net / workedDays : 0, homeCurrency),
    },
  ];

  return {
    kind: EMPLOYMENT_LABELS[state.employmentType],
    rate: rateLabel(state),
    place: placeLabel(state),
    year,
    approximate:
      approximateNote(state.country, state.region, year, state.isSelfEmployed)
        ?.reason ?? null,
    payCurrency: state.currency,
    homeCurrency,
    currenciesDiffer,
    taxed,
    grossPay: calculation.grossBaseAnnual,
    gross: takeHome.grossInHomeCurrency,
    deductions,
    brackets,
    totalTax: taxed
      ? {
          label: `Total tax, ${formatPercent(tax.effectiveRate)} of pay`,
          amount: minus(tax.total, homeCurrency),
        }
      : null,
    conversionFee:
      currenciesDiffer && state.traderMargin > 0
        ? {
            label: `Conversion fee, ${state.traderMargin}%`,
            amount: `${minus(takeHome.conversionFeeAmount, state.currency)} ${state.currency}`,
          }
        : null,
    net,
    netPay: takeHome.netBaseInJobCurrency,
    extras,
    totals,
    periods,
  };
}

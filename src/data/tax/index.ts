import { taxYear2026 } from "./2026";
import { taxYear2027 } from "./2027";
import type {
  Approximate,
  CaProvince,
  CaYear,
  TaxCountry,
  TaxYear,
  UsState,
  UsYear,
} from "./types";

export type * from "./types";

/*
  The one way into the tax data. Nothing outside this folder imports a year
  file directly, so adding a year is: write `<year>.ts`, add it to YEARS,
  add its entries to sources.json.

  Coverage is per jurisdiction. A year file lists only the places whose
  figures were officially published when it was written, so "which year"
  is always asked together with "for where".
*/

const YEARS: readonly TaxYear[] = [taxYear2026, taxYear2027];

/** Every year with any data, oldest first. */
export const TAX_YEARS: readonly number[] = YEARS.map((y) => y.year);

function regionsOf(
  data: TaxYear,
  country: TaxCountry,
): Record<string, CaProvince | UsState> | undefined {
  return country === "CA" ? data.CA?.provinces : data.US?.states;
}

/** Years that have verified data for this place, oldest first. */
export function availableTaxYears(
  country: TaxCountry,
  region: string,
): number[] {
  return YEARS.filter((data) => regionsOf(data, country)?.[region]).map(
    (data) => data.year,
  );
}

/**
  The year to calculate with: the one asked for if this place has it,
  otherwise the latest year it does have. Null where no tax is modelled.
*/
export function resolveTaxYear(
  country: TaxCountry | "OTHER",
  region: string,
  preferred?: number,
): number | null {
  if (country === "OTHER") return null;
  const years = availableTaxYears(country, region);
  if (preferred !== undefined && years.includes(preferred)) return preferred;
  return years[years.length - 1] ?? null;
}

function yearData(year: number): TaxYear | undefined {
  return YEARS.find((data) => data.year === year);
}

export function getCanada(
  year: number,
  region: string,
): { data: CaYear; province: CaProvince } | null {
  const data = yearData(year)?.CA;
  const province = data?.provinces[region];
  return data && province ? { data, province } : null;
}

export function getUnitedStates(
  year: number,
  region: string,
): { data: UsYear; state: UsState } | null {
  const data = yearData(year)?.US;
  const state = data?.states[region];
  return data && state ? { data, state } : null;
}

/** The federal standard deduction for a year, for copy that quotes it. */
export function usStandardDeduction(year: number): number | null {
  return yearData(year)?.US?.federal.standardDeduction ?? null;
}

/** Every jurisdiction code a year covers. */
export function jurisdictionsIn(year: number, country: TaxCountry): string[] {
  const data = yearData(year);
  return data ? Object.keys(regionsOf(data, country) ?? {}) : [];
}

/**
  Why a place's figures are approximate, or null when they are verified.
  Some notes apply only to contractors.
*/
export function approximateNote(
  country: TaxCountry | "OTHER",
  region: string,
  year: number | null,
  isSelfEmployed: boolean,
): Approximate | null {
  if (country === "OTHER" || year === null) return null;
  const data = yearData(year);
  const note = data ? regionsOf(data, country)?.[region]?.approximate : null;
  if (!note) return null;
  if (note.scope === "selfEmployed" && !isSelfEmployed) return null;
  return note;
}

/** "2026" or "2026 and 2027", for copy that describes the whole app. */
export function taxYearsLabel(): string {
  const years = TAX_YEARS.map(String);
  const last = years[years.length - 1] ?? "";
  return years.length < 2 ? last : `${years.slice(0, -1).join(", ")} and ${last}`;
}

/** Places whose latest figures are approximate for everyone, by code. */
export function approximatePlaces(country: TaxCountry): string[] {
  const codes = new Set(
    YEARS.flatMap((data) => Object.keys(regionsOf(data, country) ?? {})),
  );
  return [...codes].filter(
    (code) =>
      approximateNote(country, code, resolveTaxYear(country, code), false) !==
      null,
  );
}

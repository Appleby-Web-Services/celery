import { describe, it, expect } from "vitest";
import { countries } from "@/data/holidays-2026";
import {
  TAX_YEARS,
  availableTaxYears,
  getCanada,
  getUnitedStates,
  jurisdictionsIn,
  resolveTaxYear,
  taxYearsLabel,
  type TaxBracket,
  type TaxCountry,
} from "./index";
import sourcesFile from "./sources.json";
import llmsText from "../../../public/llms.txt?raw";

interface SourceRef {
  id: string;
  taken: string;
}
interface Provenance {
  accessed: string;
  sources: Record<
    string,
    { title: string; url: string; published: string; accessed: string }
  >;
  jurisdictions: Record<
    string,
    Record<string, Record<string, { sources: SourceRef[]; note?: string }>>
  >;
}
const provenance = sourcesFile as unknown as Provenance;

const COUNTRIES: TaxCountry[] = ["CA", "US"];

function regionCodes(country: TaxCountry): string[] {
  return (
    countries.find((c) => c.code === country)?.regions.map((r) => r.code) ?? []
  );
}

function bracketsOf(
  country: TaxCountry,
  year: number,
  region: string,
): { federal: TaxBracket[]; regional: TaxBracket[]; approximate: boolean } {
  if (country === "CA") {
    const found = getCanada(year, region);
    if (!found) throw new Error(`no data for ${region} ${year}`);
    return {
      federal: found.data.federal.brackets,
      regional: found.province.brackets,
      approximate:
        found.province.approximate !== undefined &&
        found.province.approximate.scope === undefined,
    };
  }
  const found = getUnitedStates(year, region);
  if (!found) throw new Error(`no data for ${region} ${year}`);
  return {
    federal: found.data.federal.brackets,
    regional: found.state.brackets,
    approximate: found.state.approximate !== undefined,
  };
}

function expectWellFormed(brackets: TaxBracket[], label: string) {
  brackets.forEach((bracket, i) => {
    expect(bracket.rate, `${label} rate`).toBeGreaterThanOrEqual(0);
    expect(bracket.rate, `${label} rate`).toBeLessThan(0.4);
    if (i === 0) expect(bracket.min, `${label} starts at 0`).toBe(0);
    const next = brackets[i + 1];
    if (next) {
      expect(bracket.max, `${label} bracket ${i} joins the next`).toBe(
        next.min,
      );
      expect(next.min, `${label} ascending`).toBeGreaterThan(bracket.min);
    } else {
      expect(bracket.max, `${label} top bracket is open`).toBeNull();
    }
  });
}

describe("tax data", () => {
  it("has every province, territory, state and DC in the first year", () => {
    const first = TAX_YEARS[0] ?? 0;
    for (const country of COUNTRIES) {
      expect(jurisdictionsIn(first, country).sort()).toEqual(
        regionCodes(country).sort(),
      );
    }
  });

  it("gives every place in the menus at least one year of data", () => {
    for (const country of COUNTRIES) {
      for (const region of regionCodes(country)) {
        expect(
          availableTaxYears(country, region).length,
          `${country}-${region}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("lists no jurisdiction the menus do not have", () => {
    for (const year of TAX_YEARS) {
      for (const country of COUNTRIES) {
        for (const code of jurisdictionsIn(year, country)) {
          expect(regionCodes(country), `${year} ${country}`).toContain(code);
        }
      }
    }
  });

  it("has well-formed brackets everywhere, every year", () => {
    for (const year of TAX_YEARS) {
      for (const country of COUNTRIES) {
        for (const region of jurisdictionsIn(year, country)) {
          const { federal, regional } = bracketsOf(country, year, region);
          expectWellFormed(federal, `${year} ${country} federal`);
          expectWellFormed(regional, `${year} ${country}-${region}`);
        }
      }
    }
  });

  it("names a primary source for every jurisdiction that is not approximate", () => {
    for (const year of TAX_YEARS) {
      for (const country of COUNTRIES) {
        const entries = provenance.jurisdictions[String(year)]?.[country] ?? {};
        const codes = jurisdictionsIn(year, country);
        if (codes.length > 0) {
          expect(
            entries.federal?.sources.length,
            `${year} ${country} federal`,
          ).toBeGreaterThan(0);
        }
        for (const region of codes) {
          if (bracketsOf(country, year, region).approximate) continue;
          expect(
            entries[region]?.sources.length ?? 0,
            `${year} ${country}-${region} needs a sources.json entry`,
          ).toBeGreaterThan(0);
        }
      }
    }
  });

  it("only cites documents that are described, with a URL and an access date", () => {
    for (const byCountry of Object.values(provenance.jurisdictions)) {
      for (const entries of Object.values(byCountry)) {
        for (const [code, entry] of Object.entries(entries)) {
          for (const ref of entry.sources) {
            const source = provenance.sources[ref.id];
            expect(source, `${code} cites ${ref.id}`).toBeDefined();
            expect(source?.url).toMatch(/^https:\/\//);
            expect(source?.accessed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(ref.taken.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("has no sources entry for a jurisdiction and year with no data", () => {
    for (const [year, byCountry] of Object.entries(provenance.jurisdictions)) {
      for (const country of COUNTRIES) {
        const known = [...jurisdictionsIn(Number(year), country), "federal"];
        for (const code of Object.keys(byCountry[country] ?? {})) {
          expect(known, `${year} ${country}`).toContain(code);
        }
      }
    }
  });
});

describe("resolveTaxYear", () => {
  it("defaults to the latest year a place has", () => {
    expect(resolveTaxYear("CA", "ON")).toBe(2027);
    expect(resolveTaxYear("US", "TX")).toBe(2027);
    // Not published for 2027 when the data was gathered
    expect(resolveTaxYear("CA", "QC")).toBe(2026);
    expect(resolveTaxYear("US", "CA")).toBe(2026);
  });

  it("honours a year the place has and falls back from one it lacks", () => {
    expect(resolveTaxYear("CA", "ON", 2026)).toBe(2026);
    expect(resolveTaxYear("US", "CA", 2027)).toBe(2026);
    expect(resolveTaxYear("CA", "ON", 1999)).toBe(2027);
  });

  it("has no year outside the US and Canada", () => {
    expect(resolveTaxYear("OTHER", "")).toBeNull();
  });
});

describe("static copy", () => {
  it("names the years the data holds in llms.txt", () => {
    // index.html takes the same label at build time; llms.txt is by hand
    expect(llmsText).toContain(
      `tax years ${taxYearsLabel()}`,
    );
  });
});

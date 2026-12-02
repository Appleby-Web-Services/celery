import { useMemo } from "react";
import { useExchangeRate } from "@/hooks/useExchangeRate";
import { formatCurrency } from "@/lib/calculate";
import { calculateCompensation, calculateTakeHome } from "@/lib/compensation";
import { EMPLOYMENT_LABELS, rateLabel } from "@/lib/stub";
import type { Currency, SavedScenario } from "@/types";

interface CompareViewProps {
  scenarios: SavedScenario[];
}

interface Column {
  id: string;
  name: string;
  /** Pay currency differs from the home currency, so rates were applied. */
  converted: boolean;
  currency: Currency;
  kind: string;
  rate: string;
  net: number;
  gross: number;
  netCash: number;
  totalComp: number;
  effectiveHourly: number;
  hours: number;
  taxRate: number | null;
}

interface Metric {
  key: string;
  label: string;
  testId?: string;
  value: (c: Column) => number | null;
  format: (n: number, c: Column, showCode: boolean) => string;
  /** How a difference between two columns is written. */
  delta: (n: number, currency: Currency) => string;
  strong?: boolean;
}

const money = (n: number, c: Column, showCode: boolean) =>
  formatCurrency(n, c.currency, { showCode });
const signed = (n: number, body: string) =>
  n === 0 ? "same" : `${n > 0 ? "+" : "−"}${body}`;
const moneyDelta = (n: number, currency: Currency) =>
  signed(n, formatCurrency(Math.abs(n), currency, { showCode: false }));

const METRICS: Metric[] = [
  {
    key: "net",
    label: "Take-home pay",
    testId: "compare-net",
    value: (c) => c.net,
    format: money,
    delta: moneyDelta,
    strong: true,
  },
  {
    key: "gross",
    label: "Gross pay",
    testId: "compare-gross",
    value: (c) => c.gross,
    format: money,
    delta: moneyDelta,
  },
  {
    key: "tax",
    label: "Tax, share of pay",
    value: (c) => c.taxRate,
    format: (n) => `${(n * 100).toFixed(1)}%`,
    delta: (n) => signed(n, `${Math.abs(n * 100).toFixed(1)} pts`),
  },
  {
    key: "cash",
    label: "With cash extras",
    value: (c) => c.netCash,
    format: money,
    delta: moneyDelta,
  },
  {
    key: "total",
    label: "Counting equity",
    value: (c) => c.totalComp,
    format: money,
    delta: moneyDelta,
  },
  {
    key: "hourly",
    label: "Per hour worked",
    value: (c) => c.effectiveHourly,
    format: (n, c, showCode) => `${money(n, c, showCode)}/hr`,
    delta: (n, currency) => `${moneyDelta(n, currency)}${n === 0 ? "" : "/hr"}`,
  },
  {
    key: "hours",
    label: "Hours a year",
    value: (c) => c.hours,
    format: (n) => n.toLocaleString("en-US"),
    delta: (n) => signed(n, Math.abs(n).toLocaleString("en-US")),
  },
];

/** One line that says which scenario pays more, and by how much. */
function verdict(columns: Column[], sameCurrency: boolean): string {
  if (columns.length < 2) return "Add a second scenario to compare.";
  if (!sameCurrency) {
    return "These scenarios are in different currencies, so the table does not rank them.";
  }
  const ranked = [...columns].sort((a, b) => b.net - a.net);
  const [best, next] = ranked;
  if (!best || !next) return "";
  const gap = best.net - next.net;
  const amount = formatCurrency(gap, best.currency, { showCode: false });
  if (Math.round(gap) === 0) {
    return columns.length === 2
      ? `${best.name} and ${next.name} take home the same.`
      : `${best.name} and ${next.name} tie for the most take-home.`;
  }
  return columns.length === 2
    ? `${best.name} takes home ${amount} a year more than ${next.name}.`
    : `${best.name} takes home the most: ${amount} a year more than ${next.name}, the next best.`;
}

/*
  Every scenario in one table: a row per metric, a column per scenario, and a
  last column for the difference. All figures come from calculateCompensation
  and calculateTakeHome, the same two calls the calculator makes, so a
  scenario reads the same here as on its own pay stub.
*/
export function CompareView({ scenarios }: CompareViewProps) {
  /* One rate lookup for the whole view. */
  const { convertCurrency, usingFallbackRates } = useExchangeRate();

  const columns = useMemo(
    () =>
      scenarios.map((scenario): Column => {
        const { state } = scenario;
        const calculation = calculateCompensation(state);
        const takeHome = calculateTakeHome(state, calculation, convertCurrency);
        return {
          id: scenario.id,
          name: scenario.name,
          converted: takeHome.currenciesDiffer,
          currency: takeHome.homeCurrency,
          kind: EMPLOYMENT_LABELS[state.employmentType],
          rate: rateLabel(state),
        net: takeHome.netBaseInHomeCurrency,
          gross: takeHome.grossInHomeCurrency,
          netCash: takeHome.netCash,
          totalComp: takeHome.totalComp,
          effectiveHourly: takeHome.effectiveHourly,
          hours: calculation.billableHours,
          taxRate:
            state.country === "OTHER" || !state.showTaxEstimate
              ? null
              : takeHome.taxBreakdown.effectiveRate,
        };
      }),
    [scenarios, convertCurrency],
  );
  const anyConverted = columns.some((c) => c.converted);

  const first = columns[0];
  const sameCurrency = columns.every((c) => c.currency === first?.currency);
  const two = columns.length === 2;

  /* With two scenarios the last column is second minus first. With more it
     is the spread between the highest and the lowest. */
  const difference = (metric: Metric): string => {
    if (!sameCurrency || !first) return "";
    const values = columns
      .map(metric.value)
      .filter((v): v is number => v !== null);
    if (values.length < 2 || values.length !== columns.length) return "";
    const [a, b] = values;
    if (two && a !== undefined && b !== undefined) {
      return metric.delta(b - a, first.currency);
    }
    const spread = Math.max(...values) - Math.min(...values);
    return metric.delta(spread, first.currency).replace(/^\+/, "");
  };

  const bestNet = sameCurrency ? Math.max(...columns.map((c) => c.net)) : null;
  const clearWinner =
    bestNet !== null &&
    columns.filter((c) => Math.round(c.net) === Math.round(bestNet)).length ===
      1;

  const cell =
    "px-1.5 py-2 text-right font-mono text-[13px] whitespace-nowrap sm:px-3 sm:text-sm";

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h2 className="text-sm text-muted-foreground">
          Comparing {scenarios.length} scenarios
        </h2>
        <p data-testid="compare-verdict" className="mt-1 text-xl font-medium">
          {verdict(columns, sameCurrency)}
        </p>
        {anyConverted && usingFallbackRates && (
          <p
            role="status"
            data-testid="fallback-rates-notice"
            className="mt-1 text-xs text-muted-foreground"
          >
            Live exchange rates could not be loaded. Using approximate rates, so
            converted amounts are rough.
          </p>
        )}
      </div>

      {/* The table scrolls sideways inside this box when there are more
          scenarios than fit; the page itself never does. tabIndex makes the
          box scrollable from the keyboard. */}
      <div
        role="region"
        aria-label="Scenario comparison"
        tabIndex={0}
        className="ph-no-capture -mx-4 overflow-x-auto px-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:mx-0 sm:px-0"
      >
        <table
          className="w-full border-collapse text-sm"
          style={{ maxWidth: `${15 + (columns.length + 1) * 10}rem` }}
        >
          <caption className="sr-only">
            Each scenario's pay for a year
            {sameCurrency && first ? `, in ${first.currency}` : ""}
          </caption>
          <thead>
            <tr className="border-b-[1.5px] border-foreground align-bottom">
              <th scope="col" className="py-2 pr-3 text-left font-normal">
                <span className="text-xs text-muted-foreground">
                  {sameCurrency && first
                    ? `${first.currency} a year`
                    : "A year"}
                </span>
              </th>
              {columns.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className="max-w-[5.5rem] px-1.5 py-2 text-right text-[13px] leading-tight font-medium sm:max-w-[11rem] sm:min-w-[6.5rem] sm:px-3 sm:text-sm"
                >
                  <span className="line-clamp-2 break-words" title={c.name}>
                    {c.name}
                  </span>
                </th>
              ))}
              <th
                scope="col"
                className="py-2 pl-1.5 text-right text-xs font-normal text-muted-foreground sm:pl-3"
              >
                {two ? "Difference" : "Spread"}
              </th>
            </tr>
          </thead>
          <tbody>
            {METRICS.map((metric) => {
              const values = columns.map(metric.value);
              if (values.every((v) => v === null)) return null;
              return (
                <tr key={metric.key} className="border-b border-rule">
                  <th
                    scope="row"
                    className={`py-2 pr-1.5 text-left text-[13px] leading-tight sm:pr-3 sm:text-sm sm:whitespace-nowrap ${
                      metric.strong ? "font-medium" : "font-normal"
                    }`}
                  >
                    {metric.label}
                  </th>
                  {columns.map((c, i) => {
                    const v = values[i] ?? null;
                    const wins =
                      metric.key === "net" &&
                      clearWinner &&
                      v !== null &&
                      bestNet !== null &&
                      Math.round(v) === Math.round(bestNet);
                    return (
                      <td
                        key={c.id}
                        data-testid={metric.testId}
                        data-value={
                          v === null ? undefined : metric.format(v, c, true)
                        }
                        className={`${cell} ${
                          metric.strong ? "font-bold sm:text-base" : ""
                        } ${wins ? "text-primary" : ""}`}
                      >
                        {v === null
                          ? "n/a"
                          : metric.format(v, c, !sameCurrency)}
                      </td>
                    );
                  })}
                  <td
                    className={`${cell} pr-0 text-muted-foreground sm:pr-0`}
                    data-testid={
                      metric.key === "net" ? "compare-difference" : undefined
                    }
                  >
                    {difference(metric)}
                  </td>
                </tr>
              );
            })}
            <tr className="border-b border-rule">
              <th
                scope="row"
                className="py-2 pr-1.5 text-left text-[13px] font-normal whitespace-nowrap sm:pr-3 sm:text-sm"
              >
                Paid as
              </th>
              {columns.map((c) => (
                <td
                  key={c.id}
                  className="px-1.5 py-2 text-right text-xs leading-snug text-muted-foreground sm:px-3"
                >
                  {c.kind}
                  <span className="block font-mono whitespace-nowrap">
                    {c.rate}
                  </span>
                </td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

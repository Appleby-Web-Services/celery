import { useMemo } from "react";
import { motion } from "framer-motion";
import { useExchangeRate } from "@/hooks/useExchangeRate";
import { formatCurrency } from "@/lib/calculate";
import {
  calculateCompensation,
  calculateTakeHome,
  type ConvertCurrency,
} from "@/lib/compensation";
import type { SavedScenario } from "@/types";

interface CompareViewProps {
  scenarios: SavedScenario[];
}

function ScenarioCard({
  scenario,
  index,
  convert,
}: {
  scenario: SavedScenario;
  index: number;
  convert: ConvertCurrency;
}) {
  /* Same calculation as the calculator, so a scenario reads the same in both
     views. Amounts are in the home currency: the one tax is paid in, and the
     one the calculator leads with. */
  const { calculation, takeHome } = useMemo(() => {
    const calculation = calculateCompensation(scenario.state);
    return {
      calculation,
      takeHome: calculateTakeHome(scenario.state, calculation, convert),
    };
  }, [scenario.state, convert]);
  const currency = takeHome.homeCurrency;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1 }}
      data-testid="compare-card"
      className="relative rounded-xl border p-5 transition-all border-border bg-card"
    >
      {/* Scenario name */}
      <h3 className="font-medium text-sm text-muted-foreground mb-4 truncate">
        {scenario.name}
      </h3>

      {/* Take-home (primary) */}
      <div className="mb-4">
        <div className="text-xs text-muted-foreground mb-1">Net cash</div>
        <div
          className="text-2xl font-semibold tabular-nums"
          data-testid="compare-net"
        >
          {formatCurrency(takeHome.netBaseInHomeCurrency, currency)}
        </div>
        <div className="text-xs text-muted-foreground">/year after tax</div>
      </div>

      {/* Secondary metrics */}
      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Total cash</span>
          <span className="tabular-nums font-medium">
            {formatCurrency(takeHome.netCash, currency)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Total comp</span>
          <span className="tabular-nums font-medium">
            {formatCurrency(takeHome.totalComp, currency)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Gross</span>
          <span
            className="tabular-nums font-medium"
            data-testid="compare-gross"
          >
            {formatCurrency(takeHome.grossInHomeCurrency, currency)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Effective hourly</span>
          <span className="tabular-nums font-medium">
            {formatCurrency(takeHome.effectiveHourly, currency)}
            /hr
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Hours/year</span>
          <span className="tabular-nums font-medium">
            {calculation.billableHours.toLocaleString()}
          </span>
        </div>
        {scenario.state.showTaxEstimate && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Tax rate</span>
            <span className="tabular-nums font-medium">
              {(takeHome.taxBreakdown.effectiveRate * 100).toFixed(1)}%
            </span>
          </div>
        )}
      </div>

      {/* Employment type badge */}
      <div className="mt-4 pt-4 border-t border-border">
        <span className="text-xs text-muted-foreground">
          {scenario.state.employmentType.replace("-", " ")}
        </span>
      </div>
    </motion.div>
  );
}

export function CompareView({ scenarios }: CompareViewProps) {
  /* One rate lookup for the whole view rather than one per card. */
  const { convertCurrency, usingFallbackRates } = useExchangeRate();
  const anyConverted = scenarios.some(
    (s) =>
      calculateTakeHome(
        s.state,
        calculateCompensation(s.state),
        convertCurrency,
      ).currenciesDiffer,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-lg font-medium text-muted-foreground">
          Comparing {scenarios.length} scenarios
        </h2>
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

      {/* Comparison Grid */}
      {/* Up to four across on a wide screen, as before; fewer on narrow
          ones, where four columns would push the page wider than the
          viewport. */}
      <div
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:[grid-template-columns:repeat(var(--compare-cols),minmax(0,1fr))]"
        style={
          {
            "--compare-cols": Math.min(scenarios.length, 4),
          } as React.CSSProperties
        }
      >
        {scenarios.map((scenario, index) => (
          <ScenarioCard
            key={scenario.id}
            scenario={scenario}
            index={index}
            convert={convertCurrency}
          />
        ))}
      </div>
    </div>
  );
}

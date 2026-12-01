import { useState, useCallback, useMemo } from "react";
import { ChevronRight, HelpCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AnimatedNumber } from "./AnimatedNumber";
import { getCountry } from "@/data/holidays-2026";
import { DATA_YEAR } from "@/data/tax-brackets-2026";
import { useCalculation } from "@/hooks/useCalculation";
import { useExchangeRate } from "@/hooks/useExchangeRate";
import { formatCurrency, formatPercent } from "@/lib/calculate";
import { calculateTakeHome } from "@/lib/compensation";
import type { CalculatorState, Currency, EmploymentType } from "@/types";
import { isSelfEmployedFromType } from "@/types";

const CURRENCIES: { value: Currency; label: string; symbol: string }[] = [
  { value: "USD", label: "USD", symbol: "$" },
  { value: "CAD", label: "CAD", symbol: "C$" },
  { value: "EUR", label: "EUR", symbol: "€" },
  { value: "GBP", label: "GBP", symbol: "£" },
  { value: "AUD", label: "AUD", symbol: "A$" },
  { value: "NZD", label: "NZD", symbol: "NZ$" },
  { value: "CHF", label: "CHF", symbol: "Fr" },
  { value: "JPY", label: "JPY", symbol: "¥" },
  { value: "INR", label: "INR", symbol: "₹" },
  { value: "BRL", label: "BRL", symbol: "R$" },
  { value: "MXN", label: "MXN", symbol: "$" },
  { value: "SGD", label: "SGD", symbol: "S$" },
  { value: "HKD", label: "HKD", symbol: "HK$" },
  { value: "SEK", label: "SEK", symbol: "kr" },
  { value: "NOK", label: "NOK", symbol: "kr" },
  { value: "DKK", label: "DKK", symbol: "kr" },
  { value: "PLN", label: "PLN", symbol: "zł" },
  { value: "CZK", label: "CZK", symbol: "Kč" },
  { value: "ILS", label: "ILS", symbol: "₪" },
  { value: "ZAR", label: "ZAR", symbol: "R" },
];

const CURRENCY_FLAGS: Record<Currency, string> = {
  USD: "🇺🇸",
  CAD: "🇨🇦",
  EUR: "🇪🇺",
  GBP: "🇬🇧",
  AUD: "🇦🇺",
  NZD: "🇳🇿",
  CHF: "🇨🇭",
  JPY: "🇯🇵",
  INR: "🇮🇳",
  BRL: "🇧🇷",
  MXN: "🇲🇽",
  SGD: "🇸🇬",
  HKD: "🇭🇰",
  SEK: "🇸🇪",
  NOK: "🇳🇴",
  DKK: "🇩🇰",
  PLN: "🇵🇱",
  CZK: "🇨🇿",
  ILS: "🇮🇱",
  ZAR: "🇿🇦",
};

const MARGIN_PRESETS = [
  { label: "Wise", value: 0.5 },
  { label: "Bank", value: 2.5 },
  { label: "PayPal", value: 3.5 },
] as const;

const TAX_TREATMENT_OPTIONS = [
  { value: "taxable", label: "Taxable" },
  { value: "nonTaxable", label: "Non-taxable" },
  { value: "nonCash", label: "Non-cash" },
] as const;

const EQUITY_MODE_OPTIONS = [
  { value: "annual", label: "Annual value" },
  { value: "vesting", label: "Grant + vesting" },
] as const;

const EMPLOYMENT_TYPES: {
  value: EmploymentType;
  label: string;
  shortLabel: string;
  tooltip: string;
}[] = [
  {
    value: "contractor-hourly",
    label: "Contractor (hourly)",
    shortLabel: "Contractor",
    tooltip: "Self-employed, bill by the hour",
  },
  {
    value: "contractor-retainer",
    label: "Contractor (retainer)",
    shortLabel: "Retainer",
    tooltip: "Fixed monthly fee",
  },
  {
    value: "employee-hourly",
    label: "Employee",
    shortLabel: "Employee",
    tooltip: "W-2/T4 employee",
  },
];

interface CalculatorProps {
  state: CalculatorState;
  onChange: (state: CalculatorState) => void;
  /** Suggests a scenario name derived from the inputs. */
  onAutoName?: (name: string) => void;
}

export function Calculator({ state, onChange, onAutoName }: CalculatorProps) {
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [showTaxBreakdown, setShowTaxBreakdown] = useState(false);

  const calculation = useCalculation(state);
  const { convertCurrency, usingFallbackRates } = useExchangeRate();

  const updateState = useCallback(
    (updates: Partial<CalculatorState>) => {
      onChange({ ...state, ...updates });
    },
    [state, onChange],
  );

  const isEmployee =
    state.employmentType === "employee-hourly" ||
    state.employmentType === "employee-salary";
  const employeeSalaryMode = state.calculationMode === "salaryToHourly";

  const handleEmploymentTypeChange = useCallback(
    (employmentType: EmploymentType) => {
      const isSelfEmployed = isSelfEmployedFromType(employmentType);
      let calculationMode = state.calculationMode;
      // When switching to employee, keep current calc mode if already employee
      if (employmentType === "employee-hourly" && !isEmployee) {
        calculationMode = "hourlyToSalary";
      } else if (
        employmentType === "contractor-hourly" ||
        employmentType === "contractor-retainer"
      ) {
        calculationMode = "hourlyToSalary";
      }
      updateState({
        employmentType,
        isSelfEmployed,
        calculationMode,
      });
    },
    [state.calculationMode, isEmployee, updateState],
  );

  const toggleSection = (section: string) => {
    setOpenSection(openSection === section ? null : section);
  };

  /* Tax and take-home come from the shared calculation so the Compare view
     shows exactly these numbers. */
  const takeHome = useMemo(
    () => calculateTakeHome(state, calculation, convertCurrency),
    [state, calculation, convertCurrency],
  );
  const {
    homeCurrency,
    currenciesDiffer,
    grossInHomeCurrency,
    taxBreakdown: effectiveTaxBreakdown,
    federalBrackets: effectiveFederalBrackets,
    provincialStateBrackets: effectiveProvincialBrackets,
    netBaseInHomeCurrency,
    netBaseInJobCurrency,
    extrasTaxInHomeCurrency,
    conversionFeeAmount,
  } = takeHome;
  const shouldShowConversion = currenciesDiffer;

  // Period breakdowns (use home currency net for accurate after-tax amounts)
  const netForBreakdown = currenciesDiffer
    ? netBaseInHomeCurrency
    : calculation.netBaseAnnual;
  const monthly = netForBreakdown / 12;
  const biweekly = netForBreakdown / 26;
  const weekly = netForBreakdown / 52;
  const billableDays =
    state.hoursPerDay > 0 ? calculation.billableHours / state.hoursPerDay : 0;
  const daily = billableDays > 0 ? netForBreakdown / billableDays : 0;

  const hasExtras =
    calculation.extrasCashTaxable +
      calculation.extrasCashNonTaxable +
      calculation.extrasNonCash >
    0;

  const signOnAnnualized =
    state.signOnBonus / Math.max(1, state.signOnYears || 1);

  // Convert extras to home currency for display in results column
  const convertExtra = (amount: number) =>
    currenciesDiffer
      ? convertCurrency(amount, state.currency, homeCurrency)
      : amount;
  const extrasCurrency = homeCurrency;

  // Work schedule summary
  const hoursPerWeek = state.hoursPerDay * state.daysPerWeek;
  const hoursPerMonth = Math.round(calculation.billableHours / 12);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 lg:gap-8">
      {/* Left Column - Inputs */}
      <div className="space-y-4 lg:space-y-6">
        {/* Employment Type */}
        <div className="space-y-3">
          <Label id="calc-employment-type" className="text-sm font-medium">
            Employment type
          </Label>
          <div
            role="group"
            aria-labelledby="calc-employment-type"
            className="flex flex-wrap gap-2"
          >
            {EMPLOYMENT_TYPES.map((type) => {
              /* "Employee" covers both the hourly and the salaried employee
                 types; the Hourly/Salary toggle below picks between them. */
              const isSelected =
                state.employmentType === type.value ||
                (type.value === "employee-hourly" && isEmployee);
              return (
                <TooltipProvider key={type.value}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => handleEmploymentTypeChange(type.value)}
                        aria-pressed={isSelected}
                        className={`
                          px-3 py-2 text-sm rounded-lg border transition-all
                          ${
                            isSelected
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card hover:bg-muted border-border"
                          }
                        `}
                      >
                        {type.shortLabel}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      <p>{type.tooltip}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            })}
          </div>
        </div>

        {/* Rate Input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="calc-rate" className="text-sm font-medium">
              {state.employmentType === "contractor-retainer"
                ? "Monthly retainer"
                : employeeSalaryMode
                  ? "Annual salary"
                  : "Hourly rate"}
            </Label>
            {isEmployee && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <button
                  onClick={() =>
                    updateState({
                      employmentType: "employee-hourly",
                      calculationMode: "hourlyToSalary",
                    })
                  }
                  aria-pressed={!employeeSalaryMode}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    !employeeSalaryMode
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                >
                  Hourly
                </button>
                <button
                  onClick={() =>
                    updateState({
                      employmentType: "employee-salary",
                      calculationMode: "salaryToHourly",
                    })
                  }
                  aria-pressed={employeeSalaryMode}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    employeeSalaryMode
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                >
                  Salary
                </button>
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <div className="relative w-32">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="calc-rate"
                type={employeeSalaryMode ? "text" : "number"}
                inputMode="numeric"
                min={0}
                value={
                  state.employmentType === "contractor-retainer"
                    ? state.monthlyRetainer || ""
                    : employeeSalaryMode
                      ? state.targetSalary
                        ? state.targetSalary.toLocaleString()
                        : ""
                      : state.hourlyRate || ""
                }
                onChange={(e) => {
                  // Remove commas for parsing
                  const rawValue = e.target.value.replace(/,/g, "");
                  const val = parseFloat(rawValue) || 0;
                  if (state.employmentType === "contractor-retainer") {
                    updateState({ monthlyRetainer: val });
                  } else if (employeeSalaryMode) {
                    updateState({ targetSalary: val });
                  } else {
                    updateState({ hourlyRate: val });
                    // Suggest a title; the parent ignores it once the user
                    // has named the scenario themselves
                    if (onAutoName && val > 0) {
                      const countryData = getCountry(state.country);
                      const regionData = countryData?.regions.find(
                        (r) => r.code === state.region,
                      );
                      const regionName = regionData?.name ?? state.region;
                      onAutoName(`$${val}/hr in ${regionName}`);
                    }
                  }
                }}
                className="pl-7 h-10 text-base tabular-nums"
              />
            </div>
            <Select
              value={state.currency}
              onValueChange={(v) => updateState({ currency: v as Currency })}
            >
              <SelectTrigger className="w-28 h-10" aria-label="Pay currency">
                <SelectValue>
                  <span className="mr-1">{CURRENCY_FLAGS[state.currency]}</span>
                  <span>{state.currency}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {CURRENCY_FLAGS[c.value]} {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Collapsible Settings */}
        <div className="space-y-1 rounded-lg border bg-card overflow-hidden">
          {/* Schedule Settings */}
          <Collapsible
            open={openSection === "schedule"}
            onOpenChange={() => toggleSection("schedule")}
          >
            <CollapsibleTrigger className="flex items-center justify-between w-full px-4 py-3 lg:px-5 lg:py-3.5 hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">Work schedule</span>
                {openSection !== "schedule" && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {state.employmentType === "contractor-retainer"
                      ? `${state.expectedHoursMin}–${state.expectedHoursMax} hrs/mo`
                      : state.useFixedMonthlyHours
                        ? `${state.fixedMonthlyHours || 160} hrs/mo · ${calculation.billableHours.toLocaleString()} hrs/yr`
                        : `${hoursPerWeek} hrs/wk · ${hoursPerMonth} hrs/mo · ${calculation.billableHours.toLocaleString()} hrs/yr`}
                  </span>
                )}
              </div>
              <ChevronRight
                className={`h-4 w-4 text-muted-foreground transition-transform ${openSection === "schedule" ? "rotate-90" : ""}`}
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="px-4 pb-4 lg:px-5 lg:pb-5 space-y-4 lg:space-y-5">
              {state.employmentType === "contractor-retainer" ? (
                /* Retainer: just expected hours range */
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Expected hours per month for this retainer
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="space-y-1">
                      <Label
                        htmlFor="calc-min-hrs-mo"
                        className="text-xs text-muted-foreground"
                      >
                        Min hrs/mo
                      </Label>
                      <Input
                        id="calc-min-hrs-mo"
                        type="number"
                        min={1}
                        max={300}
                        value={state.expectedHoursMin || ""}
                        onChange={(e) =>
                          updateState({
                            expectedHoursMin: parseInt(e.target.value) || 0,
                          })
                        }
                        className="w-24 h-9 tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label
                        htmlFor="calc-max-hrs-mo"
                        className="text-xs text-muted-foreground"
                      >
                        Max hrs/mo
                      </Label>
                      <Input
                        id="calc-max-hrs-mo"
                        type="number"
                        min={1}
                        max={300}
                        value={state.expectedHoursMax || ""}
                        onChange={(e) =>
                          updateState({
                            expectedHoursMax: parseInt(e.target.value) || 0,
                          })
                        }
                        className="w-24 h-9 tabular-nums"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Used to calculate your effective hourly rate range
                  </p>
                </div>
              ) : (
                /* Non-retainer: full schedule details */
                <>
                  {/* Fixed monthly hours toggle. The top padding keeps the
                      switch a clear 24px from the section header above. */}
                  <div className="flex items-center gap-2 pt-1">
                    <Label htmlFor="fixedMonthly" className="text-sm">
                      Fixed monthly hours
                    </Label>
                    <Switch
                      id="fixedMonthly"
                      checked={state.useFixedMonthlyHours}
                      onCheckedChange={(checked) =>
                        updateState({ useFixedMonthlyHours: checked })
                      }
                    />
                  </div>

                  {state.useFixedMonthlyHours ? (
                    /* Fixed monthly hours mode */
                    <div className="space-y-1">
                      <Label
                        htmlFor="calc-hours-per-month"
                        className="text-xs text-muted-foreground"
                      >
                        Hours per month
                      </Label>
                      <Input
                        id="calc-hours-per-month"
                        type="number"
                        min={1}
                        max={300}
                        value={state.fixedMonthlyHours || 160}
                        onChange={(e) =>
                          updateState({
                            fixedMonthlyHours: parseInt(e.target.value) || 160,
                          })
                        }
                        className="w-24 h-9 tabular-nums"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        ={" "}
                        {(
                          (state.fixedMonthlyHours || 160) * 12
                        ).toLocaleString()}{" "}
                        hrs/year
                      </p>
                    </div>
                  ) : (
                    /* Calculated schedule mode */
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="calc-hours-day"
                            className="text-xs text-muted-foreground"
                          >
                            Hours/day
                          </Label>
                          <Input
                            id="calc-hours-day"
                            type="number"
                            min={1}
                            max={16}
                            value={state.hoursPerDay || ""}
                            onChange={(e) =>
                              updateState({
                                hoursPerDay: parseInt(e.target.value) || 8,
                              })
                            }
                            className="h-9 tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor="calc-days-week"
                            className="text-xs text-muted-foreground"
                          >
                            Days/week
                          </Label>
                          <Input
                            id="calc-days-week"
                            type="number"
                            min={1}
                            max={7}
                            value={state.daysPerWeek || ""}
                            onChange={(e) =>
                              updateState({
                                daysPerWeek: parseInt(e.target.value) || 5,
                              })
                            }
                            className="h-9 tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor="calc-holidays"
                            className="text-xs text-muted-foreground"
                          >
                            Holidays
                          </Label>
                          <Input
                            id="calc-holidays"
                            type="number"
                            min={0}
                            max={20}
                            value={state.holidaysPerYear || ""}
                            onChange={(e) =>
                              updateState({
                                holidaysPerYear: parseInt(e.target.value) || 0,
                              })
                            }
                            className="h-9 tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="calc-pto-days"
                            className="text-xs text-muted-foreground"
                          >
                            PTO days
                          </Label>
                          <Input
                            id="calc-pto-days"
                            type="number"
                            min={0}
                            max={60}
                            value={state.ptoDays || ""}
                            onChange={(e) =>
                              updateState({
                                ptoDays: parseInt(e.target.value) || 0,
                              })
                            }
                            className="h-9 tabular-nums"
                            disabled={state.unlimitedPTO}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor="calc-sick-days"
                            className="text-xs text-muted-foreground"
                          >
                            Sick days
                          </Label>
                          <Input
                            id="calc-sick-days"
                            type="number"
                            min={0}
                            max={30}
                            value={state.sickDays || ""}
                            onChange={(e) =>
                              updateState({
                                sickDays: parseInt(e.target.value) || 0,
                              })
                            }
                            className="h-9 tabular-nums"
                            disabled={state.unlimitedPTO}
                          />
                        </div>
                        <div />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label htmlFor="unlimitedPTO" className="text-sm">
                          Paid time off
                        </Label>
                        <Switch
                          id="unlimitedPTO"
                          checked={state.unlimitedPTO}
                          onCheckedChange={(checked) =>
                            updateState({ unlimitedPTO: checked })
                          }
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </CollapsibleContent>
          </Collapsible>

          {/* Tax Settings - hidden for OTHER country */}
          {state.country !== "OTHER" && (
            <Collapsible
              open={openSection === "tax"}
              onOpenChange={() => toggleSection("tax")}
            >
              {/* The help button sits beside the trigger, not inside it: a
                  button nested in a button is unreachable by keyboard and
                  screen reader. The trailing trigger repeats the first for
                  pointer users only, so the whole row stays clickable. */}
              <div className="flex items-center gap-2 w-full hover:bg-muted/50 transition-colors border-t">
                <CollapsibleTrigger className="pl-4 py-3 lg:pl-5 lg:py-3.5 text-sm font-medium">
                  Taxes
                </CollapsibleTrigger>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger aria-label="About the tax estimate">
                      <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs">
                        Uses {DATA_YEAR} federal brackets and payroll rates.
                        Regional taxes are approximate.
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <CollapsibleTrigger
                  tabIndex={-1}
                  aria-hidden="true"
                  className="flex flex-1 items-center justify-between pr-4 py-3 lg:pr-5 lg:py-3.5"
                >
                  <span className="text-xs text-muted-foreground">
                    {formatPercent(effectiveTaxBreakdown.effectiveRate)}
                  </span>
                  <ChevronRight
                    className={`h-4 w-4 text-muted-foreground transition-transform ${openSection === "tax" ? "rotate-90" : ""}`}
                  />
                </CollapsibleTrigger>
              </div>
              <CollapsibleContent className="px-4 pb-4 lg:px-5 lg:pb-5 space-y-3 lg:space-y-4">
                <div className="space-y-3 lg:space-y-4 text-sm">
                  {/* Federal brackets */}
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-muted-foreground font-medium">
                        Federal
                      </span>
                      <span className="tabular-nums">
                        {formatCurrency(
                          effectiveTaxBreakdown.federal,
                          state.currency,
                          { showCode: false },
                        )}
                      </span>
                    </div>
                    <div className="pl-2 space-y-0.5 text-xs">
                      {effectiveFederalBrackets.map((b, i) => (
                        <div
                          key={i}
                          className="flex justify-between text-muted-foreground"
                        >
                          <span>{(b.rate * 100).toFixed(0)}%</span>
                          <span className="tabular-nums">
                            {formatCurrency(b.taxAmount, state.currency, {
                              showCode: false,
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Provincial/State brackets */}
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-muted-foreground font-medium">
                        {state.country === "CA" ? "Provincial" : "State"}
                      </span>
                      <span className="tabular-nums">
                        {formatCurrency(
                          effectiveTaxBreakdown.provincialState,
                          state.currency,
                          { showCode: false },
                        )}
                      </span>
                    </div>
                    {effectiveProvincialBrackets.length > 0 ? (
                      <div className="pl-2 space-y-0.5 text-xs">
                        {effectiveProvincialBrackets.map((b, i) => (
                          <div
                            key={i}
                            className="flex justify-between text-muted-foreground"
                          >
                            <span>{(b.rate * 100).toFixed(1)}%</span>
                            <span className="tabular-nums">
                              {formatCurrency(b.taxAmount, state.currency, {
                                showCode: false,
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="pl-2 text-xs text-muted-foreground">
                        No state income tax
                      </div>
                    )}
                  </div>

                  {/* Self-employment */}
                  {state.isSelfEmployed && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground font-medium">
                        {state.country === "CA" ? "CPP" : "Self-Emp"}
                      </span>
                      <span className="tabular-nums">
                        {formatCurrency(
                          effectiveTaxBreakdown.selfEmployment,
                          state.currency,
                          { showCode: false },
                        )}
                      </span>
                    </div>
                  )}

                  {/* Payroll */}
                  {!state.isSelfEmployed && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground font-medium">
                        {state.country === "CA"
                          ? "Payroll (CPP/EI)"
                          : "Payroll (FICA)"}
                      </span>
                      <span className="tabular-nums">
                        {formatCurrency(
                          effectiveTaxBreakdown.payroll,
                          state.currency,
                          { showCode: false },
                        )}
                      </span>
                    </div>
                  )}

                  {/* Total */}
                  <div className="flex justify-between font-medium pt-2 border-t">
                    <span>Total tax</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        effectiveTaxBreakdown.total,
                        state.currency,
                        { showCode: false },
                      )}
                    </span>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}

          {/* Extras */}
          <Collapsible
            open={openSection === "extras"}
            onOpenChange={() => toggleSection("extras")}
          >
            <CollapsibleTrigger className="flex items-center justify-between w-full px-4 py-3 lg:px-5 lg:py-3.5 hover:bg-muted/50 transition-colors border-t">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">Extras</span>
                {openSection !== "extras" && hasExtras && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {[
                      state.annualBonus > 0 &&
                        `${formatCurrency(state.annualBonus, state.currency, { showCode: false })} bonus`,
                      state.signOnBonus > 0 &&
                        `${formatCurrency(state.signOnBonus, state.currency, { showCode: false })} sign-on`,
                      state.stipendAnnual > 0 &&
                        `${formatCurrency(state.stipendAnnual, state.currency, { showCode: false })} stipend`,
                      state.employerMatchAnnual > 0 &&
                        `${formatCurrency(state.employerMatchAnnual, state.currency, { showCode: false })} match`,
                      calculation.equityAnnualized > 0 &&
                        `${formatCurrency(calculation.equityAnnualized, state.currency, { showCode: false })} equity`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </div>
              <ChevronRight
                className={`h-4 w-4 text-muted-foreground transition-transform ${openSection === "extras" ? "rotate-90" : ""}`}
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="px-4 pb-4 lg:px-5 lg:pb-5 space-y-4 lg:space-y-5">
              <div className="space-y-4 lg:space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="calc-annual-bonus"
                      className="text-xs text-muted-foreground"
                    >
                      Annual bonus
                    </Label>
                    <Input
                      id="calc-annual-bonus"
                      type="number"
                      min={0}
                      value={state.annualBonus || ""}
                      onChange={(e) =>
                        updateState({
                          annualBonus: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="h-9 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs text-muted-foreground">
                      Tax treatment
                    </Label>
                    <Select
                      value={state.extrasTaxTreatment.bonus}
                      onValueChange={(v) =>
                        updateState({
                          extrasTaxTreatment: {
                            ...state.extrasTaxTreatment,
                            bonus: v as "taxable" | "nonTaxable" | "nonCash",
                          },
                        })
                      }
                    >
                      <SelectTrigger
                        className="h-9"
                        aria-label="Annual bonus tax treatment"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TAX_TREATMENT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label
                      htmlFor="calc-sign-on-bonus-one-time"
                      className="text-xs text-muted-foreground"
                    >
                      Sign-on bonus (one-time)
                    </Label>
                    <Input
                      id="calc-sign-on-bonus-one-time"
                      type="number"
                      min={0}
                      value={state.signOnBonus || ""}
                      onChange={(e) =>
                        updateState({
                          signOnBonus: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="h-9 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="calc-spread-years"
                      className="text-xs text-muted-foreground"
                    >
                      Spread (years)
                    </Label>
                    <Input
                      id="calc-spread-years"
                      type="number"
                      min={1}
                      value={state.signOnYears || 1}
                      onChange={(e) =>
                        updateState({
                          signOnYears: Math.max(
                            1,
                            parseInt(e.target.value) || 1,
                          ),
                        })
                      }
                      className="h-9 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">
                      Tax treatment
                    </Label>
                    <Select
                      value={state.extrasTaxTreatment.signOn}
                      onValueChange={(v) =>
                        updateState({
                          extrasTaxTreatment: {
                            ...state.extrasTaxTreatment,
                            signOn: v as "taxable" | "nonTaxable" | "nonCash",
                          },
                        })
                      }
                    >
                      <SelectTrigger
                        className="h-9"
                        aria-label="Sign-on bonus tax treatment"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TAX_TREATMENT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="calc-stipend-annual"
                      className="text-xs text-muted-foreground"
                    >
                      Stipend (annual)
                    </Label>
                    <Input
                      id="calc-stipend-annual"
                      type="number"
                      min={0}
                      value={state.stipendAnnual || ""}
                      onChange={(e) =>
                        updateState({
                          stipendAnnual: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="h-9 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs text-muted-foreground">
                      Tax treatment
                    </Label>
                    <Select
                      value={state.extrasTaxTreatment.stipend}
                      onValueChange={(v) =>
                        updateState({
                          extrasTaxTreatment: {
                            ...state.extrasTaxTreatment,
                            stipend: v as "taxable" | "nonTaxable" | "nonCash",
                          },
                        })
                      }
                    >
                      <SelectTrigger
                        className="h-9"
                        aria-label="Stipend tax treatment"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TAX_TREATMENT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="calc-employer-match-annual"
                      className="text-xs text-muted-foreground"
                    >
                      Employer match (annual)
                    </Label>
                    <Input
                      id="calc-employer-match-annual"
                      type="number"
                      min={0}
                      value={state.employerMatchAnnual || ""}
                      onChange={(e) =>
                        updateState({
                          employerMatchAnnual: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="h-9 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs text-muted-foreground">
                      Tax treatment
                    </Label>
                    <Select
                      value={state.extrasTaxTreatment.match}
                      onValueChange={(v) =>
                        updateState({
                          extrasTaxTreatment: {
                            ...state.extrasTaxTreatment,
                            match: v as "taxable" | "nonTaxable" | "nonCash",
                          },
                        })
                      }
                    >
                      <SelectTrigger
                        className="h-9"
                        aria-label="Employer match tax treatment"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TAX_TREATMENT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-3 border-t pt-3">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">
                      Equity value
                    </Label>
                    <Select
                      value={state.equityMode}
                      onValueChange={(v) =>
                        updateState({
                          equityMode: v as "annual" | "vesting",
                        })
                      }
                    >
                      <SelectTrigger
                        className="h-9"
                        aria-label="Equity value type"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EQUITY_MODE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {state.equityMode === "annual" ? (
                    <div className="space-y-1">
                      <Label
                        htmlFor="calc-annual-equity-value"
                        className="text-xs text-muted-foreground"
                      >
                        Annual equity value
                      </Label>
                      <Input
                        id="calc-annual-equity-value"
                        type="number"
                        min={0}
                        value={state.equityAnnualValue || ""}
                        onChange={(e) =>
                          updateState({
                            equityAnnualValue: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="h-9 tabular-nums"
                      />
                      <div className="text-xs text-muted-foreground">
                        Non-cash (not taxed)
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1 sm:col-span-2">
                        <Label
                          htmlFor="calc-total-grant-value"
                          className="text-xs text-muted-foreground"
                        >
                          Total grant value
                        </Label>
                        <Input
                          id="calc-total-grant-value"
                          type="number"
                          min={0}
                          value={state.equityGrantValue || ""}
                          onChange={(e) =>
                            updateState({
                              equityGrantValue: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="h-9 tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="calc-vest-years"
                          className="text-xs text-muted-foreground"
                        >
                          Vest (years)
                        </Label>
                        <Input
                          id="calc-vest-years"
                          type="number"
                          min={1}
                          value={state.equityVestYears || 4}
                          onChange={(e) =>
                            updateState({
                              equityVestYears: Math.max(
                                1,
                                parseInt(e.target.value) || 4,
                              ),
                            })
                          }
                          className="h-9 tabular-nums"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label
                          htmlFor="calc-cliff-months"
                          className="text-xs text-muted-foreground"
                        >
                          Cliff (months)
                        </Label>
                        <Input
                          id="calc-cliff-months"
                          type="number"
                          min={0}
                          value={state.equityCliffMonths || 0}
                          onChange={(e) =>
                            updateState({
                              equityCliffMonths: Math.max(
                                0,
                                parseInt(e.target.value) || 0,
                              ),
                            })
                          }
                          className="h-9 tabular-nums"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-1">
                        <Label className="text-xs text-muted-foreground">
                          Tax treatment
                        </Label>
                        <div className="h-9 flex items-center text-xs text-muted-foreground">
                          Non-cash
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>

          {/* Currency Conversion - only shown when pay currency differs from home currency */}
          {currenciesDiffer && (
            <Collapsible
              open={openSection === "currency"}
              onOpenChange={() => toggleSection("currency")}
            >
              <CollapsibleTrigger className="flex items-center justify-between w-full px-4 py-3 lg:px-5 lg:py-3.5 hover:bg-muted/50 transition-colors border-t">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">
                    Currency conversion
                  </span>
                  {openSection !== "currency" && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {state.currency} → {homeCurrency} · {state.traderMargin}%
                      fee
                    </span>
                  )}
                </div>
                <ChevronRight
                  className={`h-4 w-4 text-muted-foreground transition-transform ${openSection === "currency" ? "rotate-90" : ""}`}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="px-4 pb-4 lg:px-5 lg:pb-5 space-y-4 lg:space-y-5">
                <p className="text-xs text-muted-foreground">
                  Converting {state.currency} → {homeCurrency}
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <span className="text-xs leading-none font-medium text-muted-foreground">
                      Conversion margin
                    </span>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger aria-label="About the conversion margin">
                          <HelpCircle className="h-3 w-3 text-muted-foreground" />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="max-w-xs">
                            Fee charged by your bank or payment provider when
                            converting currencies
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MARGIN_PRESETS.map((preset) => {
                      const isPresetSelected =
                        state.traderMargin === preset.value;
                      return (
                        <button
                          key={preset.label}
                          onClick={() =>
                            updateState({ traderMargin: preset.value })
                          }
                          aria-pressed={isPresetSelected}
                          className={`px-2 py-1 text-xs rounded transition-colors ${
                            isPresetSelected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted hover:bg-muted/80"
                          }`}
                        >
                          {preset.label} ({preset.value}%)
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <Slider
                      value={[state.traderMargin]}
                      onValueChange={([value]) =>
                        updateState({ traderMargin: value })
                      }
                      max={25}
                      step={0.5}
                      className="w-32"
                      thumbLabel="Conversion margin (%)"
                    />
                    <span className="text-sm tabular-nums w-10 text-right">
                      {state.traderMargin}%
                    </span>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      </div>

      {/* Right Column - Results */}
      <div className="lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border bg-card p-4 sm:p-5 lg:p-6 space-y-4 lg:space-y-5">
          {/* Gross section */}
          <div data-testid="result-gross">
            <div className="text-sm text-muted-foreground mb-1">
              Gross (before tax)
            </div>
            {shouldShowConversion ? (
              <>
                {/* Job currency first (smaller) */}
                <div className="text-lg tabular-nums text-muted-foreground">
                  <span className="mr-1">{CURRENCY_FLAGS[state.currency]}</span>
                  <AnimatedNumber
                    value={calculation.grossBaseAnnual}
                    formatter={(v) => formatCurrency(v, state.currency)}
                  />
                  <span className="text-sm font-normal ml-1">/year</span>
                </div>
                {/* Arrow + Home currency (larger, green) */}
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-muted-foreground">→</span>
                  <span className="text-3xl font-bold tabular-nums text-primary">
                    {CURRENCY_FLAGS[homeCurrency]}{" "}
                    <AnimatedNumber
                      value={grossInHomeCurrency}
                      formatter={(v) => formatCurrency(v, homeCurrency)}
                    />
                  </span>
                </div>
                {usingFallbackRates && (
                  <p
                    role="status"
                    data-testid="fallback-rates-notice"
                    className="mt-1 text-xs text-muted-foreground"
                  >
                    Live exchange rates could not be loaded. Using approximate
                    rates, so converted amounts are rough.
                  </p>
                )}
              </>
            ) : (
              <div className="text-3xl font-bold tabular-nums text-primary">
                <span className="mr-1.5">{CURRENCY_FLAGS[state.currency]}</span>
                <AnimatedNumber
                  value={calculation.grossBaseAnnual}
                  formatter={(v) => formatCurrency(v, state.currency)}
                />
                <span className="text-sm text-muted-foreground font-normal ml-1">
                  /year
                </span>
              </div>
            )}
          </div>

          {/* Deductions section - hidden for OTHER country */}
          {state.country !== "OTHER" && (
            <div className="py-3 px-4 bg-muted/30 rounded-lg space-y-1.5">
              <div className="space-y-2">
                <div className="flex items-center gap-1 text-sm hover:bg-muted/50 -mx-2 px-2 rounded transition-colors">
                  <button
                    onClick={() => setShowTaxBreakdown(!showTaxBreakdown)}
                    aria-expanded={showTaxBreakdown}
                    className="text-muted-foreground flex items-center gap-1 py-1"
                  >
                    <ChevronRight
                      className={`h-3 w-3 transition-transform ${showTaxBreakdown ? "rotate-90" : ""}`}
                    />
                    Taxes ({formatPercent(effectiveTaxBreakdown.effectiveRate)})
                  </button>
                  <TooltipProvider>
                    <Tooltip>
                      {/* 24px hit area around a 12px icon; the negative
                          margin keeps the icon where it was. */}
                      <TooltipTrigger
                        aria-label="About the tax estimate"
                        className="-mx-1.5 inline-flex size-6 shrink-0 items-center justify-center"
                      >
                        <HelpCircle className="h-3 w-3 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="max-w-xs">
                          {DATA_YEAR} federal brackets and payroll rates.
                          Regional taxes are approximate.
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                  {/* Pointer-only repeat of the toggle so the amount is
                      clickable too; keyboard users have the button above. */}
                  <button
                    onClick={() => setShowTaxBreakdown(!showTaxBreakdown)}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="flex-1 py-1 text-right tabular-nums text-destructive"
                  >
                    −{formatCurrency(effectiveTaxBreakdown.total, homeCurrency)}
                  </button>
                </div>

                {/* Tax bracket breakdown */}
                {showTaxBreakdown && (
                  <div className="pl-4 space-y-2 text-xs border-l-2 border-border/50 ml-1">
                    {/* Federal brackets */}
                    {effectiveFederalBrackets.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-muted-foreground font-medium">
                          Federal
                        </div>
                        {effectiveFederalBrackets.map((bracket, i) => (
                          <div
                            key={i}
                            className="flex justify-between text-muted-foreground"
                          >
                            <span>
                              {formatPercent(bracket.rate)} on{" "}
                              {formatCurrency(
                                bracket.taxableAmount,
                                state.currency,
                                { showCode: false },
                              )}
                            </span>
                            <span className="tabular-nums">
                              {formatCurrency(
                                bracket.taxAmount,
                                state.currency,
                                {
                                  showCode: false,
                                },
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Provincial/State brackets */}
                    {effectiveProvincialBrackets.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-muted-foreground font-medium">
                          {state.country === "CA" ? "Provincial" : "State"}
                        </div>
                        {effectiveProvincialBrackets.map((bracket, i) => (
                          <div
                            key={i}
                            className="flex justify-between text-muted-foreground"
                          >
                            <span>
                              {formatPercent(bracket.rate)} on{" "}
                              {formatCurrency(
                                bracket.taxableAmount,
                                state.currency,
                                { showCode: false },
                              )}
                            </span>
                            <span className="tabular-nums">
                              {formatCurrency(
                                bracket.taxAmount,
                                state.currency,
                                {
                                  showCode: false,
                                },
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Self-employment tax */}
                    {effectiveTaxBreakdown.selfEmployment > 0 && (
                      <div className="flex justify-between text-muted-foreground">
                        <span>Self-employment</span>
                        <span className="tabular-nums">
                          {formatCurrency(
                            effectiveTaxBreakdown.selfEmployment,
                            state.currency,
                            { showCode: false },
                          )}
                        </span>
                      </div>
                    )}

                    {/* Payroll tax */}
                    {effectiveTaxBreakdown.payroll > 0 && (
                      <div className="flex justify-between text-muted-foreground">
                        <span>
                          {state.country === "CA"
                            ? "Payroll (CPP/EI)"
                            : "Payroll (FICA)"}
                        </span>
                        <span className="tabular-nums">
                          {formatCurrency(
                            effectiveTaxBreakdown.payroll,
                            state.currency,
                            { showCode: false },
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {shouldShowConversion && state.traderMargin > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    Conversion fees ({state.traderMargin}%)
                  </span>
                  <span className="tabular-nums text-destructive">
                    −{formatCurrency(conversionFeeAmount, state.currency)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Take-home section */}
          <div className="pt-4 border-t" data-testid="result-net">
            <div className="flex items-center gap-1 mb-1">
              <span className="text-sm text-muted-foreground">
                Net cash (after tax)
              </span>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger aria-label="About net cash">
                    <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-xs">
                      After income and payroll taxes on base income. Extras are
                      added below.
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            {shouldShowConversion ? (
              <>
                {/* Job currency first (smaller) */}
                <div className="text-lg tabular-nums text-muted-foreground">
                  <span className="mr-1">{CURRENCY_FLAGS[state.currency]}</span>
                  <AnimatedNumber
                    value={netBaseInJobCurrency}
                    formatter={(v) => formatCurrency(v, state.currency)}
                  />
                  <span className="text-sm font-normal ml-1">/year</span>
                </div>
                {/* Arrow + Home currency (larger, green) */}
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-muted-foreground">→</span>
                  <span className="text-3xl font-bold tabular-nums text-primary">
                    {CURRENCY_FLAGS[homeCurrency]}{" "}
                    <AnimatedNumber
                      value={netBaseInHomeCurrency}
                      formatter={(v) => formatCurrency(v, homeCurrency)}
                    />
                  </span>
                </div>
              </>
            ) : (
              <div className="text-3xl font-bold tabular-nums text-primary">
                <span className="mr-1.5">{CURRENCY_FLAGS[state.currency]}</span>
                <AnimatedNumber
                  value={netBaseInJobCurrency}
                  formatter={(v) => formatCurrency(v, state.currency)}
                />
                <span className="text-sm text-muted-foreground font-normal ml-1">
                  /year
                </span>
              </div>
            )}
          </div>

          {/* Totals + Extras */}
          {hasExtras && (
            <div className="pt-4 border-t space-y-2">
              <div className="text-sm text-muted-foreground mb-2">Totals</div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total cash</span>
                <span className="tabular-nums font-medium">
                  {formatCurrency(takeHome.netCash, extrasCurrency, {
                    showCode: false,
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Total comp (incl. equity)
                </span>
                <span className="tabular-nums font-medium">
                  {formatCurrency(takeHome.totalComp, extrasCurrency, {
                    showCode: false,
                  })}
                </span>
              </div>

              <div className="pt-2 space-y-1 text-sm">
                {state.annualBonus > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Bonus</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        convertExtra(state.annualBonus),
                        extrasCurrency,
                        {
                          showCode: false,
                        },
                      )}
                    </span>
                  </div>
                )}
                {state.signOnBonus > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Sign-on (annualized {state.signOnYears || 1}y)</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        convertExtra(signOnAnnualized),
                        extrasCurrency,
                        {
                          showCode: false,
                        },
                      )}
                    </span>
                  </div>
                )}
                {state.stipendAnnual > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Stipend</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        convertExtra(state.stipendAnnual),
                        extrasCurrency,
                        {
                          showCode: false,
                        },
                      )}
                    </span>
                  </div>
                )}
                {state.employerMatchAnnual > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Employer match</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        convertExtra(state.employerMatchAnnual),
                        extrasCurrency,
                        {
                          showCode: false,
                        },
                      )}
                    </span>
                  </div>
                )}
                {calculation.equityAnnualized > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Equity (annualized)</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        convertExtra(calculation.equityAnnualized),
                        extrasCurrency,
                        {
                          showCode: false,
                        },
                      )}
                    </span>
                  </div>
                )}
                {extrasTaxInHomeCurrency > 0 && (
                  <div className="flex justify-between text-destructive">
                    <span>Estimated tax on extras</span>
                    <span className="tabular-nums">
                      −
                      {formatCurrency(extrasTaxInHomeCurrency, extrasCurrency, {
                        showCode: false,
                      })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Period breakdown */}
          <div className="pt-4 border-t space-y-2">
            <div className="text-sm text-muted-foreground mb-2">Breakdown</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 lg:gap-y-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Monthly</span>
                <span className="tabular-nums font-medium lg:text-base">
                  {formatCurrency(monthly, homeCurrency, { showCode: false })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Bi-weekly</span>
                <span className="tabular-nums font-medium lg:text-base">
                  {formatCurrency(biweekly, homeCurrency, {
                    showCode: false,
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Weekly</span>
                <span className="tabular-nums font-medium lg:text-base">
                  {formatCurrency(weekly, homeCurrency, { showCode: false })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Daily</span>
                <span className="tabular-nums font-medium lg:text-base">
                  {formatCurrency(daily, homeCurrency, { showCode: false })}
                </span>
              </div>
              {state.employmentType === "contractor-retainer" && (
                <div className="flex justify-between col-span-2">
                  <span className="text-muted-foreground">
                    Effective hourly range
                  </span>
                  <span className="tabular-nums font-medium">
                    {formatCurrency(
                      calculation.effectiveHourlyMin,
                      state.currency,
                      { showCode: false },
                    )}
                    {" – "}
                    {formatCurrency(
                      calculation.effectiveHourlyMax,
                      state.currency,
                      { showCode: false },
                    )}
                    /hr
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

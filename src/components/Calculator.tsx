import { useState, useCallback, useEffect, useMemo, useRef } from "react";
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
import { PayStub } from "./PayStub";
import { Segmented } from "@/components/ui/segmented";
import { useCalculation } from "@/hooks/useCalculation";
import { useExchangeRate } from "@/hooks/useExchangeRate";
import { formatCurrency } from "@/lib/calculate";
import { calculateTakeHome } from "@/lib/compensation";
import { buildStub, scenarioAutoName } from "@/lib/stub";
import type { CalculatorState, Currency } from "@/types";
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

/* "Employee" covers both the hourly and the salaried employee types; the
   Hourly/Salary control beside the rate picks between them. */
type EmploymentChoice =
  "contractor-hourly" | "contractor-retainer" | "employee";

const EMPLOYMENT_CHOICES: {
  value: EmploymentChoice;
  label: string;
  note: string;
}[] = [
  {
    value: "contractor-hourly",
    label: "Contractor",
    note: "Self-employed, billing by the hour. You pay both halves of payroll tax.",
  },
  {
    value: "contractor-retainer",
    label: "Retainer",
    note: "Self-employed on a fixed monthly fee.",
  },
  {
    value: "employee",
    label: "Employee",
    note: "On payroll (W-2 or T4). Your employer pays its half.",
  },
];

const PAY_BASIS = [
  { value: "hourly", label: "Hourly" },
  { value: "salary", label: "Salary" },
] as const;

interface CalculatorProps {
  state: CalculatorState;
  onChange: (state: CalculatorState) => void;
  /** Suggests a scenario name derived from the inputs. */
  onAutoName?: (name: string) => void;
}

export function Calculator({ state, onChange, onAutoName }: CalculatorProps) {
  const [openSection, setOpenSection] = useState<string | null>(null);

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

  const employmentChoice: EmploymentChoice = isEmployee
    ? "employee"
    : state.employmentType === "contractor-retainer"
      ? "contractor-retainer"
      : "contractor-hourly";

  const handleEmploymentChoice = useCallback(
    (choice: EmploymentChoice) => {
      if (choice === "employee") {
        // Already an employee: keep whichever of hourly/salary is showing
        if (isEmployee) return;
        updateState({
          employmentType: "employee-hourly",
          isSelfEmployed: isSelfEmployedFromType("employee-hourly"),
          calculationMode: "hourlyToSalary",
        });
        return;
      }
      updateState({
        employmentType: choice,
        isSelfEmployed: isSelfEmployedFromType(choice),
        calculationMode: "hourlyToSalary",
      });
    },
    [isEmployee, updateState],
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
  const { homeCurrency, currenciesDiffer } = takeHome;

  const stub = useMemo(
    () => buildStub(state, calculation, takeHome, convertCurrency),
    [state, calculation, takeHome, convertCurrency],
  );

  const hasExtras = stub.totals.length > 0;

  /* On a phone the stub sits below every input, so a slim bar keeps the
     take-home in view until the stub itself scrolls onto the screen. */
  const stubRef = useRef<HTMLDivElement>(null);
  const [stubInView, setStubInView] = useState(true);
  useEffect(() => {
    const el = stubRef.current?.querySelector('[data-testid="result-net"]');
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setStubInView(entry?.isIntersecting ?? true),
      { rootMargin: "0px 0px -64px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const rateSymbol = formatCurrency(0, state.currency, {
    showCode: false,
  }).replace("0", "");

  // Work schedule summary
  const hoursPerWeek = state.hoursPerDay * state.daysPerWeek;
  const hoursPerMonth = Math.round(calculation.billableHours / 12);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] gap-6 lg:gap-8">
      {/* Left Column - Inputs */}
      <div className="space-y-4 lg:space-y-6">
        {/* Employment type */}
        <div className="space-y-2">
          <Label id="calc-employment-type" className="text-sm font-medium">
            Employment type
          </Label>
          <div>
            <Segmented
              labelledBy="calc-employment-type"
              options={EMPLOYMENT_CHOICES}
              value={employmentChoice}
              onChange={handleEmploymentChoice}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {EMPLOYMENT_CHOICES.find((c) => c.value === employmentChoice)?.note}
          </p>
        </div>

        {/* Rate Input */}
        <div className="space-y-2">
          <div className="flex min-h-8 items-center gap-4">
            <Label htmlFor="calc-rate" className="text-sm font-medium">
              {state.employmentType === "contractor-retainer"
                ? "Monthly retainer"
                : employeeSalaryMode
                  ? "Annual salary"
                  : "Hourly rate"}
            </Label>
            {isEmployee && (
              <Segmented
                size="sm"
                label="Paid by"
                options={PAY_BASIS}
                value={employeeSalaryMode ? "salary" : "hourly"}
                onChange={(basis) =>
                  updateState(
                    basis === "salary"
                      ? {
                          employmentType: "employee-salary",
                          calculationMode: "salaryToHourly",
                        }
                      : {
                          employmentType: "employee-hourly",
                          calculationMode: "hourlyToSalary",
                        },
                  )
                }
              />
            )}
          </div>
          <div className="flex gap-2">
            <div className="relative w-44">
              <span
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-lg text-muted-foreground"
              >
                {rateSymbol}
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
                  const next: CalculatorState =
                    state.employmentType === "contractor-retainer"
                      ? { ...state, monthlyRetainer: val }
                      : employeeSalaryMode
                        ? { ...state, targetSalary: val }
                        : { ...state, hourlyRate: val };
                  onChange(next);
                  /* Suggest a name from what was typed; the parent ignores
                     it once the user has named the scenario themselves. */
                  const name = scenarioAutoName(next);
                  if (onAutoName && name) onAutoName(name);
                }}
                style={{ paddingLeft: `${rateSymbol.length + 1.4}ch` }}
                className="h-12 bg-paper text-xl font-semibold tabular-nums md:text-xl"
              />
            </div>
            <Select
              value={state.currency}
              onValueChange={(v) => updateState({ currency: v as Currency })}
            >
              <SelectTrigger
                className="w-24 bg-paper font-mono data-[size=default]:h-12"
                aria-label="Pay currency"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Collapsible Settings */}
        <div className="border-y border-rule">
          {/* Schedule Settings */}
          <Collapsible
            open={openSection === "schedule"}
            onOpenChange={() => toggleSection("schedule")}
          >
            <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 py-3.5 text-left hover:text-primary">
              <div className="flex flex-col gap-x-3 gap-y-0.5 sm:flex-row sm:items-baseline">
                <span className="text-sm font-medium">Work schedule</span>
                {openSection !== "schedule" && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {state.employmentType === "contractor-retainer"
                      ? `${state.expectedHoursMin}–${state.expectedHoursMax} hrs/mo`
                      : state.useFixedMonthlyHours
                        ? `${state.fixedMonthlyHours || 160} hrs/mo, ${calculation.billableHours.toLocaleString()} hrs/yr`
                        : `${hoursPerWeek} hrs/wk, ${hoursPerMonth} hrs/mo, ${calculation.billableHours.toLocaleString()} hrs/yr`}
                  </span>
                )}
              </div>
              <ChevronRight
                className={`h-4 w-4 text-muted-foreground transition-transform ${openSection === "schedule" ? "rotate-90" : ""}`}
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pb-5 lg:space-y-5">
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
                            placeholder="0"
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
                            placeholder="0"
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

          {/* Extras */}
          <Collapsible
            open={openSection === "extras"}
            onOpenChange={() => toggleSection("extras")}
          >
            <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 border-t border-rule py-3.5 text-left hover:text-primary">
              <div className="flex flex-col gap-x-3 gap-y-0.5 sm:flex-row sm:items-baseline">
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
                      .join(", ")}
                  </span>
                )}
              </div>
              <ChevronRight
                className={`h-4 w-4 text-muted-foreground transition-transform ${openSection === "extras" ? "rotate-90" : ""}`}
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pb-5 lg:space-y-5">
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
                      placeholder="0"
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
                      placeholder="0"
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
                      placeholder="0"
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
                      placeholder="0"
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
                        placeholder="0"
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
                          placeholder="0"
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
              <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 border-t border-rule py-3.5 text-left hover:text-primary">
                <div className="flex flex-col gap-x-3 gap-y-0.5 sm:flex-row sm:items-baseline">
                  <span className="text-sm font-medium">
                    Currency conversion
                  </span>
                  {openSection !== "currency" && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {state.currency} to {homeCurrency}, {state.traderMargin}%
                      fee
                    </span>
                  )}
                </div>
                <ChevronRight
                  className={`h-4 w-4 text-muted-foreground transition-transform ${openSection === "currency" ? "rotate-90" : ""}`}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4 pb-5 lg:space-y-5">
                <p className="text-xs text-muted-foreground">
                  Converting {state.currency} to {homeCurrency}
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

      {/* Right column: the result */}
      <div ref={stubRef} className="lg:sticky lg:top-4 lg:self-start">
        <PayStub stub={stub} usingFallbackRates={usingFallbackRates} />
      </div>

      {/* Phones only: take-home, pinned to the bottom until the stub shows */}
      {!stubInView && (
        <button
          type="button"
          data-testid="sticky-net"
          onClick={() =>
            stubRef.current?.scrollIntoView({
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "auto"
                : "smooth",
              block: "start",
            })
          }
          className="ph-no-capture fixed inset-x-0 bottom-0 z-40 flex items-baseline justify-between gap-3 border-t border-foreground bg-paper px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] text-left lg:hidden"
        >
          <span className="text-sm font-medium">
            Take-home
            <span className="sr-only">. Jump to the pay stub.</span>
          </span>
          <span className="flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-primary">
              {formatCurrency(stub.net, homeCurrency, { showCode: false })}
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {homeCurrency} /year
            </span>
          </span>
        </button>
      )}
    </div>
  );
}

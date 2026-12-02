import { useState, useCallback, useEffect } from "react";
import type {
  CalculatorState,
  Currency,
  EmploymentType,
  SavedScenario,
} from "@/types";
import { DEFAULT_STATE } from "@/types";
import { scenarioAutoName } from "@/lib/stub";

const STORAGE_KEY = "celery-scenarios";
export const MAX_SCENARIOS = 10;

// Generate a simple unique ID
function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

// Legacy storage keys, from before scenarios existed
const LEGACY_STORAGE_KEY_LEFT = "celery-calculator-left";
const LEGACY_STORAGE_KEY_RIGHT = "celery-calculator-right";

// Generate scenario name based on position
export function getScenarioName(index: number): string {
  if (index === 0) return "Current Job";
  if (index === 1) return "New Job";
  // Third+ scenarios: New Job B, New Job C, etc.
  const letter = String.fromCharCode(64 + index); // 2->B, 3->C, etc.
  return `New Job ${letter}`;
}

/* A name read off the inputs by scenarioAutoName: "$50/hr in Ontario",
   "€9,000/mo in Quebec", or "£60/hr" where there is no region. */
const RATE_NAME = /^\S{0,3}[\d.,]+\/(hr|yr|mo)( in .+)?$/;

/* Names the app hands out itself: the positional defaults and the rate
   names above. Anything else was typed by the user. */
const POSITIONAL_NAME = /^(Current Job|New Job( [A-Z])?|Job [A-Z]|Untitled)$/;

/** True for a name the app derived from the inputs, which should follow them. */
export function hasRateName(scenario: SavedScenario): boolean {
  return !scenario.nameIsCustom && RATE_NAME.test(scenario.name);
}

/* A scenario still carrying a rate name keeps it in step with its inputs:
   switching to a salary, another currency or another province must not
   leave a tab called "$45/hr in Ontario" over a $90,000 salary in Quebec. */
function withFreshName(scenario: SavedScenario): SavedScenario {
  if (!hasRateName(scenario)) return scenario;
  const name = scenarioAutoName(scenario.state);
  return name && name !== scenario.name ? { ...scenario, name } : scenario;
}

/** True once the user has named the scenario; such a name is never replaced. */
export function hasCustomName(scenario: SavedScenario): boolean {
  return (
    scenario.nameIsCustom ??
    !(POSITIONAL_NAME.test(scenario.name) || RATE_NAME.test(scenario.name))
  );
}

/** The fields that follow the user's location rather than a single job. */
function locationOf(
  state: CalculatorState,
): Pick<
  CalculatorState,
  "country" | "region" | "taxYear" | "currency" | "holidaysPerYear"
> {
  return {
    country: state.country,
    region: state.region,
    taxYear: state.taxYear,
    currency: state.currency,
    holidaysPerYear: state.holidaysPerYear,
  };
}

function readLegacyState(): CalculatorState | null {
  try {
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY_LEFT);
    return legacy
      ? normalizeState(JSON.parse(legacy) as Partial<CalculatorState>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Scenarios for this session: the saved ones if there are any, otherwise a
 * fresh "Current Job" / "New Job" pair.
 *
 * `freshDefaults` (the location guessed from the browser) is applied only on
 * that fresh path. Saved scenarios already carry the location the user chose,
 * and a guess must never overwrite a choice.
 */
function initialScenarios(
  freshDefaults?: () => Partial<CalculatorState>,
): SavedScenario[] {
  const saved = loadScenarios();
  if (saved.length > 0) return saved;

  const first =
    readLegacyState() ??
    normalizeState({ ...DEFAULT_STATE, ...freshDefaults?.() });
  const second = normalizeState({ ...DEFAULT_STATE, ...locationOf(first) });
  const now = Date.now();
  return [first, second].map((state, index) => ({
    id: generateId(),
    name: getScenarioName(index),
    state,
    createdAt: now,
    updatedAt: now,
  }));
}

function loadScenarios(): SavedScenario[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (s: unknown): s is SavedScenario =>
            typeof s === "object" &&
            s !== null &&
            typeof (s as SavedScenario).id === "string" &&
            typeof (s as SavedScenario).state === "object",
        )
        .map((scenario) => ({
          ...scenario,
          name: typeof scenario.name === "string" ? scenario.name : "Untitled",
          state: normalizeState(scenario.state),
        }));
    }
  } catch {
    // Invalid data, start fresh
  }
  return [];
}

function persistScenarios(scenarios: SavedScenario[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scenarios));
}

function normalizeState(
  state: CalculatorState | Partial<CalculatorState>,
): CalculatorState {
  const merged = {
    ...DEFAULT_STATE,
    ...state,
    extrasTaxTreatment: {
      ...DEFAULT_STATE.extrasTaxTreatment,
      ...(state as CalculatorState).extrasTaxTreatment,
    },
  };

  // Sanitize numeric fields — guard against NaN/Infinity from corrupt localStorage
  const numericDefaults: Partial<Record<keyof CalculatorState, number>> = {
    hourlyRate: DEFAULT_STATE.hourlyRate,
    hoursPerDay: DEFAULT_STATE.hoursPerDay,
    daysPerWeek: DEFAULT_STATE.daysPerWeek,
    holidaysPerYear: DEFAULT_STATE.holidaysPerYear,
    ptoDays: DEFAULT_STATE.ptoDays,
    sickDays: DEFAULT_STATE.sickDays,
    targetSalary: DEFAULT_STATE.targetSalary,
    monthlyRetainer: DEFAULT_STATE.monthlyRetainer,
    expectedHoursMin: DEFAULT_STATE.expectedHoursMin,
    expectedHoursMax: DEFAULT_STATE.expectedHoursMax,
    fixedMonthlyHours: DEFAULT_STATE.fixedMonthlyHours,
    traderMargin: DEFAULT_STATE.traderMargin,
    annualBonus: DEFAULT_STATE.annualBonus,
    signOnBonus: DEFAULT_STATE.signOnBonus,
    signOnYears: DEFAULT_STATE.signOnYears,
    stipendAnnual: DEFAULT_STATE.stipendAnnual,
    employerMatchAnnual: DEFAULT_STATE.employerMatchAnnual,
    equityAnnualValue: DEFAULT_STATE.equityAnnualValue,
    equityGrantValue: DEFAULT_STATE.equityGrantValue,
    equityVestYears: DEFAULT_STATE.equityVestYears,
    equityCliffMonths: DEFAULT_STATE.equityCliffMonths,
  };

  for (const [key, fallback] of Object.entries(numericDefaults)) {
    const val = merged[key as keyof CalculatorState];
    if (typeof val !== "number" || !Number.isFinite(val)) {
      (merged as Record<string, unknown>)[key] = fallback;
    }
  }

  // Sanitize enum/string fields
  const validCurrencies: Currency[] = [
    "CAD",
    "USD",
    "EUR",
    "GBP",
    "AUD",
    "NZD",
    "CHF",
    "JPY",
    "INR",
    "BRL",
    "MXN",
    "SGD",
    "HKD",
    "SEK",
    "NOK",
    "DKK",
    "PLN",
    "CZK",
    "ILS",
    "ZAR",
  ];
  if (!validCurrencies.includes(merged.currency)) {
    merged.currency = DEFAULT_STATE.currency;
  }
  if (!validCurrencies.includes(merged.displayCurrency)) {
    merged.displayCurrency = DEFAULT_STATE.displayCurrency;
  }

  const validCountries: Array<"CA" | "US" | "OTHER"> = ["CA", "US", "OTHER"];
  if (!validCountries.includes(merged.country)) {
    merged.country = DEFAULT_STATE.country;
  }

  const validEmploymentTypes: EmploymentType[] = [
    "contractor-hourly",
    "contractor-retainer",
    "employee-hourly",
    "employee-salary",
  ];
  if (!validEmploymentTypes.includes(merged.employmentType)) {
    merged.employmentType = DEFAULT_STATE.employmentType;
  }

  const validCalcModes: Array<"hourlyToSalary" | "salaryToHourly"> = [
    "hourlyToSalary",
    "salaryToHourly",
  ];
  if (!validCalcModes.includes(merged.calculationMode)) {
    merged.calculationMode = DEFAULT_STATE.calculationMode;
  }

  const validEquityModes: Array<"annual" | "vesting"> = ["annual", "vesting"];
  if (!validEquityModes.includes(merged.equityMode)) {
    merged.equityMode = DEFAULT_STATE.equityMode;
  }

  // An unset tax year means "the latest this place has"; drop anything else
  if (
    merged.taxYear !== undefined &&
    (typeof merged.taxYear !== "number" || !Number.isInteger(merged.taxYear))
  ) {
    delete merged.taxYear;
  }

  // Sanitize booleans
  const booleanFields: Array<keyof CalculatorState> = [
    "showTaxEstimate",
    "isSelfEmployed",
    "unlimitedPTO",
    "showCurrencyConversion",
    "useFixedMonthlyHours",
  ];
  for (const key of booleanFields) {
    if (typeof merged[key] !== "boolean") {
      (merged as Record<string, unknown>)[key] = DEFAULT_STATE[key];
    }
  }

  return merged;
}

export function useScenarios(freshDefaults?: () => Partial<CalculatorState>) {
  const [scenarios, setScenarios] = useState<SavedScenario[]>(() =>
    initialScenarios(freshDefaults),
  );
  // The first scenario ("Current Job" for a new visitor) starts active
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(
    () => scenarios[0]?.id ?? null,
  );

  // Persist whenever scenarios change
  useEffect(() => {
    persistScenarios(scenarios);
    // Any legacy data has been migrated into the scenarios just saved
    localStorage.removeItem(LEGACY_STORAGE_KEY_LEFT);
    localStorage.removeItem(LEGACY_STORAGE_KEY_RIGHT);
  }, [scenarios]);

  const saveScenario = useCallback(
    (state: CalculatorState, id?: string): string => {
      const now = Date.now();
      const normalizedState = normalizeState(state);

      setScenarios((prev) => {
        // If updating existing scenario
        if (id) {
          const existing = prev.find((s) => s.id === id);
          if (existing) {
            return prev.map((s) =>
              s.id === id
                ? {
                    ...s,
                    state: normalizedState,
                    updatedAt: now,
                  }
                : s,
            );
          }
        }

        // Create new scenario
        const newId = generateId();
        const newScenario: SavedScenario = {
          id: newId,
          name: getScenarioName(prev.length),
          state: normalizedState,
          createdAt: now,
          updatedAt: now,
        };

        // Add to end, enforce max limit (remove oldest)
        const updated = [...prev, newScenario];
        if (updated.length > MAX_SCENARIOS) {
          return updated.slice(0, MAX_SCENARIOS);
        }
        return updated;
      });

      return id ?? generateId();
    },
    [],
  );

  const loadScenario = useCallback(
    (id: string): CalculatorState | null => {
      const scenario = scenarios.find((s) => s.id === id);
      if (scenario) {
        setActiveScenarioId(id);
        return normalizeState(scenario.state);
      }
      return null;
    },
    [scenarios],
  );

  const deleteScenario = useCallback(
    (id: string): void => {
      setScenarios((prev) => {
        const updated = prev.filter((s) => s.id !== id);
        return updated;
      });

      // If we deleted the active scenario, switch to first remaining or null
      if (activeScenarioId === id) {
        setScenarios((prev) => {
          setActiveScenarioId(prev.length > 0 ? prev[0].id : null);
          return prev;
        });
      }
    },
    [activeScenarioId],
  );

  // A name the user typed. It sticks: suggestions no longer replace it.
  const renameScenario = useCallback((id: string, name: string): void => {
    setScenarios((prev) =>
      prev.map((s) => (s.id === id ? { ...s, name, nameIsCustom: true } : s)),
    );
  }, []);

  // A name derived from the inputs. Ignored once the user has named the tab.
  const suggestScenarioName = useCallback((id: string, name: string): void => {
    setScenarios((prev) =>
      prev.map((s) => (s.id === id && !hasCustomName(s) ? { ...s, name } : s)),
    );
  }, []);

  /* Returns the new scenario's id, or null at the cap. It used to hand back
     (and activate) an id even when the list was full and the scenario had
     been dropped, which left no scenario active at all. */
  const createScenario = useCallback(
    (baseState?: CalculatorState): string | null => {
      if (scenarios.length >= MAX_SCENARIOS) return null;

      const now = Date.now();
      const newId = generateId();

      setScenarios((prev) => {
        if (prev.length >= MAX_SCENARIOS) return prev;
        /* A new job is still taxed where the user lives, so it starts from
           the current location and currency rather than the app defaults. */
        const current = prev.find((s) => s.id === activeScenarioId) ?? prev[0];
        const state = normalizeState(
          baseState ?? {
            ...DEFAULT_STATE,
            ...(current ? locationOf(current.state) : {}),
          },
        );
        return [
          ...prev,
          {
            id: newId,
            name: getScenarioName(prev.length),
            state,
            createdAt: now,
            updatedAt: now,
          },
        ];
      });

      setActiveScenarioId(newId);
      return newId;
    },
    [activeScenarioId, scenarios.length],
  );

  const getActiveScenario = useCallback((): SavedScenario | null => {
    if (!activeScenarioId) return null;
    return scenarios.find((s) => s.id === activeScenarioId) ?? null;
  }, [scenarios, activeScenarioId]);

  const updateActiveScenario = useCallback(
    (state: CalculatorState): void => {
      if (!activeScenarioId) return;

      setScenarios((prev) =>
        prev.map((s) =>
          s.id === activeScenarioId
            ? withFreshName({
                ...s,
                state: normalizeState(state),
                updatedAt: Date.now(),
              })
            : s,
        ),
      );
    },
    [activeScenarioId],
  );

  const updateAllScenarios = useCallback(
    (updates: Partial<CalculatorState>): void => {
      setScenarios((prev) =>
        prev.map((s) =>
          withFreshName({
            ...s,
            state: { ...s.state, ...updates },
            updatedAt: Date.now(),
          }),
        ),
      );
    },
    [],
  );

  return {
    scenarios,
    activeScenarioId,
    setActiveScenarioId,
    saveScenario,
    loadScenario,
    deleteScenario,
    renameScenario,
    suggestScenarioName,
    createScenario,
    getActiveScenario,
    updateActiveScenario,
    updateAllScenarios,
  };
}

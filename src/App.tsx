import {
  useState,
  useEffect,
  useCallback,
  useRef,
  lazy,
  Suspense,
} from "react";

/* Calculator and CompareView are the only things that still pull in the
   animation library (directly and via AnimatedNumber). Loading them lazily
   keeps ~426 KB of it out of the entry chunk, so the first screen renders
   without waiting for code it does not use. Both are warmed on mount below,
   so the fallback is rarely seen. */
const Calculator = lazy(() =>
  import("@/components/Calculator").then((m) => ({ default: m.Calculator })),
);
const CompareView = lazy(() =>
  import("@/components/CompareView").then((m) => ({ default: m.CompareView })),
);
import { ThemeToggle } from "@/components/ThemeToggle";
import { FooterContent } from "@/components/FooterContent";
import {
  useScenarios,
  getScenarioName,
  MAX_SCENARIOS,
} from "@/hooks/useScenarios";
import { TAGLINE } from "@/lib/brand";
import { analytics } from "@/lib/analytics";
import { useTheme } from "@/hooks/useTheme";
import { DEFAULT_STATE, type CalculatorState, type Currency } from "@/types";

// Currency options for the "another country" selection
const CURRENCY_OPTIONS: { value: Currency; label: string }[] = [
  { value: "USD", label: "US dollars" },
  { value: "CAD", label: "Canadian dollars" },
  { value: "EUR", label: "euros" },
  { value: "GBP", label: "British pounds" },
  { value: "AUD", label: "Australian dollars" },
  { value: "NZD", label: "New Zealand dollars" },
  { value: "CHF", label: "Swiss francs" },
  { value: "JPY", label: "Japanese yen" },
  { value: "INR", label: "Indian rupees" },
  { value: "BRL", label: "Brazilian reais" },
  { value: "MXN", label: "Mexican pesos" },
  { value: "SGD", label: "Singapore dollars" },
  { value: "HKD", label: "Hong Kong dollars" },
  { value: "SEK", label: "Swedish kronor" },
  { value: "NOK", label: "Norwegian kroner" },
  { value: "DKK", label: "Danish kroner" },
  { value: "PLN", label: "Polish zloty" },
  { value: "CZK", label: "Czech koruna" },
  { value: "ILS", label: "Israeli shekels" },
  { value: "ZAR", label: "South African rand" },
];
import { Pencil, Plus, X } from "lucide-react";
import { CeleryMark } from "@/components/CeleryMark";
import { countries, getCountry, getHolidayCount } from "@/data/holidays-2026";
import { availableTaxYears, resolveTaxYear } from "@/data/tax";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/* Inline selects for the onboarding sentence: the choice reads as a word in
   the sentence, underlined in green, not as a form field. */
const INLINE_SELECT =
  "inline-flex h-auto w-auto gap-1 rounded-none border-0 border-b-2 border-primary bg-transparent px-0.5 py-0 text-[length:inherit] font-semibold text-primary shadow-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-transparent dark:hover:bg-transparent data-[size=default]:h-auto [&_svg]:size-5 [&_svg]:text-primary [&_svg]:opacity-100";

/* The location selects in the nav: plain text until hovered or focused. */
const NAV_SELECT =
  "h-8 w-auto gap-1 border-0 bg-transparent px-1.5 text-sm font-medium shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted data-[size=default]:h-8";

type ViewMode = "calculator" | "compare";

// Detect country from browser locale, languages list, and timezone
function detectCountryFromLocale(): "CA" | "US" {
  try {
    // Check all browser languages for a CA region tag (e.g. "en-CA", "fr-CA")
    const langs = navigator.languages ?? [navigator.language ?? "en-US"];
    for (const lang of langs) {
      const region = lang.split("-")[1]?.toUpperCase();
      if (region === "CA") return "CA";
    }

    // Fallback: check timezone — all Canadian zones start with "America/" but
    // use city names that are unambiguously Canadian
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    const canadianTzCities = [
      "Toronto",
      "Vancouver",
      "Edmonton",
      "Winnipeg",
      "Halifax",
      "St_Johns",
      "Regina",
      "Whitehorse",
      "Yellowknife",
      "Iqaluit",
      "Moncton",
      "Montreal",
      "Nipigon",
      "Thunder_Bay",
      "Rainy_River",
      "Dawson",
      "Dawson_Creek",
      "Creston",
      "Swift_Current",
      "Rankin_Inlet",
      "Resolute",
      "Glace_Bay",
      "Goose_Bay",
      "Blanc-Sablon",
      "Cambridge_Bay",
      "Inuvik",
      "Pangnirtung",
      "Atikokan",
    ];
    const tzCity = tz.split("/").pop() ?? "";
    if (canadianTzCities.includes(tzCity)) return "CA";
  } catch {
    // Fall back to US
  }
  return "US";
}

/* Starting location for a visitor with nothing saved. Passed to useScenarios,
   which applies it only when it creates the first scenarios: once a location
   has been saved, the browser locale is never consulted again. */
function detectLocationDefaults(): Partial<CalculatorState> {
  const country = detectCountryFromLocale();
  const region = country === "CA" ? "ON" : "CA";
  return {
    country,
    region,
    currency:
      getCountry(country)?.currency ?? (country === "CA" ? "CAD" : "USD"),
    holidaysPerYear: getHolidayCount(country, region),
  };
}

function App() {
  // Initialize theme early so it applies to all screens including onboarding
  useTheme();

  const {
    scenarios,
    activeScenarioId,
    setActiveScenarioId,
    createScenario,
    deleteScenario,
    renameScenario,
    suggestScenarioName,
    updateActiveScenario,
    getActiveScenario,
    updateAllScenarios,
  } = useScenarios(detectLocationDefaults);

  const [viewMode, setViewMode] = useState<ViewMode>("calculator");
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [locationConfirmed, setLocationConfirmed] = useState(() => {
    return localStorage.getItem("celery-location-confirmed") === "true";
  });

  /* "Saved" is said once per visit, after the first burst of edits. It used
     to pop up a second after every keystroke, which is a lot of reassurance
     for a page that saves all the time. */
  const [showSaved, setShowSaved] = useState(false);
  const savedShownRef = useRef(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Tab buttons by scenario id, so focus can go back to a tab after a rename
     or to its neighbour after a delete. */
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const focusTabRef = useRef<string | null>(null);

  /* Warm the lazy view chunks once the first screen is up. The onboarding
     screen does not need them, but the very next thing a visitor does is
     leave it, so fetching them during idle means the Suspense fallback is
     rarely seen. */
  useEffect(() => {
    const warm = () => {
      void import("@/components/Calculator");
      void import("@/components/CompareView");
    };
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(warm, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const t = setTimeout(warm, 300);
    return () => clearTimeout(t);
  }, []);

  /* The tab strip scrolls sideways when the tabs outgrow it. Each edge fades
     only while there is more to scroll to on that side, so a strip at rest
     shows its first tab whole and a scrolled one never ends in half a
     letter. */
  const tabStripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = tabStripRef.current;
    if (!strip) return;
    const update = () => {
      const start = strip.scrollLeft > 1;
      const end = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
      const mask =
        start || end
          ? `linear-gradient(to right, transparent, #000 ${start ? 20 : 0}px, #000 calc(100% - ${end ? 20 : 0}px), transparent)`
          : "";
      strip.style.maskImage = mask;
      strip.style.setProperty("-webkit-mask-image", mask);
    };
    update();
    strip.addEventListener("scroll", update, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(strip);
    return () => {
      strip.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [scenarios, activeScenarioId, editingTabId, viewMode, locationConfirmed]);

  // The active tab is always scrolled into the visible part of the strip
  useEffect(() => {
    if (!activeScenarioId) return;
    tabRefs.current
      .get(activeScenarioId)
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeScenarioId, scenarios.length]);

  // A rename that came from the keyboard hands focus back to its tab
  useEffect(() => {
    if (editingTabId || !focusTabRef.current) return;
    tabRefs.current.get(focusTabRef.current)?.focus();
    focusTabRef.current = null;
  }, [editingTabId]);

  // Get current state from active scenario
  const activeScenario = getActiveScenario();
  const currentState = activeScenario?.state ?? DEFAULT_STATE;

  // Debounced auto-save handler
  const handleStateChange = useCallback(
    (newState: CalculatorState) => {
      updateActiveScenario(newState);

      if (newState.currency !== currentState.currency) {
        analytics.currencySwitched(newState);
      }

      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }

      debounceRef.current = setTimeout(() => {
        // Once per burst of edits, not once per keystroke
        analytics.calculationChanged(newState);

        if (savedShownRef.current) return;
        savedShownRef.current = true;
        setShowSaved(true);
        saveTimeoutRef.current = setTimeout(() => {
          setShowSaved(false);
        }, 4000);
      }, 1000);
    },
    [updateActiveScenario, currentState.currency],
  );

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    },
    [],
  );

  const handleSelectScenario = useCallback(
    (id: string) => {
      setActiveScenarioId(id);
      setViewMode("calculator");
    },
    [setActiveScenarioId],
  );

  const atScenarioCap = scenarios.length >= MAX_SCENARIOS;

  const handleCreateScenario = useCallback(() => {
    const newId = createScenario();
    if (!newId) return;
    // Auto-enter edit mode for the new tab, showing the name it was given
    setEditingTabId(newId);
    setEditingName(getScenarioName(scenarios.length));
    focusTabRef.current = newId;
    setViewMode("calculator");
    analytics.scenarioAdded(scenarios.length + 1);
  }, [createScenario, scenarios.length]);

  const startRename = useCallback((id: string, currentName: string) => {
    setEditingTabId(id);
    setEditingName(currentName);
    focusTabRef.current = id;
  }, []);

  /* Commit the rename field. A name left as it was is not a rename, so it
     does not mark the scenario as user-named. */
  const commitRename = useCallback(
    (id: string, currentName: string) => {
      const name = editingName.trim();
      if (name && name !== currentName) renameScenario(id, name);
      setEditingTabId(null);
    },
    [editingName, renameScenario],
  );

  const handleOpenCompare = useCallback(() => {
    setViewMode("compare");
    analytics.compareOpened(scenarios.length);
  }, [scenarios.length]);

  const handleDeleteScenario = useCallback(
    (id: string) => {
      if (scenarios.length <= 1) return;
      deleteScenario(id);
      // The first remaining tab becomes active; send keyboard focus there
      const next = scenarios.find((s) => s.id !== id);
      if (next) {
        requestAnimationFrame(() => tabRefs.current.get(next.id)?.focus());
      }
    },
    [deleteScenario, scenarios],
  );

  // Remember last-selected region per country
  const lastRegionRef = useRef<Record<string, string>>({
    CA: currentState.country === "CA" ? currentState.region : "ON",
    US: currentState.country === "US" ? currentState.region : "CA",
  });

  // Location change handlers (updates all scenarios)
  const handleCountryChange = useCallback(
    (country: "CA" | "US" | "OTHER") => {
      // Save current region before switching
      if (currentState.country !== "OTHER" && currentState.region) {
        lastRegionRef.current[currentState.country] = currentState.region;
      }

      if (country === "OTHER") {
        // For "Other" countries, keep current currency but clear region/tax
        updateAllScenarios({
          country,
          region: "",
          holidaysPerYear: 0,
        });
      } else {
        const countryData = getCountry(country);
        const region =
          lastRegionRef.current[country] ?? (country === "CA" ? "ON" : "CA");
        const holidays = getHolidayCount(country, region);
        updateAllScenarios({
          country,
          region,
          currency: countryData?.currency ?? "CAD",
          holidaysPerYear: holidays,
        });
      }
    },
    [currentState.country, currentState.region, updateAllScenarios],
  );

  // Currency change handler for "Other" countries
  const handleCurrencyChange = useCallback(
    (currency: string) => {
      updateAllScenarios({ currency: currency as Currency });
      analytics.currencySwitched({
        ...currentState,
        currency: currency as Currency,
      });
    },
    [updateAllScenarios, currentState],
  );

  const handleRegionChange = useCallback(
    (region: string) => {
      const holidays = getHolidayCount(currentState.country, region);
      updateAllScenarios({ region, holidaysPerYear: holidays });
    },
    [currentState.country, updateAllScenarios],
  );

  /* The tax year follows the location: every scenario uses the same one.
     A place is offered only the years it has verified data for. */
  const taxYears =
    currentState.country === "OTHER"
      ? []
      : availableTaxYears(currentState.country, currentState.region);
  const taxYear = resolveTaxYear(
    currentState.country,
    currentState.region,
    currentState.taxYear,
  );
  const handleTaxYearChange = useCallback(
    (year: string) => updateAllScenarios({ taxYear: Number(year) }),
    [updateAllScenarios],
  );

  const handleConfirmLocation = useCallback(() => {
    localStorage.setItem("celery-location-confirmed", "true");
    setLocationConfirmed(true);
    analytics.onboardingCompleted(currentState);
  }, [currentState]);

  const currentCountry = getCountry(currentState.country);
  const canCompare = scenarios.length >= 2;
  const regionWord = currentState.country === "CA" ? "province" : "state";

  const countryItems = (
    <>
      {countries.map((c) => (
        <SelectItem key={c.code} value={c.code}>
          {c.name}
        </SelectItem>
      ))}
      <SelectItem value="OTHER">another country</SelectItem>
    </>
  );
  const regionItems = currentCountry?.regions.map((r) => (
    <SelectItem key={r.code} value={r.code}>
      {r.name}
    </SelectItem>
  ));

  /* First visit: one sentence to finish. The location it sets is saved as it
     is chosen, so a reload before confirming keeps it. */
  if (!locationConfirmed) {
    return (
      /* A landmark here as well as on the main view: a first-time visitor
         (and so any cold Lighthouse run) only ever sees this branch. */
      <main className="flex min-h-screen items-center bg-background px-5 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-xl">
          <div className="flex items-center gap-2">
            <CeleryMark className="size-12 shrink-0" />
            <h1 className="font-mono text-4xl font-bold tracking-tight text-primary">
              celery
            </h1>
          </div>
          <p className="mt-2 text-muted-foreground">{TAGLINE}</p>

          <p className="mt-12 text-2xl leading-[1.9] font-medium sm:text-3xl sm:leading-[1.8]">
            I pay tax in{" "}
            {/* Each clause stays on one line, so a narrow screen breaks the
                sentence between clauses and never strands the comma. */}
            <span className="whitespace-nowrap">
              <Select
                value={currentState.country}
                onValueChange={handleCountryChange}
              >
                <SelectTrigger
                  className={INLINE_SELECT}
                  aria-label="Select country"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>{countryItems}</SelectContent>
              </Select>
              ,
            </span>{" "}
            {currentState.country !== "OTHER" ? (
              <span className="whitespace-nowrap">
                in{" "}
                <Select
                  value={currentState.region}
                  onValueChange={handleRegionChange}
                >
                  <SelectTrigger
                    className={INLINE_SELECT}
                    aria-label={`Select ${regionWord}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>{regionItems}</SelectContent>
                </Select>
                .
              </span>
            ) : (
              <span className="whitespace-nowrap">
                paid in{" "}
                <Select
                  value={currentState.currency}
                  onValueChange={handleCurrencyChange}
                >
                  <SelectTrigger
                    className={INLINE_SELECT}
                    aria-label="Select currency"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                .
              </span>
            )}
          </p>

          <button
            onClick={handleConfirmLocation}
            className="mt-10 rounded-md bg-primary px-5 py-3 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            Show my take-home
          </button>

          <div className="mt-12 space-y-1 border-t border-rule pt-4 text-sm text-muted-foreground">
            <p>
              {currentState.country === "OTHER"
                ? "Celery only estimates tax for the US and Canada. Elsewhere you get pay before tax."
                : `${taxYear} brackets, single filer. An estimate, not tax advice.`}
            </p>
            <p>
              Your figures stay in your browser. Anonymous usage analytics are
              collected.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        {/* Header */}
        <header className="mb-5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-x-4">
            <div className="flex items-center gap-1">
              <CeleryMark className="size-8 shrink-0" />
              <h1 className="font-mono text-2xl leading-none font-bold tracking-tight text-primary">
                celery
              </h1>
            </div>
            <p className="hidden truncate pt-1 text-sm text-muted-foreground md:block">
              {TAGLINE}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span role="status" className="text-xs text-muted-foreground">
              {showSaved && (
                <span className="celery-fade">Saved in this browser</span>
              )}
            </span>
            <ThemeToggle />
          </div>
        </header>

        {/* Tab Navigation. One row from lg up. Below that the location
            selector takes its own row above the tabs, and the tab strip
            scrolls sideways on its own if there are more tabs than fit, so
            the page itself never grows wider than the viewport. */}
        <nav className="mb-6" aria-label="Scenarios and location">
          <div className="flex flex-wrap items-center gap-x-1 border-b border-rule">
            {/* Scenario tabs. ph-no-capture: tab names can carry a rate, so
                clicks here are not sent to analytics at all. */}
            <div
              ref={tabStripRef}
              className="ph-no-capture -mb-px flex min-w-0 flex-1 items-center overflow-x-auto [scrollbar-width:none] lg:flex-[0_1_auto] [&::-webkit-scrollbar]:hidden"
            >
              {scenarios.map((scenario, index) => {
                const isActive =
                  scenario.id === activeScenarioId && viewMode === "calculator";
                const isEditing = editingTabId === scenario.id;
                const displayName =
                  scenario.name || `Job ${String.fromCharCode(65 + index)}`;

                return (
                  <div
                    key={scenario.id}
                    className={`group relative flex shrink-0 items-center border-b-2 text-sm font-medium ${
                      isActive
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        aria-label="Scenario name"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        // Select the current name so typing replaces it
                        onFocus={(e) => e.target.select()}
                        onBlur={() => commitRename(scenario.id, displayName)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            commitRename(scenario.id, displayName);
                          } else if (e.key === "Escape") {
                            setEditingTabId(null);
                          }
                        }}
                        autoFocus
                        className="mx-3 my-2 w-44 max-w-[200px] border-b border-primary bg-transparent py-0.5 text-foreground outline-none"
                      />
                    ) : (
                      /* A real button: Tab reaches it, Enter or Space selects
                         it, F2 renames it. Double-click still renames too. */
                      <button
                        type="button"
                        ref={(el) => {
                          if (el) tabRefs.current.set(scenario.id, el);
                          else tabRefs.current.delete(scenario.id);
                        }}
                        title={displayName}
                        aria-current={isActive ? "true" : undefined}
                        aria-keyshortcuts="F2"
                        onClick={() => handleSelectScenario(scenario.id)}
                        onDoubleClick={() =>
                          startRename(scenario.id, displayName)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "F2") {
                            e.preventDefault();
                            startRename(scenario.id, displayName);
                          }
                        }}
                        className={`block max-w-[220px] truncate rounded-sm py-2.5 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
                          isActive ? "pr-1" : "pr-3"
                        }`}
                      >
                        {displayName}
                      </button>
                    )}
                    {/* Rename and delete sit on the active tab, where touch
                        and keyboard can both reach them. */}
                    {isActive && !isEditing && (
                      <span className="flex items-center pr-1">
                        <button
                          type="button"
                          onClick={() => startRename(scenario.id, displayName)}
                          aria-label={`Rename ${displayName}`}
                          className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <Pencil className="size-3" aria-hidden="true" />
                        </button>
                        {scenarios.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteScenario(scenario.id)}
                            aria-label={`Delete ${displayName}`}
                            className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            <X className="size-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Add tab button */}
              <button
                type="button"
                onClick={handleCreateScenario}
                aria-disabled={atScenarioCap}
                className="flex shrink-0 items-center gap-1 rounded-sm px-3 py-2.5 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                aria-label={
                  atScenarioCap
                    ? `Add scenario (limit of ${MAX_SCENARIOS} reached)`
                    : "Add scenario"
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Add</span>
              </button>
            </div>

            {/* Spacer */}
            <div className="hidden flex-1 lg:block" />

            {/* Location selector */}
            <div className="order-first flex w-full min-w-0 items-center gap-1 py-1 lg:order-none lg:w-auto">
              <span className="shrink-0 text-sm text-muted-foreground">
                I pay tax in
              </span>
              <Select
                value={currentState.country}
                onValueChange={handleCountryChange}
              >
                <SelectTrigger aria-label="Country" className={NAV_SELECT}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>{countryItems}</SelectContent>
              </Select>
              {/* Show region dropdown for CA/US only */}
              {currentState.country !== "OTHER" && (
                <Select
                  value={currentState.region}
                  onValueChange={handleRegionChange}
                >
                  <SelectTrigger
                    aria-label={
                      currentState.country === "CA" ? "Province" : "State"
                    }
                    /* A long name ("Newfoundland & Labrador" on a phone)
                        ends in an ellipsis, not half a letter. */
                    className={`${NAV_SELECT} min-w-0 shrink *:data-[slot=select-value]:block! *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>{regionItems}</SelectContent>
                </Select>
              )}
              {/* Tax year, where this place has more than one */}
              {taxYears.length > 1 && taxYear !== null && (
                <Select
                  value={String(taxYear)}
                  onValueChange={handleTaxYearChange}
                >
                  <SelectTrigger
                    aria-label="Tax year"
                    data-testid="tax-year"
                    className={`${NAV_SELECT} shrink-0 font-mono`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {taxYears.map((year) => (
                      <SelectItem key={year} value={String(year)}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {/* Show currency dropdown for Other countries */}
              {currentState.country === "OTHER" && (
                <Select
                  value={currentState.currency}
                  onValueChange={handleCurrencyChange}
                >
                  <SelectTrigger
                    aria-label="Currency"
                    className={`${NAV_SELECT} font-mono`}
                  >
                    <SelectValue>{currentState.currency}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.value}, {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Compare tab */}
            {canCompare && (
              <button
                type="button"
                onClick={handleOpenCompare}
                aria-current={viewMode === "compare" ? "true" : undefined}
                className={`-mb-px shrink-0 rounded-sm border-b-2 px-3 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
                  viewMode === "compare"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                Compare
              </button>
            )}
          </div>
        </nav>

        {/* Main Content */}
        <main>
          <Suspense fallback={<div className="min-h-[60vh]" aria-hidden />}>
            {viewMode === "calculator" ? (
              <Calculator
                key="calculator"
                state={currentState}
                onChange={handleStateChange}
                onAutoName={(name) => {
                  if (activeScenarioId) {
                    suggestScenarioName(activeScenarioId, name);
                  }
                }}
              />
            ) : (
              <CompareView key="compare" scenarios={scenarios} />
            )}
          </Suspense>
        </main>

        <FooterContent />
      </div>
    </div>
  );
}

export default App;

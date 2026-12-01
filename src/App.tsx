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
import { useScenarios, getScenarioName } from "@/hooks/useScenarios";
import { analytics } from "@/lib/analytics";
import { useTheme } from "@/hooks/useTheme";
import { DEFAULT_STATE, type CalculatorState, type Currency } from "@/types";

// Currency options for "Other" country selection
const CURRENCY_OPTIONS: { value: Currency; label: string; flag: string }[] = [
  { value: "USD", label: "US Dollar", flag: "🇺🇸" },
  { value: "CAD", label: "Canadian Dollar", flag: "🇨🇦" },
  { value: "EUR", label: "Euro", flag: "🇪🇺" },
  { value: "GBP", label: "British Pound", flag: "🇬🇧" },
  { value: "AUD", label: "Australian Dollar", flag: "🇦🇺" },
  { value: "NZD", label: "New Zealand Dollar", flag: "🇳🇿" },
  { value: "CHF", label: "Swiss Franc", flag: "🇨🇭" },
  { value: "JPY", label: "Japanese Yen", flag: "🇯🇵" },
  { value: "INR", label: "Indian Rupee", flag: "🇮🇳" },
  { value: "BRL", label: "Brazilian Real", flag: "🇧🇷" },
  { value: "MXN", label: "Mexican Peso", flag: "🇲🇽" },
  { value: "SGD", label: "Singapore Dollar", flag: "🇸🇬" },
  { value: "HKD", label: "Hong Kong Dollar", flag: "🇭🇰" },
  { value: "SEK", label: "Swedish Krona", flag: "🇸🇪" },
  { value: "NOK", label: "Norwegian Krone", flag: "🇳🇴" },
  { value: "DKK", label: "Danish Krone", flag: "🇩🇰" },
  { value: "PLN", label: "Polish Zloty", flag: "🇵🇱" },
  { value: "CZK", label: "Czech Koruna", flag: "🇨🇿" },
  { value: "ILS", label: "Israeli Shekel", flag: "🇮🇱" },
  { value: "ZAR", label: "South African Rand", flag: "🇿🇦" },
];
import { Check, Plus, X, BarChart3, MapPin } from "lucide-react";
import { countries, getCountry, getHolidayCount } from "@/data/holidays-2026";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

  // Auto-save indicator
  const [showSaved, setShowSaved] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        setShowSaved(true);
        // Once per burst of edits, not once per keystroke
        analytics.calculationChanged(newState);

        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current);
        }
        saveTimeoutRef.current = setTimeout(() => {
          setShowSaved(false);
        }, 1500);
      }, 1000);
    },
    [updateActiveScenario, currentState.currency],
  );

  const handleSelectScenario = useCallback(
    (id: string) => {
      setActiveScenarioId(id);
      setViewMode("calculator");
    },
    [setActiveScenarioId],
  );

  const handleCreateScenario = useCallback(() => {
    const newId = createScenario();
    // Auto-enter edit mode for the new tab, showing the name it was given
    setEditingTabId(newId);
    setEditingName(getScenarioName(scenarios.length));
    setViewMode("calculator");
    analytics.scenarioAdded(scenarios.length + 1);
  }, [createScenario, scenarios.length]);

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
    (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      if (scenarios.length > 1) {
        deleteScenario(id);
      }
    },
    [deleteScenario, scenarios.length],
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

  const handleConfirmLocation = useCallback(() => {
    localStorage.setItem("celery-location-confirmed", "true");
    setLocationConfirmed(true);
    analytics.onboardingCompleted(currentState);
  }, [currentState]);

  const currentCountry = getCountry(currentState.country);
  const canCompare = scenarios.length >= 2;

  // Show location confirmation screen for first-time users
  if (!locationConfirmed) {
    return (
      /* A landmark here as well as on the main view: a first-time visitor
         (and so any cold Lighthouse run) only ever sees this branch. */
      <main className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-8">
          <div className="space-y-4">
            <img
              src="/logo.webp"
              alt="Celery logo"
              width={136}
              height={160}
              className="h-16 w-auto mx-auto"
            />
            <h1 className="text-3xl font-semibold tracking-tight">Celery</h1>
            <p className="text-muted-foreground">The Salary Calculator</p>
          </div>

          <div className="bg-card border rounded-xl p-6 space-y-6 text-left">
            <div className="space-y-2">
              <h2 className="text-lg font-medium">Let's get started</h2>
              <p className="text-sm text-muted-foreground">
                First, tell us where you pay taxes so we can estimate your
                take-home pay using 2026 tax brackets. Results are estimates,
                not tax advice.
              </p>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Country</label>
                <Select
                  value={currentState.country}
                  onValueChange={handleCountryChange}
                >
                  <SelectTrigger className="w-full" aria-label="Select country">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {countries.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.flag} {c.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="OTHER">🌍 Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Show region dropdown for CA/US only */}
              {currentState.country !== "OTHER" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    {currentState.country === "CA" ? "Province" : "State"}
                  </label>
                  <Select
                    value={currentState.region}
                    onValueChange={handleRegionChange}
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-label={`Select ${currentState.country === "CA" ? "province" : "state"}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {currentCountry?.regions.map((r) => (
                        <SelectItem key={r.code} value={r.code}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Show currency picker for Other countries */}
              {currentState.country === "OTHER" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Currency</label>
                  <Select
                    value={currentState.currency}
                    onValueChange={handleCurrencyChange}
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-label="Select currency"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCY_OPTIONS.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.flag} {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Tax estimates are not available for this country
                  </p>
                </div>
              )}
            </div>

            <button
              onClick={handleConfirmLocation}
              className="w-full py-3 px-4 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors"
            >
              Calculate My Salary →
            </button>
          </div>

          <p className="text-xs text-muted-foreground">
            Your salary inputs are saved in your browser. Anonymous usage
            analytics (PostHog) are collected.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        {/* Header */}
        <header className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <img
              src="/logo.webp"
              alt="Celery logo"
              width={136}
              height={160}
              className="h-8 w-auto"
            />
            <h1 className="text-xl font-semibold tracking-tight">Celery</h1>
            <span className="text-sm text-muted-foreground hidden sm:inline mt-0.5">
              The Salary Calculator
            </span>
          </div>
          <div className="flex items-center gap-3">
            {showSaved && (
              <div className="celery-slide-in flex items-center gap-1 text-xs text-primary">
                <Check className="h-3 w-3" />
                Saved
              </div>
            )}
            <ThemeToggle />
          </div>
        </header>

        {/* Tab Navigation. One row from lg up. Below that the location
            selector takes its own row above the tabs, and the tab strip
            scrolls sideways on its own if there are more tabs than fit, so
            the page itself never grows wider than the viewport. */}
        <nav className="mb-6">
          <div className="flex flex-wrap items-center gap-x-1 border-b border-border">
            {/* Scenario tabs */}
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto lg:flex-none">
              {scenarios.map((scenario, index) => {
                const isActive =
                  scenario.id === activeScenarioId && viewMode === "calculator";
                const isEditing = editingTabId === scenario.id;
                const displayName =
                  scenario.name || `Job ${String.fromCharCode(65 + index)}`;

                return (
                  <div
                    key={scenario.id}
                    className={`
                    group relative shrink-0 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer
                    ${
                      isActive
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }
                  `}
                    onClick={() => handleSelectScenario(scenario.id)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingTabId(scenario.id);
                      setEditingName(displayName);
                    }}
                    title={displayName}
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
                        onClick={(e) => e.stopPropagation()}
                        autoFocus
                        className="bg-transparent border-b border-primary outline-none w-full max-w-[200px]"
                      />
                    ) : (
                      <span className="block truncate max-w-[200px]">
                        {displayName}
                      </span>
                    )}
                    {/* Delete button, top-right. Shown on hover or keyboard
                        focus, and always on the active tab: touch screens
                        have no hover, so there a tap selects the tab and
                        reveals it. */}
                    {scenarios.length > 1 && !isEditing && (
                      <button
                        onClick={(e) => handleDeleteScenario(scenario.id, e)}
                        className={`absolute top-0 right-0 p-0.5 rounded-full bg-muted hover:bg-destructive/20 hover:text-destructive transition-all group-hover:opacity-100 focus-visible:opacity-100 ${
                          isActive ? "opacity-100" : "opacity-0"
                        }`}
                        aria-label={`Delete ${displayName}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                    {/* Active indicator */}
                    {isActive && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                    )}
                  </div>
                );
              })}

              {/* Add tab button */}
              <button
                onClick={handleCreateScenario}
                className="flex shrink-0 items-center gap-1 px-3 py-2.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
                aria-label="Add scenario"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add</span>
              </button>
            </div>

            {/* Spacer */}
            <div className="hidden flex-1 lg:block" />

            {/* Location selector */}
            <div className="order-first flex w-full min-w-0 items-center gap-2 px-3 py-1.5 border-b-2 border-transparent lg:order-none lg:w-auto">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="text-xs text-muted-foreground hidden sm:inline">
                My location
              </span>
              <Select
                value={currentState.country}
                onValueChange={handleCountryChange}
              >
                <SelectTrigger
                  aria-label="Country"
                  className="h-7 w-[145px] text-xs border-0 bg-transparent px-2 focus:ring-0 focus:ring-offset-0"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {countries.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="OTHER">🌍 Other</SelectItem>
                </SelectContent>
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
                    className="h-7 w-auto min-w-[8rem] text-xs border-0 bg-transparent px-2 focus:ring-0 focus:ring-offset-0"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {currentCountry?.regions.map((r) => (
                      <SelectItem key={r.code} value={r.code}>
                        {r.name}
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
                    className="h-7 w-[90px] text-xs border-0 bg-transparent px-2 focus:ring-0 focus:ring-offset-0"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.flag} {c.value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Compare tab */}
            {canCompare && (
              <button
                onClick={handleOpenCompare}
                className={`
                  relative flex shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors
                  ${
                    viewMode === "compare"
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }
                `}
              >
                <BarChart3 className="h-4 w-4" />
                <span>Compare</span>
                {viewMode === "compare" && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                )}
              </button>
            )}
          </div>
        </nav>

        {/* Main Content */}
        <main>
          <Suspense fallback={<div className="min-h-[60vh]" aria-hidden />}>
            {viewMode === "calculator" ? (
              <div key="calculator" className="celery-fade-up">
                <Calculator
                  state={currentState}
                  onChange={handleStateChange}
                  onAutoName={(name) => {
                    if (activeScenarioId) {
                      suggestScenarioName(activeScenarioId, name);
                    }
                  }}
                />
              </div>
            ) : (
              <div key="compare" className="celery-fade-up">
                <CompareView scenarios={scenarios} />
              </div>
            )}
          </Suspense>
        </main>

        {/* Footer */}
        <FooterContent />
        <footer className="text-center mt-8 pb-4 text-[10px] text-muted-foreground">
          <p>2026 tax rates · Estimates only · Saved locally</p>
        </footer>
      </div>
    </div>
  );
}

export default App;

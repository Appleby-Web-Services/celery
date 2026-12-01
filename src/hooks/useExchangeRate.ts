import { useState, useEffect, useCallback } from "react";
import type { Currency, ExchangeRates, HistoricalRate } from "@/types";

const CACHE_KEY = "celery-exchange-rates";
const HISTORY_CACHE_KEY = "celery-exchange-history";
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

interface CachedRates {
  rates: ExchangeRates;
  fetchedAt: number;
}

interface CachedHistory {
  data: Record<string, HistoricalRate[]>; // keyed by "FROM-TO"
  fetchedAt: number;
}

// Fallback rates (approximate, relative to USD)
const FALLBACK_RATES: Record<Currency, number> = {
  USD: 1,
  CAD: 1.36,
  EUR: 0.92,
  GBP: 0.79,
  AUD: 1.55,
  NZD: 1.68,
  CHF: 0.88,
  JPY: 149.5,
  INR: 83.5,
  BRL: 4.97,
  MXN: 17.2,
  SGD: 1.34,
  HKD: 7.82,
  SEK: 10.5,
  NOK: 10.7,
  DKK: 6.85,
  PLN: 3.98,
  CZK: 22.8,
  ILS: 3.68,
  ZAR: 18.5,
};

export function useExchangeRate() {
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates | null>(
    null,
  );
  const [historicalData, setHistoricalData] = useState<
    Record<string, HistoricalRate[]>
  >({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* True when the live fetch failed and the hard-coded approximations above
     are standing in. The UI says so rather than presenting them as live. */
  const [usingFallbackRates, setUsingFallbackRates] = useState(false);

  const fetchRates = useCallback(async (force = false) => {
    // Check cache first
    if (!force) {
      try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
          const { rates, fetchedAt }: CachedRates = JSON.parse(cached);
          if (Date.now() - fetchedAt < CACHE_TTL) {
            setExchangeRates(rates);
            setUsingFallbackRates(false);
            return rates;
          }
        }
      } catch (e) {
        console.warn("Error reading cached exchange rates:", e);
      }
    }

    setLoading(true);
    setError(null);

    try {
      // Frankfurter (free, no key required, ECB data).
      //
      // The host is api.frankfurter.dev/v1. The old api.frankfurter.app now
      // answers with a 301 to it, and a browser will not follow a redirect on
      // a cross-origin fetch — the request fails CORS instead. That silently
      // broke every currency conversion on the deployed site: the console
      // showed ERR_FAILED and the UI just never got rates.
      // Note: API only supports: AUD, BGN, BRL, CAD, CHF, CNY, CZK, DKK, EUR, GBP, HKD, HUF, IDR, ILS, INR, ISK, JPY, KRW, MXN, MYR, NOK, NZD, PHP, PLN, RON, SEK, SGD, THB, TRY, USD, ZAR
      const currencies =
        "CAD,EUR,GBP,AUD,NZD,CHF,JPY,INR,BRL,MXN,SGD,HKD,SEK,NOK,DKK,PLN,CZK,ILS,ZAR";
      const response = await fetch(
        `https://api.frankfurter.dev/v1/latest?from=USD&to=${currencies}`,
      );

      if (!response.ok) {
        throw new Error("Failed to fetch exchange rates");
      }

      const data = await response.json();

      const rates: ExchangeRates = {
        rates: {
          USD: 1,
          CAD: data.rates?.CAD ?? FALLBACK_RATES.CAD,
          EUR: data.rates?.EUR ?? FALLBACK_RATES.EUR,
          GBP: data.rates?.GBP ?? FALLBACK_RATES.GBP,
          AUD: data.rates?.AUD ?? FALLBACK_RATES.AUD,
          NZD: data.rates?.NZD ?? FALLBACK_RATES.NZD,
          CHF: data.rates?.CHF ?? FALLBACK_RATES.CHF,
          JPY: data.rates?.JPY ?? FALLBACK_RATES.JPY,
          INR: data.rates?.INR ?? FALLBACK_RATES.INR,
          BRL: data.rates?.BRL ?? FALLBACK_RATES.BRL,
          MXN: data.rates?.MXN ?? FALLBACK_RATES.MXN,
          SGD: data.rates?.SGD ?? FALLBACK_RATES.SGD,
          HKD: data.rates?.HKD ?? FALLBACK_RATES.HKD,
          SEK: data.rates?.SEK ?? FALLBACK_RATES.SEK,
          NOK: data.rates?.NOK ?? FALLBACK_RATES.NOK,
          DKK: data.rates?.DKK ?? FALLBACK_RATES.DKK,
          PLN: data.rates?.PLN ?? FALLBACK_RATES.PLN,
          CZK: data.rates?.CZK ?? FALLBACK_RATES.CZK,
          ILS: data.rates?.ILS ?? FALLBACK_RATES.ILS,
          ZAR: data.rates?.ZAR ?? FALLBACK_RATES.ZAR,
        },
        timestamp: Date.now(),
      };

      // Cache the result
      const cacheData: CachedRates = { rates, fetchedAt: Date.now() };
      localStorage.setItem(CACHE_KEY, JSON.stringify(cacheData));

      setExchangeRates(rates);
      setUsingFallbackRates(false);
      return rates;
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : "Unknown error";
      setError(errorMessage);

      // Use fallback rates if fetch fails
      const fallbackRates: ExchangeRates = {
        rates: FALLBACK_RATES,
        timestamp: Date.now(),
      };
      setExchangeRates(fallbackRates);
      setUsingFallbackRates(true);
      return fallbackRates;
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchHistorical = useCallback(
    async (
      from: Currency,
      to: Currency,
      days: number = 365,
    ): Promise<HistoricalRate[]> => {
      const key = `${from}-${to}-${days}`;

      // Check cache first
      try {
        const cached = localStorage.getItem(HISTORY_CACHE_KEY);
        if (cached) {
          const { data, fetchedAt }: CachedHistory = JSON.parse(cached);
          if (Date.now() - fetchedAt < CACHE_TTL && data[key]) {
            setHistoricalData((prev) => ({ ...prev, [key]: data[key] }));
            return data[key];
          }
        }
      } catch (e) {
        console.warn("Error reading cached historical data:", e);
      }

      try {
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        const formatDate = (d: Date) => d.toISOString().split("T")[0];

        const response = await fetch(
          `https://api.frankfurter.dev/v1/${formatDate(startDate)}..${formatDate(endDate)}?from=${from}&to=${to}`,
        );

        if (!response.ok) {
          throw new Error("Failed to fetch historical rates");
        }

        const data = await response.json();

        const history: HistoricalRate[] = Object.entries(data.rates || {})
          .map(([date, rates]) => ({
            date,
            rate: (rates as Record<string, number>)[to] ?? 1,
          }))
          .sort((a, b) => a.date.localeCompare(b.date));

        // Update cache
        const existingCache = localStorage.getItem(HISTORY_CACHE_KEY);
        const existingData = existingCache
          ? JSON.parse(existingCache).data
          : {};
        const newCache: CachedHistory = {
          data: { ...existingData, [key]: history },
          fetchedAt: Date.now(),
        };
        localStorage.setItem(HISTORY_CACHE_KEY, JSON.stringify(newCache));

        setHistoricalData((prev) => ({ ...prev, [key]: history }));
        return history;
      } catch (e) {
        console.warn("Error fetching historical rates:", e);
        return [];
      }
    },
    [],
  );

  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  const convertCurrency = useCallback(
    (amount: number, from: Currency, to: Currency): number => {
      if (from === to || !exchangeRates) return amount;

      // Convert through USD as base
      const fromRate = exchangeRates.rates[from];
      const toRate = exchangeRates.rates[to];

      // amount in FROM -> amount in USD -> amount in TO
      const amountInUsd = amount / fromRate;
      return amountInUsd * toRate;
    },
    [exchangeRates],
  );

  // Convert with trader margin applied (margin is percentage, e.g., 2 for 2%)
  // Margin reduces the amount received (simulates bank/platform fees)
  const convertWithMargin = useCallback(
    (
      amount: number,
      from: Currency,
      to: Currency,
      marginPercent: number,
    ): number => {
      const converted = convertCurrency(amount, from, to);
      if (from === to) return converted;
      // Apply margin: you receive less when converting
      const marginMultiplier = 1 - marginPercent / 100;
      return converted * marginMultiplier;
    },
    [convertCurrency],
  );

  const getRate = useCallback(
    (from: Currency, to: Currency): number => {
      if (!exchangeRates) return 1;
      const fromRate = exchangeRates.rates[from];
      const toRate = exchangeRates.rates[to];
      return toRate / fromRate;
    },
    [exchangeRates],
  );

  const getAgeString = useCallback((): string => {
    if (!exchangeRates) return "Loading...";

    const ageMs = Date.now() - exchangeRates.timestamp;
    const ageHours = Math.floor(ageMs / (1000 * 60 * 60));
    const ageDays = Math.floor(ageHours / 24);

    if (ageDays > 0) return `${ageDays}d ago`;
    if (ageHours > 0) return `${ageHours}h ago`;
    return "Just now";
  }, [exchangeRates]);

  return {
    exchangeRates,
    historicalData,
    loading,
    error,
    usingFallbackRates,
    fetchRates,
    fetchHistorical,
    convertCurrency,
    convertWithMargin,
    getRate,
    getAgeString,
  };
}

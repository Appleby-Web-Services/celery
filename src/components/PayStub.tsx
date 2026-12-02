import { useEffect, useRef, useState } from "react";
import { AnimatedNumber } from "./AnimatedNumber";
import { CeleryMark } from "./CeleryMark";
import { formatCurrency } from "@/lib/calculate";
import type { StubModel, StubRow } from "@/lib/stub";
import {
  copyBlobToClipboard,
  downloadBlob,
  renderStubImage,
} from "@/lib/stubImage";

interface PayStubProps {
  stub: StubModel;
  usingFallbackRates: boolean;
}

function Row({
  row,
  soft,
  strong,
}: {
  row: StubRow;
  soft?: boolean;
  strong?: boolean;
}) {
  return (
    <div
      className={`ledger-row text-sm ${soft ? "text-muted-foreground" : ""} ${
        strong ? "font-medium" : ""
      }`}
    >
      <span>{row.label}</span>
      <span className="leader" aria-hidden="true" />
      <span className="font-mono whitespace-nowrap">{row.amount}</span>
    </div>
  );
}

type ShareNote = "" | "Copied" | "Saved as a file" | "Could not make the image";

/*
  The result, as a pay stub: gross at the top, each deduction on its own
  line, take-home under a double rule, and a tear-off counterfoil with the
  per-period amounts.

  Green means one thing on this slip: money you keep. Deductions are plain
  ink with a minus sign, the way a payroll printer would set them.
*/
export function PayStub({ stub, usingFallbackRates }: PayStubProps) {
  const [showBrackets, setShowBrackets] = useState(false);
  const [note, setNote] = useState<ShareNote>("");
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (noteTimer.current) clearTimeout(noteTimer.current);
    },
    [],
  );

  const say = (text: ShareNote) => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(""), 2500);
  };

  const filename = "celery-pay-stub.png";

  const handleCopy = async () => {
    const image = renderStubImage(stub);
    if (await copyBlobToClipboard(image)) {
      say("Copied");
      return;
    }
    // No image clipboard here (Firefox, some in-app browsers): save it instead
    try {
      downloadBlob(await image, filename);
      say("Saved as a file");
    } catch {
      say("Could not make the image");
    }
  };

  const handleDownload = async () => {
    try {
      downloadBlob(await renderStubImage(stub), filename);
      say("Saved as a file");
    } catch {
      say("Could not make the image");
    }
  };

  const home = stub.homeCurrency;
  const bare = (currency: typeof home) => (n: number) =>
    formatCurrency(n, currency, { showCode: false });
  const withCode = (currency: typeof home) => (n: number) =>
    formatCurrency(n, currency);

  return (
    /* ph-no-capture: a click anywhere on the slip is not sent to analytics. */
    <section aria-label="Pay stub" className="ph-no-capture">
      <div className="stub-wrap">
        <div className="stub px-5 sm:px-6">
          {/* Who paid, for what, where */}
          <header className="flex items-start justify-between gap-3 border-b-[1.5px] border-foreground pt-3 pb-3">
            <div className="flex items-center gap-1.5">
              <CeleryMark className="stamp size-10 shrink-0" />
              <span className="font-mono text-lg font-bold text-primary">
                celery
              </span>
            </div>
            <p className="text-right text-xs leading-snug text-muted-foreground">
              <span className="block text-sm font-medium text-foreground">
                {stub.kind}, <span className="font-mono">{stub.rate}</span>
              </span>
              {stub.place}
              {stub.year !== null && `, ${stub.year}`}
            </p>
          </header>

          {/* Earnings */}
          <div className="space-y-1.5 pt-4" data-testid="result-gross">
            {stub.currenciesDiffer && (
              <Row
                soft
                row={{
                  label: `Gross pay, in ${stub.payCurrency}`,
                  amount: bare(stub.payCurrency)(stub.grossPay),
                }}
              />
            )}
            <div className="ledger-row text-sm font-medium">
              <span>
                {stub.currenciesDiffer ? `Gross pay, in ${home}` : "Gross pay"}
              </span>
              <span className="leader" aria-hidden="true" />
              <AnimatedNumber
                className="font-mono whitespace-nowrap"
                value={stub.gross}
                formatter={bare(home)}
                exact={withCode(home)}
              />
            </div>
            {stub.currenciesDiffer && usingFallbackRates && (
              <p
                role="status"
                data-testid="fallback-rates-notice"
                className="text-xs text-muted-foreground"
              >
                Live exchange rates could not be loaded. Using approximate
                rates, so converted amounts are rough.
              </p>
            )}
          </div>

          {/* Deductions */}
          {stub.taxed ? (
            <div className="space-y-1.5 pt-3">
              {stub.deductions.map((d) => (
                <Row key={d.label} row={d} soft />
              ))}
              {showBrackets && (
                <div
                  id="stub-brackets"
                  className="space-y-3 border-l-2 border-rule py-1 pl-3"
                >
                  {stub.brackets.map((group) => (
                    <div key={group.heading} className="space-y-1">
                      <div className="text-xs font-medium">{group.heading}</div>
                      {group.rows.map((r) => (
                        <div
                          key={r.label}
                          className="flex justify-between gap-3 text-xs text-muted-foreground"
                        >
                          <span className="font-mono">{r.label}</span>
                          <span className="font-mono">{r.amount}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              {stub.totalTax && (
                <div className="border-t border-rule pt-1.5">
                  <Row row={stub.totalTax} strong />
                </div>
              )}
              {stub.brackets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBrackets(!showBrackets)}
                  aria-expanded={showBrackets}
                  aria-controls="stub-brackets"
                  className="-mx-1 rounded px-1 py-1 text-xs text-muted-foreground underline decoration-rule underline-offset-4 hover:text-foreground hover:decoration-foreground"
                >
                  {showBrackets ? "Hide brackets" : "Show brackets"}
                </button>
              )}
            </div>
          ) : (
            <p className="pt-3 text-xs text-muted-foreground">
              No tax is taken off: Celery only models tax for the US and Canada.
            </p>
          )}

          {/* Take-home, under the double rule */}
          <div
            className="mt-3 border-t-[3px] border-double border-foreground pt-3 pb-4"
            data-testid="result-net"
          >
            <h2 className="text-sm font-medium">Take-home pay</h2>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
              <AnimatedNumber
                className="font-mono text-[2.5rem] leading-none font-bold tracking-tight text-primary"
                value={stub.net}
                formatter={bare(home)}
                exact={withCode(home)}
              />
              <span className="font-mono text-sm text-muted-foreground">
                {home} /year
              </span>
            </p>
            {stub.currenciesDiffer && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                That is{" "}
                <span className="font-mono">
                  {withCode(stub.payCurrency)(stub.netPay)}
                </span>{" "}
                in the currency you are paid in.
              </p>
            )}
            {stub.conversionFee && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                {stub.conversionFee.label}: about{" "}
                <span className="font-mono">{stub.conversionFee.amount}</span> a
                year, not taken off the figures above.
              </p>
            )}
          </div>

          {/* Extras, when there are any */}
          {stub.totals.length > 0 && (
            <div className="space-y-1.5 border-t border-rule pt-3 pb-4">
              {stub.extras.map((r) => (
                <Row key={r.label} row={r} soft />
              ))}
              <div className="space-y-1.5 border-t border-rule pt-1.5">
                {stub.totals.map((r) => (
                  <Row key={r.label} row={r} strong />
                ))}
              </div>
            </div>
          )}

          {/* Counterfoil */}
          <div className="perforation -mx-5 px-5 pt-3 pb-2 sm:-mx-6 sm:px-6">
            <h2 className="text-xs text-muted-foreground">
              Breakdown of take-home
            </h2>
            <dl className="mt-1.5 grid grid-cols-4 gap-x-2">
              {stub.periods.map((p) => (
                <div key={p.label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{p.label}</dt>
                  <dd className="font-mono text-sm font-semibold">
                    {p.amount}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={handleCopy}
          className="rounded-md border border-input bg-paper px-3 py-1.5 text-sm font-medium hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          Copy as image
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="rounded text-sm text-muted-foreground underline decoration-rule underline-offset-4 hover:text-foreground hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          Download PNG
        </button>
        <span role="status" className="text-sm text-primary">
          {note}
        </span>
      </div>
      {stub.approximate && (
        <p
          className="mt-3 text-xs text-foreground"
          data-testid="approximate-note"
        >
          <span className="font-medium">Approximate.</span> {stub.approximate}
        </p>
      )}
      {stub.year !== null && (
        <p className="mt-3 text-xs text-muted-foreground">
          {stub.year} brackets, single filer. An estimate, not tax advice.
        </p>
      )}
    </section>
  );
}

import { getRegion } from "@/data/holidays-2026";
import {
  TAX_YEARS,
  approximatePlaces,
  taxYearsLabel,
  usStandardDeduction,
} from "@/data/tax";

/*
  What the tax code in src/lib/tax.ts and src/data/tax/ does and does not
  do, in plain words. Each line was checked against that code; if the model
  changes, change the line. Years, amounts and the list of approximate
  places are read from the data, so they cannot drift from it.
*/
const FIRST_YEAR = TAX_YEARS[0] ?? 0;
const standardDeduction = usStandardDeduction(FIRST_YEAR) ?? 0;
const approximateStates = approximatePlaces("US")
  .map((code) => getRegion("US", code)?.name ?? code)
  .sort();

const MODELS = [
  "Federal income tax for the US and Canada, for one person filing alone.",
  `Tax years ${taxYearsLabel()}. Each place uses the latest year its figures are published for, and the stub prints which.`,
  `The US standard deduction ($${standardDeduction.toLocaleString("en-US")} in ${FIRST_YEAR}) and Canada's basic personal amounts, including the smaller federal amount on high incomes.`,
  "Employees: Social Security, Medicare and the extra 0.9% Medicare over $200,000. In Canada, CPP, CPP2 and EI, the credits for them, and the Canada employment amount.",
  "Contractors: US self-employment tax on 92.35% of earnings, with half of it deducted before income tax. In Canada, both halves of CPP with the employer's half deducted, and no EI.",
  "Brackets for every province and territory. Alberta's 8% bracket, Ontario's surtax and health premium, and the low-income reductions in BC and Ontario.",
  "Quebec: the federal abatement, QPP and QPIP in place of CPP, the lower EI rate, and the deduction for workers.",
  "Every state with an income tax, and DC: its brackets, standard deduction and personal exemption or credit for a single filer. Zero in the nine states that don't tax wages.",
  "State rules that change the bill: recapture in New York and Connecticut, the deduction for federal tax in Oregon, Alabama and Missouri, and the surtaxes on high incomes in California, Massachusetts and Maine.",
  "Unpaid time off: holidays, PTO and sick days come off your hours unless you switch on paid time off.",
  "Pay in a foreign currency, converted first and then taxed where you live.",
];

const LEAVES_OUT = [
  "City, county and school district income taxes. They are large in Maryland, Indiana, Ohio, Pennsylvania and New York City.",
  "State disability and paid-leave contributions, such as California SDI.",
  "The QBI deduction and business expenses.",
  "Most credits for low incomes. Under about $25,000 a year the tax shown can be too high.",
  `Confirmed ${FIRST_YEAR} figures for ${approximateStates.join(", ")}. The stub says what is approximate when you pick one.`,
  "Quebec's own rules for a contractor's QPP and QPIP deductions. The federal ones are used.",
  "EI for contractors who opt in.",
  "401(k) and RRSP contributions, dependants and joint filing.",
  "Tax on equity. It counts at the value you type. Cash extras you mark taxable are taxed on top of your pay.",
  "Tax anywhere outside the US and Canada.",
];

const faqs = [
  {
    question: "How accurate is it?",
    answer:
      "Use it to compare two offers. Don't file with it. The figures come from each government's own tables. Where a place's figures could not be confirmed, the stub says they are approximate.",
  },
  {
    question: "How do extras and equity work?",
    answer:
      "Mark each cash extra as taxable or not. Equity is non-cash: it adds to your total at the value you enter and is never taxed.",
  },
  {
    question: "Is my data saved or shared?",
    answer:
      "Saved, in your browser's localStorage. Your figures stay in your browser. Anonymous usage analytics are collected, with the text of anything you click masked.",
  },
  {
    question: "How do I compare job offers?",
    answer:
      "Add a scenario for each offer, then open Compare. It lines them up row by row and says which one pays more.",
  },
  {
    question: "How does currency conversion work?",
    answer:
      "If you are paid in one currency and taxed in another, Celery converts your pay at the latest Frankfurter rate, then taxes it where you live. Set a conversion fee to see what your bank or payment provider keeps.",
  },
  {
    question: "Does it work offline?",
    answer:
      "Yes, after your first visit. Exchange rates are cached for 24 hours.",
  },
];

const HEADING = "text-base font-semibold";

function PlainList({ items }: { items: string[] }) {
  return (
    <ul className="divide-y divide-rule border-y border-rule text-sm">
      {items.map((item) => (
        <li key={item} className="py-2 leading-snug">
          {item}
        </li>
      ))}
    </ul>
  );
}

export function FooterContent() {
  return (
    /* The bottom padding clears the take-home bar that is pinned to the
       bottom of the screen on a phone. */
    <footer className="mt-20 max-w-4xl space-y-14 pb-24 lg:pb-8">
      <section aria-labelledby="footer-model">
        <h2 id="footer-model" className={HEADING}>
          What this does and doesn't model
        </h2>
        <div className="mt-4 grid gap-x-12 gap-y-8 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-medium text-primary">It models</h3>
            <PlainList items={MODELS} />
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">
              It leaves out
            </h3>
            <PlainList items={LEAVES_OUT} />
          </div>
        </div>
      </section>

      <section aria-labelledby="footer-privacy" className="max-w-2xl">
        <h2 id="footer-privacy" className={HEADING}>
          Privacy
        </h2>
        <div className="mt-3 space-y-3 text-sm leading-relaxed">
          <p>
            <strong className="font-semibold">
              Your figures stay in your browser.
            </strong>{" "}
            Celery works everything out on your device and saves it in
            localStorage. There is no Celery server to send it to.
          </p>
          <p>
            <strong className="font-semibold">
              Anonymous usage analytics are collected.
            </strong>{" "}
            PostHog counts page views and clicks. It records a click as the kind
            of element you clicked, with its text and attributes masked, so no
            rate, salary or scenario name goes with it. A few named events carry
            your country, employment type and currency. PostHog sets a cookie to
            tell visits apart.
          </p>
          <p>
            <strong className="font-semibold">Visit counts</strong> come from
            Cloudflare Web Analytics, which counts page views and load speed
            without cookies.
          </p>
          <p>
            <strong className="font-semibold">Exchange rates</strong> come from
            the Frankfurter API. The request names currencies and no amounts.
          </p>
        </div>
      </section>

      <section aria-labelledby="footer-faq" className="max-w-2xl">
        <h2 id="footer-faq" className={HEADING}>
          Questions
        </h2>
        <dl className="mt-3 divide-y divide-rule border-y border-rule">
          {faqs.map((faq) => (
            <div key={faq.question} className="py-3">
              <dt className="text-sm font-medium">{faq.question}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {faq.answer}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="text-sm text-muted-foreground">
        {taxYearsLabel()} tax rates. Estimates, not tax advice.{" "}
        <a
          href="https://github.com/Appleby-Web-Services/celery/issues"
          className="rounded-sm text-foreground underline decoration-rule underline-offset-4 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Report a wrong number
        </a>
        .
      </p>
    </footer>
  );
}

import { usStandardDeductionSingle } from "@/data/tax-brackets-2026";

/*
  What the tax code in src/lib/tax.ts and src/data/tax-brackets-2026.ts does
  and does not do, in plain words. Each line was checked against that code;
  if the model changes, change the line.
*/
const MODELS = [
  "2026 federal brackets for the US and Canada, for one person filing alone.",
  `The US standard deduction ($${usStandardDeductionSingle.toLocaleString("en-US")}), and Canada's federal and provincial basic personal amounts.`,
  "Employees: Social Security, Medicare and the extra 0.9% Medicare over $200,000. In Canada, CPP, CPP2 and EI.",
  "Contractors: US self-employment tax on 92.35% of earnings. In Canada, both halves of CPP and no EI.",
  "Brackets for every province and territory.",
  "Full state brackets for California, New York and New Jersey, the flat rate in the 11 flat-tax states, and zero in the nine states that don't tax wages.",
  "Unpaid time off: holidays, PTO and sick days come off your hours unless you switch on paid time off.",
  "Pay in a foreign currency, converted first and then taxed where you live.",
];

const LEAVES_OUT = [
  "Brackets in the other 27 states and DC. Each gets one flat rate near its top bracket, which overstates state tax on low and middle incomes: Hawaii is 11%, Oregon 9.9%, Minnesota 9.85%.",
  "State deductions. State tax starts from the federal standard deduction.",
  "City and county taxes, and state disability insurance.",
  "The deduction for half of US self-employment tax, the QBI deduction and business expenses.",
  "Canadian credits for CPP and EI contributions, and the deduction for the employer half of CPP.",
  "Ontario's surtax and health premium. Quebec's federal abatement, QPP and QPIP.",
  "The shrinking of Canada's basic personal amount on high incomes.",
  "401(k) and RRSP contributions, dependants and joint filing.",
  "Tax on equity. It counts at the value you type. Cash extras you mark taxable are taxed on top of your pay.",
  "Tax anywhere outside the US and Canada.",
];

const faqs = [
  {
    question: "How accurate is it?",
    answer:
      "Use it to compare two offers. Don't file with it. Federal figures follow the 2026 tables; state and provincial figures are rougher, and the list above says where.",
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
        2026 tax rates. Estimates, not tax advice.{" "}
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

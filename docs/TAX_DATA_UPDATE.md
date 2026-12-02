# Tax Data Update Guide (Celery)

Last full verification: 2026-12-02 (tax years 2026 and 2027).

Celery's tax figures are data, kept apart from the maths, and every figure has
a recorded source. This guide says where things live, what counts as a source,
and how to add a year.

## Where things live

| File                        | What it holds                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `src/data/tax/<year>.ts`    | One year's figures: brackets, deductions, credits, contribution rates                                                                 |
| `src/data/tax/types.ts`     | The shapes those files use                                                                                                            |
| `src/data/tax/index.ts`     | The only way in. Year coverage, fallback, the `approximate` flag                                                                      |
| `src/data/tax/sources.json` | Machine-readable provenance: per year and jurisdiction, the documents used and what was taken from each                               |
| `src/data/tax/data.test.ts` | Integrity: brackets ascending and joined, rates in range, every jurisdiction present, every non-approximate jurisdiction has a source |
| `src/lib/tax.ts`            | The formulas. No figures                                                                                                              |
| `src/lib/tax.test.ts`       | Hand-worked examples from the official tables                                                                                         |

Displayed years come from the data: the stub prints the year it used, the
footer and `index.html` (via the `%TAX_YEARS%` token in `vite.config.ts`) name
the years the app holds. `public/llms.txt` and `README.md` are static; update
them by hand when a year is added.

## Rules for a figure

1. It comes from an official primary source that was opened when the figure
   was written: CRA (T4127 payroll deductions formulas, T4032 tables, TD1
   forms), Revenu Québec (TP-1015.F-V), the IRS (the annual revenue
   procedure), the SSA, or the state's department of revenue (rate schedule,
   estimated-tax instructions, inflation-adjustment notice, statute).
2. Secondary tables (Tax Foundation and the like) are for finding the primary
   source and cross-checking. In December 2026 the Tax Foundation's 2026 table
   was out of date for Georgia, South Carolina, Arkansas, Arizona, Hawaii,
   Massachusetts, North Dakota and California, each of which changed after
   January 1 or was not indexed yet.
3. It is the tax-year figure, not a withholding figure. Withholding tables
   sometimes use different deductions, and after a mid-year change they carry
   prorated rates. In 2026 CRA's July edition showed BC's first rate as 6.14%
   and PEI's top rate as 21%; the law for the year is 5.60% and 20%.
4. It gets an entry in `sources.json`: title, URL, publication date, the date
   it was opened, and what was taken. If the document was read from an
   archived copy, say so in `accessedVia`.
5. If a jurisdiction cannot be confirmed, do not guess. Keep the last
   confirmed value, set `approximate: { reason }` on it in the year file, and
   say why in its `sources.json` note. The reason is shown to users on the
   result, so write it as a plain sentence. `scope: "selfEmployed"` limits the
   note to contractors.
6. A jurisdiction with nothing published for a year is left out of that
   year's file. The app then uses the latest year that has it. Never copy a
   prior year forward as if it were the new one, and never index figures
   yourself.

## Adding a year

Do this in December, again in late January, and after any mid-year change.

1. Copy nothing. Create `src/data/tax/<year>.ts` exporting a `TaxYear`, and
   add it to `YEARS` in `index.ts`.
2. **Canada, all but Quebec.** Open the January edition of T4127 for the year
   (published in late November or December):
   https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas.html
   - Table 8.1: federal and provincial thresholds (A) and rates (R, V).
   - Table 8.2: basic personal amounts, Canada employment amount, Ontario
     surtax thresholds and tax reduction amount, BC tax reduction amount.
   - Tables 8.3 to 8.8: CPP, CPP2, EI, QPP and QPIP rates and maximums.
   - Chapter 2: the federal and Manitoba basic personal amount formulas.
   - Chapter 4: province-specific formulas (Alberta K5P, BC factor S, Ontario
     V1, V2 and S, Yukon K4P). Check for new ones.
   - "What's new": read every province's entry.
3. **Canada, mid-year.** Open the July edition. It restates changed tables
   with prorated second-half figures. Take the full-year law from the "What's
   new" text, not from the table.
4. **Quebec.** Revenu Québec, TP-1015.F-V for the year: thresholds, rates,
   basic personal amount, deduction for workers, QPP and QPIP data. The QPIP
   self-employed rate is on Québec.ca. Quebec usually publishes after CRA; it
   stays on the prior year until then.
5. **US federal.** The IRS revenue procedure (October or November): Table 3
   for single filers and the standard deduction. The SSA contribution and
   benefit base page for the wage base. Medicare and self-employment rates
   are statutory; confirm on IRS Topics 751, 554 and 560.
6. **States.** For each state with an income tax and DC, open its department
   of revenue and find, for a single filer: brackets, standard deduction,
   personal exemption or credit, and anything else that changes the bill
   (recapture, a deduction for federal tax, phase-outs, a surtax). Best
   sources, in order: the tax-year rate schedule or form instructions; the
   estimated-tax instructions; an inflation-adjustment notice; statute. Check
   the legislature for bills that changed the year retroactively. Add a state
   only when its own figures for the year are published.
7. Record every document in `sources.json` as you go.
8. Add hand-worked cases to `src/lib/tax.test.ts` for anything new, with the
   arithmetic in a comment. Work them from the official table, not from the
   app's output.
9. Run `bun run test:run`. The data test fails if a jurisdiction is missing a
   source, has malformed brackets, or is absent from the first year.
10. Spot-check ten results by hand across both countries, both employment
    types and both ends of the income range. Where it can be used without
    personal data, compare one or two against CRA's Payroll Deductions Online
    Calculator.
11. Update the footer lists in `src/components/FooterContent.tsx` if what is
    modelled changed, then `public/llms.txt`, `README.md` and `STATUS.md`.

## What the model does

Canada follows T4127 Option 1 over a whole year:

- CPP or QPP (base, first additional, second additional), EI, and in Quebec
  QPIP.
- Taxable income is pay less the additional (enhanced) pension contributions.
- Federal tax, less credits at the lowest rate for the basic personal amount
  (income-tested), the Canada employment amount, and base CPP/QPP, EI and
  QPIP. Quebec residents get the 16.5% abatement.
- Provincial tax, less the same credits at the province's lowest rate, plus
  Alberta's supplemental credit, Ontario's surtax, health premium and tax
  reduction, BC's tax reduction, and Yukon's employment credit.
- Quebec's own tax follows TP-1015.F-V: pay less the deduction for workers and
  additional QPP, through the brackets, less 14% of the basic personal amount.
- Contractors pay both halves of CPP or QPP and no EI. Half of the base
  contribution earns the credit; the other half and all additional
  contributions are deducted (Schedule 8). There is no Canada employment
  amount.

The US follows Form 1040 for a single filer:

- Employees: Social Security to the wage base, Medicare, and 0.9% Additional
  Medicare over $200,000.
- Contractors: self-employment tax on 92.35% of profit; half of it (not the
  0.9%) is deducted before income tax.
- Federal tax on income less the standard deduction.
- State tax from the state's own starting point, deductions, exemptions,
  brackets and credits. `UsState` in `types.ts` lists every rule the model
  knows; a new kind of rule needs a field there and a few lines in
  `calcState`.

## Known gaps (2026-12-02)

Approximate, flagged in the data and on the result:

| Place                    | Why                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| Arizona                  | 2026 standard deduction not confirmed (azdor.gov refused requests). Previous model kept  |
| Arkansas                 | 2026 indexed brackets not published. Uses the state's 2026 estimated-tax schedule        |
| Colorado                 | Final 2026 rate (TABOR) not confirmed                                                    |
| DC                       | Statute says $15,000 standard deduction, OTR's form says $16,100                         |
| Idaho                    | 2026 zero-rate threshold not published. 2025 figure used                                 |
| Rhode Island             | No primary source opened (tax.ri.gov refused requests). Previous flat 5.99% kept         |
| Utah                     | 2026 taxpayer-credit base not published. 2025 figure used                                |
| Vermont                  | Brackets preliminary; 2026 standard deduction and exemption not found. 2025 amounts used |
| Quebec, contractors only | Revenu Québec's self-employed deduction rules not opened                                 |

Verified but worth re-opening in January 2027, when final returns are out:
Ohio (figures are from the state's draft booklet), Oregon and Maryland (two
official documents differ by a few dollars), California (exemption credit
phase-out threshold), Minnesota (final-draft instructions), Michigan and
Indiana (exemption taken from withholding publications).

2027 is present only for Canada outside Quebec, US federal tax, the nine
states with no tax on wages, and Indiana, Mississippi and Montana. Add the
other states and Quebec as they publish. Nebraska, Maine, Hawaii, Kentucky,
Virginia and Georgia had partial or conditional 2027 figures and were left
out.

Not modelled anywhere: local taxes, state disability and paid-leave
contributions, the QBI deduction, most low-income credits, provincial
low-income reductions other than BC's and Ontario's, and high-income
phase-outs of California's exemption credit.

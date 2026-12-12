### Terms of the user's own

When the user wants a word or a format gone that no field covers (a project code name, an internal ticket id), it goes in a custom entries file passed as `--terms <file>` (BLU-440). Don't ask about it unless they bring it up. The README's "Custom entries" section is the reference. In short:

```json
{ "entries": [{ "name": "project", "term": "…", "action": "replace" }, { "name": "ticket ids", "pattern": "…", "action": "mask" }] }
```

- Have the user write the file, or write it from what they tell you, in the output folder's parent (inside this repo: under `tmp/`). Don't echo the terms back.
- `name` is a label that goes into the report, so it must not hold the term. `term` is cleaned in any case as a whole word; `pattern` is a JavaScript regular expression matched in any case. `action` is `mask` or `replace`, per entry.
- An entry found nowhere is no error. The CLI prints the mentions per entry name, and the report lists them under `settings.customEntries`.
- Custom findings aren't in the review file and can't be rejected there. To stop cleaning a term, take it out of the file and run again.

For "Choose per group", start from `--preset pii_only` and ask one question per group (at most 4 per call), each with the options **Fake** (replace with a format-valid fake), **Mask** (black box in a PDF, `█` in text and DOCX) and **Keep as written**. Logos and signatures have no Fake. Always include fees and pricing, where Fake moves every fee by one factor.

| Group | Field types |
| --- | --- |
| Parties and people | `counterparty_name`, `defined_term`, `person`, `address` |
| Contact | `email`, `phone` |
| Bank and card | `iban`, `bic`, `account_number`, `card_number` |
| Company and contract IDs | `vat_number`, `lei`, `company_number`, `licence_number`, `merchant_id`, `contract_reference` |
| Secrets | `secret` |
| Logos and signatures | `logo_signature` (images in a PDF or DOCX) |
| File details | `file_details` (output name, PDF or DOCX metadata) |
| Dates | `date` |
| Fees and pricing | `fees_pricing` |
| PSP brand | `psp_brand` |

Map the answers to flags; they change single fields on top of the preset, and the report then names the run `custom`:

| Answer | Flag |
| --- | --- |
| Fake | `--replace <types>` |
| Mask | `--mask <types>` |
| Keep as written | `--off <types>` |

A type goes in only one of `--on`, `--off`, `--mask` and `--replace`, and only one of them can be `all`. A field the preset leaves as written needs `--replace` or `--mask` to switch it on. For Markdown, TXT or DOCX, `--mask-style chars|label|block` sets how a masked value reads (`label` gives `[iban removed]`); it fails on a PDF.

Tell the user what a choice costs when it applies:

- **Fees and pricing, Fake** (the offset preset) multiplies every fee by one factor: the one `--fee-offset` gives, or one the tool picks between 0.70 and 0.90 or between 1.10 and 1.40. A given offset is never adjusted: when a new fee would equal or hold a value the contract already has, or a percentage would pass 100%, the run stops with exit 2 and the user gives another. Tiers keep their order and ratios, so pricing extraction tests still work, but one known original fee (an EU interchange cap the contract quotes) gives the factor away. Mask when the price level matters. The report's `feesPricing` section lists each fake with its unit, kind, tier and rank, and whether the offset was given or drawn, never the offset, the factor or an original.
- **Dates, Fake** moves every date by the same number of weeks, so one known real date reveals the rest. Mask when that matters.
- **PSP brand** stays readable by default because extraction tests need the provider. `--psp-party-rule strict|exact|distinctive` decides which provider-named parties stay readable.
- **Local only** misses party names, people and addresses, fees in words and count thresholds.

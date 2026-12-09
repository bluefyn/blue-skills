---
name: blue-sanitise-contract
description: Anonymise client contracts (PDF, Word .docx, Markdown or TXT, one file or a folder) with the contract sanitiser CLI, `pnpm sanitise-contract` from `libs/contract-sanitiser`, so they can be used as dev or test data. Asks for the file or folder, proposes the three presets (PII only first, the contract read by Claude Code under the subscription), lets the user mask, fake or keep each field group instead, runs it, links the output folder, and runs the correction loop. Use when someone asks to sanitise, anonymise, redact, scrub or de-identify a contract or agreement, to make a test fixture from a real contract, or to correct a sanitiser run. Loaded only by /blue:sanitise-contract.
disable-model-invocation: true
user-invocable: false
---

# Sanitise a contract

The sanitiser is a CLI. `libs/contract-sanitiser/README.md` is the full reference; this skill is the order of work. `pnpm sanitise-contract --help` lists every flag and field type.

```bash
pnpm sanitise-contract <contract.pdf|.docx|.md|.txt> --out-dir <folder> --preset <name> [--no-ai] [--fee-offset <percent>] [--on <types>] [--off <types>] [--mask <types>] [--replace <types>] [--terms <file>] [--review <file>]
```

## Who reads the contract

By default you read the contract yourself, under the Claude Code subscription; the CLI then cleans what you found. That is approved for real contracts and needs no API key. The API (BLU-234) and local only are the alternatives the user can pick.

A preset turns the API on by itself, as `--ai` does. So every command this skill builds carries `--no-ai`, except when the user picks the API.

- Never write a contract value in the chat: no names, addresses, fees or identifiers in your replies, plans or summaries. Report counts and field types. The values go only into the review file.
- A review file with `added` entries holds contract values. With `--ai` or local only, where you don't read the contract, don't read a review file the user edited; touch it only with `jq` filters that print no `value`, such as `jq '.added | length'`.
- A custom entries file (`--terms`) holds the user's terms. Treat a term like a contract value: never write one in the chat, in a file name or in a summary, and never commit the file. Refer to an entry by its `name`.
- Never commit an original. Commit a sanitised file as a fixture only after the user has checked it by eye and asked for it. The pre-commit client-name check (`scripts/ci/check-client-names.mjs`) is a backstop, not a reason to skip that check.

## 1. Ask for the file or folder

If the user didn't give one, ask for the path to a contract or a folder of contracts. A folder runs every `.pdf`, `.docx`, `.md`, `.markdown` and `.txt` file directly in it, each into its own output folder (one shared folder can clash on run-id names, exit 2). Go into subfolders only if the user asks.

The output folder is `<input folder>/sanitised/<input file name>/`, extension included, so `contract.pdf` and `contract.txt` get separate folders. When the input is inside this repo, use `tmp/sanitised/<input path relative to the repo>/` instead, which git ignores. The CLI doesn't create the folder, so `mkdir -p` it first, or the run stops with exit 2.

## 2. Propose the presets, then ask

The CLI holds three presets (BLU-381), the same three the portal offers. `pnpm sanitise-contract --help` lists what each does; don't keep a field list of your own.

| Preset | `--preset` | In short |
| --- | --- | --- |
| PII only | `pii_only` | People, contact and bank details faked; cards, secrets, logos and file details masked. Company names and numbers, dates, fees and the PSP stay |
| PII and client | `pii_client` | Also fakes company names, defined terms and company and contract IDs. Fees stay real |
| PII, client and fees | `pii_client_fees` | The same, and every fee moves by one factor |

Always propose PII only, read under the subscription (step 3). The CLI part of it:

```bash
pnpm sanitise-contract <contract> --preset pii_only --no-ai --out-dir <folder>
```

Ask in one `AskUserQuestion` call, the default first and marked "(Recommended)":

1. **What to remove:** "PII only (Recommended)", "PII and client", "PII, client and fees", "Choose per group". Each preset sets `--preset` to its name.
2. **Who reads the contract:** "Claude Code, subscription (Recommended)": you read it and find party names, people, addresses, fees in words and count thresholds; no API key; `--no-ai`. "API key": the CLI sends the text to the Anthropic API and finds them itself; leave `--no-ai` out, the preset turns the API on. "Local only": nothing leaves the machine, and names, people and addresses stay as written; `--no-ai`.

After "PII, client and fees", ask how the fees move: "Let the tool pick (Recommended)", or a percent the user gives, from -90 to 300, not 0, with up to two decimals. A given percent goes in as `--fee-offset <percent>`; 15 gives every fee times 1.15. With it, the output gives the original prices back, so pass it to the CLI and write it nowhere else: not in a summary, a file name or a note.

Show the final command to the user before you run it, with `--fee-offset <percent>` in place of the number.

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

Only for the API, check that `ANTHROPIC_API_KEY` is set (`[ -n "$ANTHROPIC_API_KEY" ]`), since neither pnpm nor the script reads `.env`. If it isn't, ask the user to export it in a terminal outside this chat and start Claude Code again from that shell. Don't suggest a `!` command for it: shell-mode commands and their output enter the chat. Don't read or print the key.

## 3. Run it

**Subscription (the default)**

1. Run the CLI with the chosen flags and `--no-ai`. This local pass cleans the strict formats, keyword identifiers, dates and fees with a currency or `%`, and writes the review file. Its sanitised file still holds party names, people and addresses.
2. Read the original contract with the Read tool. A PDF over 10 pages takes `pages`, at most 20 per call; read every page. The Read tool can't open a `.docx`: run `pnpm sanitise-contract <file.docx> --print-text` and read what it prints, the text the sanitiser reads (body, headers, footers, notes, then hidden values such as link targets and alt text). It writes nothing.
3. Collect each value of the contextual types that are on, copied exactly as written (case, punctuation, legal form), at least 3 characters:

   | Field type | What to collect |
   | --- | --- |
   | `counterparty_name` | Each party's full legal name ("… B.V."). The CLI also cleans it without the legal form |
   | `defined_term` | A short name that defines a party ("Brindlewick"). Not a generic role such as "the Merchant" |
   | `person` | Signatories, contacts, witnesses |
   | `address` | Each address as one value, its lines joined with one space. If the CLI can't find it, add each line on its own |
   | `fees_pricing` | Only when fees are faked or masked: fees in words, count thresholds ("10,000 transactions": add "10,000"), fees with no currency or `%` next to them |

   Skip types that are off (the CLI refuses them) and provider names while `psp_brand` is off. A value the local pass already cleaned can be added again; it does no harm.
4. Write the values under `"added"` in the review file with `jq`, as `{ "value": "…", "fieldType": "…" }`, without printing them.
5. Run again with the same flags and `--review <review file>`. On `added[n] (…) was not found in the text`, fix that entry's spelling or drop it, then run again. Once it exits 0, remove the first pass's output so the folder you link holds no half-cleaned contract (see [Remove a superseded run](#remove-a-superseded-run)).
6. Read the sanitised output (for a `.docx`, through `--print-text` on the output) and check that no name, person, address or (when cleaned) fee from the original is left. Add any you find and run again.

The report then has no fee kind, tier or band for the fees you added, and no `partyId` links. Tell the user when that matters for their test.

**API or local only:** one run with the chosen flags: without `--no-ai` for the API, with it for local only.

## 4. Read the result

| Exit | Meaning | Next step |
| --- | --- | --- |
| 0 | Output, report and review file written | Read the report |
| 1 | Unexpected error, or the model call failed | Show the error; nothing was written |
| 2 | Input refused | The message says why: scanned page, not UTF-8, output already exists, a flag clash, an unknown field type or preset, a fee offset the fees can't take, a custom entries file refused (the message names the entry, `entries[2].term`, never the term). Fix the input or flags |
| 3 | Leak check found a removed value in the output | Nothing was written. Show the field type it names. For `logo_signature (image)`, ask the user before `--off logo_signature` |

From `<run id>.sanitised.report.json` give the user the counts per field type and action, the low-confidence findings (first in the report, with page and area), the fields left as written, the fees the run masked because it couldn't scale them, the custom entries by name with their mentions, how many values you added by field type (subscription), and with `--ai` the `settings.ai.droppedValues` count and token use. For a folder, one line per file and a total.

**Always end with a link to the output folder**, as a clickable absolute path, `[<folder>](file://<absolute folder path>)`, followed by the absolute paths of the sanitised file and the report.

## 5. Correct the run

The user checks the output by eye against the original. Each review file entry is one value: field type, confidence, mentions, pages and the first location, never the value itself.

- **A value that isn't sensitive:** set its `"decision"` to `"reject"`.
- **A value the run missed:** add `{ "value": "…", "fieldType": "person" }` under `"added"`. The user can name it by type and location ("the second signatory on page 4") and you find and add it, or they add it in their editor.

Then run again with **the same flags as the first run**, `--preset`, `--fee-offset` and `--terms` included, or it stops with exit 2:

```bash
pnpm sanitise-contract <contract> --out-dir <same folder> [same flags] --review <folder>/<run id>.sanitised.review.json
```

Once the new run exits 0, remove the previous run's files as below. Link the folder again. Repeat until the user is satisfied.

### Remove a superseded run

1. **Keep rejections the new run didn't match.** When the CLI prints `N rejections matched nothing` with N above 0 (an `--ai` run that didn't return the value this time), copy those entries from the previous review file into the new one, so a later run doesn't clean the value again. The entries hold only keys, so this prints no value:

   ```bash
   jq --slurpfile old "$PREV_REVIEW" '(.findings | map(.key)) as $keys | .findings += [$old[0].findings[] | select(.decision == "reject" and ((.key as $k | $keys | index($k)) == null))]' "$NEW_REVIEW" > "$NEW_REVIEW.tmp" && mv "$NEW_REVIEW.tmp" "$NEW_REVIEW"
   ```

2. **Delete the previous run's three files by their exact paths**: the sanitised file, the report and the review file the CLI printed for that run. No glob: `*.sanitised.*` also matches a user's backup. Skip any path the new run printed too. With `--off file_details` or `--replace file_details`, or the same decisions as before, the names repeat and the new run has already replaced those files.

## 6. Hand over

Link the output folder and say:

- Check the output by eye before sharing it. The README's Limits apply, including: text inside images isn't checked; non-English month names and two-digit years aren't found as dates; "EUR 1.125" reads as 1125 euros.
- A review file with added values holds those values. Don't share it.

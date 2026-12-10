#!/usr/bin/env python3
"""Jev checks for a compliance pack, run in every auditor review round.

  jev_review.py reply <pack dir> --out <file.md>
      For each answered item (## heading) of 00-replies.md, asks Jev about
      every sentence and table row, with the item's cited records as state:
        claim     - does it assert something about Bluefyn's systems, data or
                    events, true or not?
        supported - do the cited records show it?
        promise   - does it commit Bluefyn to something in future?
      Flags a claim the records don't support and any clear promise; claims Jev
      can't place are listed separately. Only a sure "not a claim" skips the
      records check.

  jev_review.py findings <findings.md> --out <file.md>
      For each reviewer finding: does resolving it need a fact Bluefyn
      hasn't established, or a new control? A "yes" is a candidate to park.

Flags are candidates, not verdicts: check each against the records before
acting. PDFs are not read (no text extractor here); items citing only PDFs
are listed as not checked. Sends the pack text to TypeSafe (approved by the
user on 2026-12-09 for every review). Needs TYPESAFE_API_KEY.
"""
import argparse
import os
import re
import sys

sys.path.insert(
    0,
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "answer", "scripts"),
)
from jev_grade import JevError, ask, reading, split_items  # noqa: E402

CITE = re.compile(r"(?:item\d+|records|evidence)/[\w.\-/]+")
SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z\"(\[])")
SKIP_LINE = re.compile(r"^(#|Records?\b|Record\(s\)|>|\*\*Request|\s*\|?\s*-{3})")
# Without this Jev doesn't count "All 15 devices are ..." as about Bluefyn.
CONTEXT = "Every sentence is from Bluefyn's reply to its auditor; 'we', 'our' and unnamed devices or systems are Bluefyn's."


def units(section):
    out = []
    for line in section.splitlines():
        s = line.strip()
        if not s or SKIP_LINE.match(s):
            continue
        if s.startswith("|"):
            cells = [c.strip() for c in s.strip("|").split("|")]
            if cells and cells[0].lower() in ("date", "item", "what", "region"):
                continue
            out.append(" | ".join(cells))
            continue
        s = re.sub(r"^[-*]\s+|^\d+\.\s+", "", s)
        out += [x for x in SENT.split(s) if len(x) > 25]
    return out


def sections(text):
    parts = re.split(r"(?m)^(?=## )", text)
    return [p for p in parts if p.startswith("## ")]


def judge(a, i, has_records):
    """Notes to flag sentence i with, and its supported score if Jev can't place it.

    The claim question goes to Jev with the records, so a false sentence can
    read as "not a claim". Only a sure "no" skips the records check; a
    promise is flagged as a promise, not as a claim.
    """
    notes, unsure = [], None
    if reading(a[f"promise__{i}"]) == "yes":
        notes.append(f"promise {a[f'promise__{i}']:.2f}")
    elif has_records and reading(a[f"claim__{i}"]) != "no":
        s = a[f"supported__{i}"]
        if reading(s) == "no":
            notes.append(f"claim not in records {s:.2f}")
        elif reading(s) == "unsure":
            unsure = s
    return notes, unsure


def review_reply(pack, out, name="00-replies.md"):
    text = open(os.path.join(pack, name), encoding="utf-8").read()
    lines, cost = [], 0.0
    for sec in sections(text):
        title = sec.splitlines()[0][3:]
        cited = sorted({c.rstrip(".") for c in CITE.findall(sec)})
        records, skipped = {}, []
        for c in cited:
            path = os.path.join(pack, c)
            if not os.path.isfile(path):
                skipped.append(f"{c} (missing)")
            elif c.endswith(".pdf"):
                skipped.append(f"{c} (PDF, not read)")
            else:
                records[c] = open(path, encoding="utf-8", errors="replace").read()
        us = units(sec)
        if not us:
            continue
        qs = {}
        for i, u in enumerate(us, 1):
            qs[f"claim__{i}"] = {"type": "noul", "instructions": f"Does this sentence from a reply to an auditor assert something about Bluefyn's systems, data or past events, whether or not the assertion is true? Judge only what kind of sentence it is; ignore the records.\n\n{u}",
                                 "criteria": {"no": "It is a heading, a promise, an explanation of what a record is, or an opinion."}}
            qs[f"promise__{i}"] = {"type": "noul", "instructions": f"Does this sentence commit Bluefyn to do something in future?\n\n{u}"}
            if records:
                qs[f"supported__{i}"] = {"type": "noul", "instructions": f"Do the records in `records` show what this sentence states?\n\n{u}",
                                         "criteria": {"no": "The records don't mention it, or say something different."}}
        _, resp = ask({"context": CONTEXT, "item": title, "records": records}, qs, long_context=True)
        a = {k: v["noul"] for k, v in resp["answers"].items()}
        cost += resp["usage"]["input_tokens"] / 1e6 * 0.042
        lines.append(f"\n## {title}\n")
        lines.append(f"Records read: {', '.join(records) or 'none'}" + (f". Not read: {', '.join(skipped)}" if skipped else ""))
        flagged, unsure = [], []
        for i, u in enumerate(us, 1):
            notes, s = judge(a, i, bool(records))
            if s is not None:
                unsure.append(f"- [{s:.2f}] {u}")
            if notes:
                flagged.append(f"- [{'; '.join(notes)}] {u}")
        lines += flagged or ["- nothing flagged"]
        if unsure:
            lines.append(f"\n<details><summary>{len(unsure)} claims Jev couldn't place in the records (read if time allows)</summary>\n")
            lines += unsure + ["\n</details>"]
    head = f"# Jev check of the reply\n\nCandidates to verify against the records, not verdicts. Cost ${cost:.4f}.\n"
    open(out, "w", encoding="utf-8").write(head + "\n".join(lines) + "\n")
    print(f"wrote {out} (${cost:.4f})")


def review_findings(path, out):
    text = open(path, encoding="utf-8").read()
    fan = {"item_start": r"^(\*\*[A-Z]+\d+\.|\d+\. \*\*|(?:[-*]\s+|\d+\.\s+)?\*{0,2}\[(?:blocking|fix|note)\])", "bullet_sections": "Minor|Note|Fix",
           "skip_sections": "Parked|Checked|Not for this"}
    items = split_items(text, fan)
    if not items:
        open(out, "w").write("# Jev check of findings\n\nNo findings found.\n")
        return
    pre = "Here is one finding from a review of a reply to an auditor:\n\n{item}\n\n"
    qs = {}
    for i, it in enumerate(items, 1):
        qs[f"new_fact__{i}"] = {"type": "noul", "instructions": (pre + "To resolve this finding, does Bluefyn need a fact that it has not established yet?").replace("{item}", it),
                                "criteria": {"yes": "For example whether secrets were rotated, whether something happened, or a check it has not run, even when offered as one option among others.",
                                             "no": "The fix only rewords, removes text, corrects a number to match a record, attaches a record that already exists, or asks management to state a decision it makes itself."}}
        qs[f"new_control__{i}"] = {"type": "noul", "instructions": (pre + "To resolve this finding, must Bluefyn add a control or change how it operates, rather than change the reply?").replace("{item}", it)}
    _, resp = ask({"findings": text}, qs)
    a = {k: v["noul"] for k, v in resp["answers"].items()}
    cost = resp["usage"]["input_tokens"] / 1e6 * 0.042
    lines = [f"# Jev check of findings\n\nyes = candidate to park (verify first); unsure = your call. Cost ${cost:.4f}.\n"]
    for i, it in enumerate(items, 1):
        f, c = a[f"new_fact__{i}"], a[f"new_control__{i}"]
        tag = "park?" if "yes" in (reading(f), reading(c)) else "your call" if "unsure" in (reading(f), reading(c)) else "fix"
        lines.append(f"- [{tag}; new fact {f:.2f}, new control {c:.2f}] {it.splitlines()[0][:160]}")
    open(out, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print(f"wrote {out} (${cost:.4f})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["reply", "findings"])
    ap.add_argument("path")
    ap.add_argument("--out", required=True)
    ap.add_argument("--file", default="00-replies.md", help="reply file in the pack dir (answers.md for a questionnaire)")
    a = ap.parse_args()
    review_reply(a.path, a.out, a.file) if a.mode == "reply" else review_findings(a.path, a.out)


if __name__ == "__main__":
    try:
        main()
    except JevError as e:
        print(f"jev_review: {e}", file=sys.stderr)
        sys.exit(2)

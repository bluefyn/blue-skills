#!/usr/bin/env python3
"""Check a compliance pack for the mistakes code can find, before a person or reviewer reads it.

Usage:
  lint_pack.py <pack dir> [--file 00-replies.md] [--questions <work>/questions.md] [--budget 250]

Each `## ` heading starts one answer section (an auditor item, or a questionnaire's `## Qn`).

Fails (exit 1) on:
  placeholder   [TO CONFIRM, [CONFIRM, TODO, TBD, XX, or an HTML comment
  empty-cell    a table row with an empty cell (a header row may leave its corner cell empty)
  no-record     an answer section with no Record(s): line
  missing-file  a file named in a Record(s): line, or an itemN/<file> named in the text, that isn't in the pack
  coverage      questions.md numbers Q1..Qn and the reply has a different number of answer sections
Warns (exit 0) on:
  over-budget   a section's prose is longer than --budget words. Tables, headings and the Record(s) line are not
                counted.

Exit 2 when the pack or a named file can't be read. Numbers that disagree between answers, and answers that go past
their question, need a reader: this script doesn't check them.
"""
import argparse
import os
import re
import sys

PLACEHOLDER = re.compile(r"\[TO CONFIRM|\[CONFIRM|\bTODO\b|\bTBD\b|\bXX\b|<!--")
RECORD = re.compile(r"^\W*Records?(?:\(s\))?\W*:", re.I)
FILE = re.compile(r"[\w./\-]+\.(?:txt|csv|pdf|md|png|jpe?g|json|xlsx?|zip|docx?|html|log|yaml|yml)\b", re.I)
ITEM_FILE = re.compile(r"\bitem\d+/[\w.\-]+")
SEPARATOR = re.compile(r"^\|[\s:|\-]+\|?$")
QUESTION = re.compile(r"^\s*(?:#+\s*)?(?:\*\*)?Q(\d+)\b", re.M)


def is_table(line):
    return line.lstrip().startswith("|")


def sections(lines):
    """[(heading, first line number, [(line number, text), ...])] for each `## ` section."""
    out = []
    for n, line in enumerate(lines, 1):
        if line.startswith("## "):
            out.append((line[3:].strip(), n, []))
        elif out:
            out[-1][2].append((n, line))
    return out


def lint(pack, name, questions, budget):
    path = os.path.join(pack, name)
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().splitlines()
    fails, warns = [], []

    for n, line in enumerate(lines, 1):
        hit = PLACEHOLDER.search(line)
        if hit:
            fails.append(("placeholder", n, line[max(0, hit.start() - 20):hit.start() + 80].strip()))
        header = n < len(lines) and SEPARATOR.match(lines[n].strip())
        if is_table(line) and not SEPARATOR.match(line.strip()) and not header:
            cells = line.strip().replace("\\|", "").strip("|").split("|")
            if any(not c.strip() for c in cells):
                fails.append(("empty-cell", n, line.strip()[:100]))

    cited = set()
    for n, line in enumerate(lines, 1):
        found = set(ITEM_FILE.findall(line))
        if RECORD.match(line):
            found |= set(FILE.findall(line))
        for f in found:
            f = f.rstrip(".")
            if (f, n) not in cited:
                cited.add((f, n))
                if not os.path.isfile(os.path.join(pack, f)):
                    fails.append(("missing-file", n, f))

    secs = sections(lines)
    for head, start, body in secs:
        if not any(RECORD.match(t) for _, t in body):
            fails.append(("no-record", start, head[:100]))
        prose = [t for _, t in body if not is_table(t) and not RECORD.match(t) and not t.startswith("#")]
        words = sum(len(t.split()) for t in prose)
        if words > budget:
            warns.append(("over-budget", start, f"{head[:70]}: {words} words, budget {budget}"))

    if questions:
        with open(questions, encoding="utf-8") as fh:
            asked = set(QUESTION.findall(fh.read()))
        if not asked:
            warns.append(("coverage", 0, f"no Q1..Qn found in {questions}; coverage not checked"))
        elif len(asked) != len(secs):
            fails.append(("coverage", 0, f"{len(asked)} questions in {os.path.basename(questions)}, "
                                         f"{len(secs)} answer sections in {name}"))
    return fails, warns


def main():
    ap = argparse.ArgumentParser(description="Check a compliance pack for leftovers, missing records and length.")
    ap.add_argument("pack")
    ap.add_argument("--file", default="00-replies.md")
    ap.add_argument("--questions")
    ap.add_argument("--budget", type=int, default=250)
    a = ap.parse_args()
    try:
        fails, warns = lint(a.pack, a.file, a.questions, a.budget)
    except OSError as err:
        print(f"lint_pack: {err}", file=sys.stderr)
        sys.exit(2)
    for level, found in (("fail", fails), ("warn", warns)):
        for kind, n, what in sorted(found, key=lambda f: f[1]):
            where = f"line {n}" if n else "-"
            print(f"{level}  {kind:12} {where:9} {what}")
    print(f"lint_pack: {len(fails)} fail, {len(warns)} warn")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()

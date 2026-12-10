#!/usr/bin/env python3
"""Judge eval cases over several runs, by the pass bar in references/acceptance-criteria.md.

Usage:
  eval_summary.py <run dir or jev-grading.json> [...] [--min-score 0.90]

Reads the jev-grading.json that scripts/jev_grade.py wrote for each run and groups the runs by case. A case passes
when no critical assertion failed or came back unsure in any run, and its score averaged over the runs is at least
--min-score. Unsure counts as 0 until a person reads the run.

Exit 1 when any case fails, 2 when a file can't be read.
"""
import argparse
import json
import os
import sys
from collections import defaultdict


def load(path):
    if os.path.isdir(path):
        path = os.path.join(path, "jev-grading.json")
    with open(path, encoding="utf-8") as fh:
        run = json.load(fh)
    if "score" not in run:
        raise ValueError(f"{path} has no score: grade it again with the current jev_grade.py")
    return path, run


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("runs", nargs="+")
    ap.add_argument("--min-score", type=float, default=0.90)
    a = ap.parse_args()
    cases = defaultdict(list)
    try:
        for p in a.runs:
            path, run = load(p)
            cases[run.get("case", "?")].append((path, run))
    except (OSError, ValueError) as err:
        print(f"eval_summary: {err}", file=sys.stderr)
        sys.exit(2)
    failed = 0
    for case, runs in sorted(cases.items()):
        mean = sum(r["score"] for _, r in runs) / len(runs)
        critical = sorted({t for _, r in runs for t in r["critical_not_passed"]})
        ok = not critical and mean >= a.min_score
        failed += not ok
        print(f"{'pass' if ok else 'FAIL'}  {case}: {len(runs)} runs, mean score {mean:.2f}, "
              f"{len(critical)} critical not passed")
        for t in critical:
            print(f"        critical: {t}")
        if len(runs) < 3:
            print("        note: the pass bar asks for 3 runs per case")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()

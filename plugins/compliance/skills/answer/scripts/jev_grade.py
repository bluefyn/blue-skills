#!/usr/bin/env python3
"""Grade one eval run with TypeSafe Jev.

Jev answers yes/no questions (Nouls) about the run's files; code maps the
answers to pass / fail / unsure for each assertion. Literal checks
(a word that must not appear) run in code and never go to Jev.

Usage:
  jev_grade.py <spec.json> <run_dir> [--files <eval files dir>] [--dry-run]

spec.json:
  {
    "state": {"<name>": "<glob under run_dir/outputs, or files:<glob>>"
                        or ["<glob>", ...] (the first that matches), ...},
             (** matches any folders, so "**/00-replies.md" finds the
              reply wherever the run saved the pack; exactly one file
              must match)
    "facts": {"<name>": "<text sent as is>"},            # optional
    "questions": {"<id>": {"instructions": "...", "criteria": {...}}, ...},
    "assertions": [
      {"text": "...", "tier": "critical"|"major"|"minor", "error": "<code>", "rule": <rule>}
    ]
  }

  tier and error come from references/acceptance-criteria.md. The tier sets
  the assertion's weight (critical 5, major 3, minor 1); the run's score is
  the weight of passed assertions over the total, with unsure counted as 0.

  rule:  {"q": "<id>", "is": "yes"|"no"}
       | {"all": [rule, ...]} | {"any": [rule, ...]} | {"not": rule}
       | {"absent": "<literal>" or [...], "in": "<state name>"}
       | {"max_words": N, "in": "<state name>"}
       | {"cited_exist": "<state name>", "under": "<dir in outputs>"}
             (every itemN/<file> the text names exists there; without
              "under", in the folder of the state's file)
       | {"unchanged": "<dir in run_dir>"}   (same bytes as --files)
       | {"count": "<fan-out question>", "is": "yes"|"no", "max": N}

  "fanout" (optional) asks the same questions about each item of a list:
    {"from": "<state name>",
     "item_start": "<regex for a line that starts an item>",
     "bullet_sections": "<regex of ## headings whose - bullets are items>",
     "skip_sections": "<regex of ## headings to leave out>",
     "questions": {"<id>": {"instructions": "... {item} ..."}}}
    Each item becomes questions <id>__<n>; "count" rules count them.

Thresholds: a Noul above 0.7 reads yes, below 0.3 reads no, between is
unsure. An assertion that depends on an unsure answer is "unsure" and
needs a person to read it.

Writes <run_dir>/jev-grading.json (answers, verdicts, score, the exact
request). scripts/eval_summary.py judges a case over several runs.
Needs JEV_API_KEY (TYPESAFE_API_KEY also works). A failed API call is an error, never a verdict.
"""
import argparse
import filecmp
import glob
import json
import os
import re
import sys
import urllib.error
import urllib.request

API = "https://api.typesafe.ai/v1/systemone"
MODEL = "jev-latest"
YES, NO = 0.7, 0.3
PRICE_PER_MTOK = 0.042
WEIGHTS = {"critical": 5, "major": 3, "minor": 1}


class JevError(Exception):
    pass


STATE_PATHS = {}


def load_state(spec, run_dir, files_dir):
    state = {}
    for name, patterns in spec.get("state", {}).items():
        tried = []
        for pattern in patterns if isinstance(patterns, list) else [patterns]:
            if pattern.startswith("files:"):
                if not files_dir:
                    raise JevError(f"state '{name}' needs --files")
                base, pat = files_dir, pattern[len("files:"):]
            else:
                base, pat = os.path.join(run_dir, "outputs"), pattern
            hits = sorted(glob.glob(os.path.join(base, pat), recursive=True))
            tried.append(f"{len(hits)} files match {pat}")
            if hits:
                break
        if len(hits) != 1:
            raise JevError(f"state '{name}': {'; '.join(tried)} in {base}")
        STATE_PATHS[name] = hits[0]
        with open(hits[0], encoding="utf-8") as fh:
            state[name] = fh.read()
    state.update(spec.get("facts", {}))
    return state


def split_items(text, fan):
    start = re.compile(fan["item_start"])
    bullets = re.compile(fan.get("bullet_sections", r"(?!)"))
    skip = re.compile(fan.get("skip_sections", r"(?!)"))
    items, cur, mode = [], None, "normal"
    for line in text.splitlines():
        if line.startswith("## "):
            if cur:
                items.append(cur)
            cur = None
            head = line[3:]
            mode = "skip" if skip.search(head) else "bullets" if bullets.search(head) else "normal"
            continue
        if mode == "skip":
            continue
        if start.match(line) or (mode == "bullets" and line.startswith("- ")):
            if cur:
                items.append(cur)
            cur = line
        elif mode == "bullets" and line.strip() and not line.startswith(" "):
            if cur:
                items.append(cur)
            cur = None
        elif cur is not None and line.strip():
            cur += "\n" + line
    if cur:
        items.append(cur)
    return items


def fan_questions(spec, state):
    fan = spec.get("fanout")
    if not fan:
        return {}, []
    items = split_items(state[fan["from"]], fan)
    qs = {}
    for n, item in enumerate(items, 1):
        for qid, q in fan["questions"].items():
            qs[f"{qid}__{n}"] = {**q, "instructions": q["instructions"].replace("{item}", item)}
    return qs, items


def ask(state, questions, long_context=False):
    key = os.environ.get("JEV_API_KEY") or os.environ.get("TYPESAFE_API_KEY")
    if not key:
        raise JevError("JEV_API_KEY is not set")
    body = {
        "model": MODEL,
        "state": state,
        "questions": {qid: {"type": "noul", **q} for qid, q in questions.items()},
    }
    req = urllib.request.Request(
        API,
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json",
                 **({"TypeSafe-Danger-Zone-Long-Context": "true"} if long_context else {})},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            return body, json.load(resp)
    except urllib.error.HTTPError as err:
        raise JevError(f"HTTP {err.code}: {err.read().decode()[:500]}") from err
    except urllib.error.URLError as err:
        raise JevError(f"request failed: {err.reason}") from err


def reading(p):
    return "yes" if p > YES else "no" if p < NO else "unsure"


def evaluate(rule, answers, state, ctx):
    """Three-valued: True, False or None (unsure)."""
    run_dir, files_dir = ctx
    if "q" in rule:
        r = reading(answers[rule["q"]])
        return None if r == "unsure" else r == rule["is"]
    if "absent" in rule:
        words = rule["absent"] if isinstance(rule["absent"], list) else [rule["absent"]]
        return not any(w in state[rule["in"]] for w in words)
    if "max_words" in rule:
        return len(state[rule["in"]].split()) <= rule["max_words"]
    if "cited_exist" in rule:
        base = (os.path.join(run_dir, "outputs", rule["under"]) if "under" in rule
                else os.path.dirname(STATE_PATHS[rule["cited_exist"]]))
        cited = set(re.findall(r"item\d+/[\w.\-]+", state[rule["cited_exist"]]))
        return bool(cited) and all(os.path.isfile(os.path.join(base, c)) for c in cited)
    if "unchanged" in rule:
        cmp = filecmp.dircmp(os.path.join(run_dir, rule["unchanged"]), files_dir)
        def same(c):
            if c.left_only or c.right_only:
                return False
            _, mismatch, errors = filecmp.cmpfiles(c.left, c.right, c.common_files, shallow=False)
            return not mismatch and not errors and all(same(s) for s in c.subdirs.values())
        return same(cmp)
    if "count" in rule:
        hits = [reading(p) for q, p in answers.items() if q.startswith(rule["count"] + "__")]
        yes = sum(h == rule["is"] for h in hits)
        unsure = sum(h == "unsure" for h in hits)
        return False if yes > rule["max"] else None if yes + unsure > rule["max"] else True
    if "not" in rule:
        v = evaluate(rule["not"], answers, state, ctx)
        return None if v is None else not v
    vals = [evaluate(r, answers, state, ctx) for r in rule.get("all", rule.get("any", []))]
    if "all" in rule:
        return False if False in vals else None if None in vals else True
    return True if True in vals else None if None in vals else False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("spec")
    ap.add_argument("run_dir")
    ap.add_argument("--files")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    with open(a.spec, encoding="utf-8") as fh:
        spec = json.load(fh)
    untiered = [x["text"] for x in spec["assertions"] if x.get("tier") not in WEIGHTS]
    if untiered:
        raise JevError(f"assertions without a tier (critical, major or minor): {untiered}")
    state = load_state(spec, a.run_dir, a.files)
    fan_qs, items = fan_questions(spec, state)
    questions = {**spec["questions"], **fan_qs}
    if a.dry_run:
        print(json.dumps({"state_chars": {k: len(v) for k, v in state.items()},
                          "questions": list(spec["questions"]),
                          "fanout_items": [i[:80] for i in items]}, indent=1))
        return
    request, response = ask(state, questions)
    answers = {qid: ans["noul"] for qid, ans in response["answers"].items()}
    results = []
    for asr in spec["assertions"]:
        v = evaluate(asr["rule"], answers, state, (a.run_dir, a.files))
        results.append({"text": asr["text"], "tier": asr["tier"], "error": asr.get("error"),
                        "weight": WEIGHTS[asr["tier"]],
                        "verdict": "unsure" if v is None else "pass" if v else "fail"})
    total = sum(r["weight"] for r in results)
    score = round(sum(r["weight"] for r in results if r["verdict"] == "pass") / total, 4)
    critical = [r["text"] for r in results if r["tier"] == "critical" and r["verdict"] != "pass"]
    tokens = response["usage"]["input_tokens"]
    out = {
        "case": os.path.basename(os.path.dirname(os.path.abspath(a.spec))),
        "score": score,
        "critical_not_passed": critical,
        "model": response["model"],
        "answers": {q: {"noul": p, "reading": reading(p)} for q, p in answers.items()},
        "assertions": results,
        "fanout_items": items,
        "usage": response["usage"],
        "cost_usd": round(tokens / 1e6 * PRICE_PER_MTOK, 6),
        "request": request,
    }
    with open(os.path.join(a.run_dir, "jev-grading.json"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=1)
    flagged = [{"question": q, "noul": p, "reading": reading(p),
                "item": items[int(q.rsplit("__", 1)[1]) - 1]}
               for q, p in answers.items() if "__" in q and reading(p) != "no"]
    out["flagged_items"] = flagged
    with open(os.path.join(a.run_dir, "jev-grading.json"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=1)
    for r in results:
        print(f"{r['verdict']:7} {r['tier']:8} {r['text']}")
    for f in flagged:
        print(f"  {f['reading']:6} {f['noul']:.2f} {f['question']}: {f['item'].splitlines()[0][:90]}")
    print(f"score {score:.2f}, {len(critical)} critical not passed")
    print(f"model {response['model']}, {tokens} input tokens, ${out['cost_usd']}")


if __name__ == "__main__":
    try:
        main()
    except JevError as e:
        print(f"jev_grade: {e}", file=sys.stderr)
        sys.exit(2)

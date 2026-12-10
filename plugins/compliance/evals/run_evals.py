#!/usr/bin/env python3
"""Run the compliance eval suite, grade every run twice and judge each case by the pass bar.

Usage (from anywhere; needs JEV_API_KEY or TYPESAFE_API_KEY for the Jev grading):
  run_evals.py [--runs 3] [--case <glob>] [-j 4] [--out <dir>] [--no-jev]
  run_evals.py --regrade <earlier out dir>     grade the kept runs again, without running the agents

0. The plugin is staged in a temporary folder with the skills of the plugins it depends on (writing) copied in, and
   its dependencies removed. `claude plugin eval` doesn't resolve a path target's dependencies: it leaves the whole
   plugin unloaded, and the runs then test plain Claude without the skills.
1. `claude plugin eval` runs every case --runs times, without a no-plugin arm, and keeps each run's workspace. Its
   own LLM graders (graders/*.md, weighted by tier) grade each run.
2. Each run's workspace is copied to <out>/<case>/run-<n>/outputs. inputs/ holds the case's own files as the run
   left them, for the "unchanged" rule. Two more files go in outputs/: _final-message.md (the run's last reply)
   and _created.md (every text file the run created or changed, outside work folders and questions-for-user.md),
   so a spec needn't guess the names a run chose. scripts/jev_grade.py then grades the run with the case's
   jev-checks.json.
3. <out>/summary.md and summary.json give, per case and per grader source (runner, Jev), the weighted score of each
   run, the critical assertions that didn't pass, and the verdict.

What the evals don't cover: inside a run, the skills' own Jev checks (jev_review.py) fail for lack of a key. The
runner passes on only EVAL_* variables and drops names that look like credentials, on purpose, and the key stays out
of the sandbox. The skills then carry on without those checks, as they are told to. Jev still grades the runs from
outside.

A case passes when both sources meet the bar in skills/answer/references/acceptance-criteria.md: no critical
assertion failed or unsure in any run, and a mean score of at least 0.90. A Jev call that fails leaves the case
"incomplete", never passed.
"""
import argparse
import datetime
import fnmatch
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile

PLUGIN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EVALS = os.path.join(PLUGIN, "evals")
JEV_GRADE = os.path.join(PLUGIN, "skills", "answer", "scripts", "jev_grade.py")
TOOLS = ["Read", "Glob", "Grep", "Skill", "Write", "Edit", "Bash", "Agent"]
CRITICAL_WEIGHT = 5
MIN_SCORE = 0.90


def cases(pattern):
    found = {}
    for skill in sorted(os.listdir(EVALS)):
        sdir = os.path.join(EVALS, skill)
        if not os.path.isdir(sdir):
            continue
        for name in sorted(os.listdir(sdir)):
            cdir = os.path.join(sdir, name)
            if os.path.isfile(os.path.join(cdir, "case.yaml")) and fnmatch.fnmatch(name, pattern):
                found[name] = cdir
    return found


def stage():
    """A copy of the plugin with its dependencies' skills inside it, for the eval runner to load."""
    root = tempfile.mkdtemp(prefix="compliance-eval-")
    dest = os.path.join(root, "compliance")
    shutil.copytree(PLUGIN, dest, ignore=shutil.ignore_patterns("results", "__pycache__"))
    manifest = os.path.join(dest, ".claude-plugin", "plugin.json")
    with open(manifest, encoding="utf-8") as fh:
        meta = json.load(fh)
    for dep in meta.pop("dependencies", []):
        skills = os.path.join(os.path.dirname(PLUGIN), dep, "skills")
        for name in os.listdir(skills):
            target = os.path.join(dest, "skills", name)
            if os.path.exists(target):
                sys.exit(f"run_evals: {dep} has a skill named {name}, like compliance")
            shutil.copytree(os.path.join(skills, name), target)
    with open(manifest, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
    return dest


def run_suite(a, out, plugin):
    cmd = ["claude", "plugin", "eval", plugin, "--eval-dir", "evals", "--runs", str(a.runs),
           "--ablation", "none", "--scaffold", "--trust-plugin", "--no-publish", "--keep-temp",
           "--threshold", "0", "-j", str(a.concurrency), "--allow-tools", *TOOLS,
           "--output-dir", out, "--json", os.path.join(out, "run.json")]
    if a.case != "*":
        cmd += ["--case", a.case]
    print("$ " + " ".join(cmd), flush=True)
    with open(os.path.join(out, "eval.log"), "w") as log:
        code = subprocess.call(cmd, stdout=log, stderr=subprocess.STDOUT)
    if not os.path.isfile(os.path.join(out, "run.json")):
        sys.exit(f"run_evals: claude plugin eval exited {code} without a result; see {out}/eval.log")
    with open(os.path.join(out, "run.json"), encoding="utf-8") as fh:
        return json.load(fh)


def unseal(kept):
    """The runner keeps a run's home sealed (mode 000) and the kept directory read-only; open them to read."""
    for d in (kept, os.path.join(kept, "sealed")):
        if os.path.isdir(d):
            os.chmod(d, stat.S_IRWXU)


def remove_kept(kept):
    def force(func, path, _):
        os.chmod(os.path.dirname(path), stat.S_IRWXU)
        if os.path.isdir(path):
            os.chmod(path, stat.S_IRWXU)
        func(path)
    if os.path.basename(kept).startswith("e-") and os.path.dirname(kept) in ("/private/tmp", "/tmp"):
        shutil.rmtree(kept, onerror=force)


def collect(run, cdir, run_dir):
    """Copy the run's workspace to run_dir/outputs, and the case files as left to run_dir/inputs."""
    trace = run.get("tracePath")
    if not trace:
        return "no trace path"
    kept = os.path.dirname(os.path.dirname(trace))
    unseal(kept)
    cwd = os.path.join(kept, "sealed", "home", "cwd")
    if not os.path.isdir(cwd):
        return f"no workspace at {cwd}"
    os.makedirs(run_dir, exist_ok=True)
    shutil.copytree(cwd, os.path.join(run_dir, "outputs"), symlinks=True,
                    ignore=shutil.ignore_patterns(".claude", ".git"))
    shutil.copy(trace, os.path.join(run_dir, "trace.jsonl"))
    files = os.path.join(cdir, "files")
    for root, _, names in os.walk(files):
        for name in names:
            rel = os.path.relpath(os.path.join(root, name), files)
            src = os.path.join(cwd, rel)
            if os.path.isfile(src):
                dst = os.path.join(run_dir, "inputs", rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(src, dst)
    os.makedirs(os.path.join(run_dir, "inputs"), exist_ok=True)
    remove_kept(kept)
    return None


TEXT_EXT = (".md", ".txt", ".csv", ".json", ".yaml", ".yml", ".html")


def derive(run_dir, cdir):
    """Write outputs/_final-message.md and outputs/_created.md for specs that can't know a run's file names."""
    outputs = os.path.join(run_dir, "outputs")
    final = ""
    try:
        with open(os.path.join(run_dir, "trace.jsonl"), encoding="utf-8") as fh:
            for line in fh:
                e = json.loads(line)
                if e.get("type") == "result" and isinstance(e.get("result"), str):
                    final = e["result"]
    except (OSError, ValueError):
        pass
    with open(os.path.join(outputs, "_final-message.md"), "w", encoding="utf-8") as fh:
        fh.write(final + "\n")
    files = os.path.join(cdir, "files")
    parts = []
    for root, dirs, names in os.walk(outputs):
        dirs[:] = sorted(d for d in dirs if d != "work" and not d.endswith("-work"))
        for name in sorted(names):
            path = os.path.join(root, name)
            rel = os.path.relpath(path, outputs)
            if (name.startswith("_") or name == "questions-for-user.md"
                    or not name.lower().endswith(TEXT_EXT)):
                continue
            original = os.path.join(files, rel)
            with open(path, encoding="utf-8", errors="replace") as fh:
                text = fh.read()
            if os.path.isfile(original):
                with open(original, encoding="utf-8", errors="replace") as fh:
                    if fh.read() == text:
                        continue
            parts.append(f"### File: {rel}\n\n{text.rstrip()}\n")
    with open(os.path.join(outputs, "_created.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(parts) if parts else "(the run created no files)\n")


def skill_calls(trace):
    names = []
    try:
        with open(trace, encoding="utf-8") as fh:
            for line in fh:
                e = json.loads(line)
                if e.get("type") != "assistant":
                    continue
                for c in e["message"]["content"]:
                    if c.get("type") == "tool_use" and c.get("name") == "Skill":
                        names.append(c["input"].get("skill") or c["input"].get("command"))
    except (OSError, ValueError, KeyError):
        pass
    return names


def jev(cdir, run_dir):
    proc = subprocess.run([sys.executable, "-I", JEV_GRADE, os.path.join(cdir, "jev-checks.json"), run_dir,
                           "--files", os.path.join(cdir, "files")], capture_output=True, text=True)
    path = os.path.join(run_dir, "jev-grading.json")
    if proc.returncode != 0 or not os.path.isfile(path):
        return {"error": (proc.stderr or proc.stdout).strip()[-500:]}
    with open(path, encoding="utf-8") as fh:
        g = json.load(fh)
    return {"score": g["score"], "critical": g["critical_not_passed"],
            "failed": [x["text"] for x in g["assertions"] if x["verdict"] != "pass"]}


def runner_grade(run, graders):
    text = {g["name"]: g["graderMarkdown"].strip() for g in graders}
    scored = [g for g in run["graders"] if g.get("scored", True)]
    return {"score": run["score"],
            "critical": [text[g["name"]] for g in scored if not g["passed"] and g["weight"] >= CRITICAL_WEIGHT],
            "failed": [text[g["name"]] for g in scored if not g["passed"]],
            "error": run.get("error")}


def verdict(runs, key):
    grades = [r[key] for r in runs]
    if not grades or any(g.get("error") for g in grades):
        return "incomplete", None
    mean = sum(g["score"] for g in grades) / len(grades)
    critical = any(g["critical"] for g in grades)
    return ("pass" if not critical and mean >= MIN_SCORE else "fail"), round(mean, 3)


def write_summary(out, result, summary):
    plugin = result["suite"]["plugins"][0]
    lines = [f"# Compliance evals: {plugin['name']} {plugin['version']}", "",
             f"Run {result['startedAt'][:16].replace('T', ' ')} UTC with Claude Code {result['claudeVersion']}, "
             f"{summary['runs']} runs per case. Agent cost ${result['costUsd']:.2f}.", "",
             "Pass bar: no critical assertion failed or unsure in any run, and a mean weighted score of at least "
             f"{MIN_SCORE:.2f}, for both the runner's graders and Jev.", "",
             "| Case | Verdict | Runner mean | Jev mean | Skills used |", "| --- | --- | --- | --- | --- |"]
    for c in summary["cases"]:
        fmt = lambda v: "-" if v is None else f"{v:.2f}"
        used = ", ".join(sorted({s for r in c["runs"] for s in r["skills"]})) or "none"
        lines.append(f"| {c['name']} | {c['verdict']} | {fmt(c['runner_mean'])} | {fmt(c['jev_mean'])} | {used} |")
    for c in summary["cases"]:
        lines += ["", f"## {c['name']}", ""]
        for n, r in enumerate(c["runs"], 1):
            jev_part = (f"Jev error: {r['jev']['error']}" if r["jev"].get("error")
                        else f"Jev {r['jev']['score']:.2f}") if r.get("jev") else "Jev not run"
            lines.append(f"- Run {n}: runner {r['runner']['score']:.2f}, {jev_part}, "
                         f"skills: {', '.join(r['skills']) or 'none'}")
            for t in sorted(set(r["runner"]["failed"]) | set((r.get("jev") or {}).get("failed", []))):
                crit = t in r["runner"]["critical"] or t in (r.get("jev") or {}).get("critical", [])
                lines.append(f"  - {'critical: ' if crit else ''}{t}")
    with open(os.path.join(out, "summary.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    with open(os.path.join(out, "summary.json"), "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=1)


def main():
    ap = argparse.ArgumentParser(description="Run and judge the compliance eval suite.")
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--case", default="*")
    ap.add_argument("-j", "--concurrency", type=int, default=4)
    ap.add_argument("--out")
    ap.add_argument("--no-jev", action="store_true")
    ap.add_argument("--regrade", metavar="OUT")
    a = ap.parse_args()
    if not a.no_jev and not (os.environ.get("JEV_API_KEY") or os.environ.get("TYPESAFE_API_KEY")):
        sys.exit("run_evals: set JEV_API_KEY (or TYPESAFE_API_KEY), or pass --no-jev")
    stamp = datetime.datetime.utcnow().strftime("%Y%m%d-%H%M%S")
    out = os.path.abspath(a.regrade or a.out or os.path.join(EVALS, "results", stamp))
    os.makedirs(out, exist_ok=True)
    known = cases(a.case)
    if a.regrade:
        with open(os.path.join(out, "run.json"), encoding="utf-8") as fh:
            result = json.load(fh)
    else:
        plugin = stage()
        try:
            result = run_suite(a, out, plugin)
        finally:
            shutil.rmtree(os.path.dirname(plugin), ignore_errors=True)
    summary = {"version": result["suite"]["plugins"][0]["version"], "runs": a.runs, "cases": []}
    for case in result["cases"]:
        cdir = known.get(case["name"]) or os.path.join(PLUGIN, case["dir"])
        runs = []
        for n, run in enumerate(case["arms"]["with"], 1):
            run_dir = os.path.join(out, case["name"], f"run-{n}")
            problem = None if a.regrade else collect(run, cdir, run_dir)
            if not problem:
                derive(run_dir, cdir)
            entry = {"runner": runner_grade(run, case["graders"]),
                     "skills": skill_calls(os.path.join(run_dir, "trace.jsonl"))}
            if problem:
                entry["jev"] = {"error": problem}
            elif not a.no_jev:
                entry["jev"] = jev(cdir, run_dir)
            runs.append(entry)
            print(f"{case['name']} run {n}: runner {entry['runner']['score']:.2f}"
                  + (f", jev {entry['jev'].get('score', 'error')}" if "jev" in entry else ""), flush=True)
        rv, rmean = verdict(runs, "runner")
        jv, jmean = verdict(runs, "jev") if not a.no_jev else ("skipped", None)
        final = ("incomplete" if "incomplete" in (rv, jv)
                 else "pass" if rv == "pass" and jv in ("pass", "skipped") else "fail")
        summary["cases"].append({"name": case["name"], "verdict": final, "runner_mean": rmean,
                                 "jev_mean": jmean, "runs": runs})
    write_summary(out, result, summary)
    print(open(os.path.join(out, "summary.md"), encoding="utf-8").read())
    sys.exit(0 if all(c["verdict"] == "pass" for c in summary["cases"]) else 1)


if __name__ == "__main__":
    main()

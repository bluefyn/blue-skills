## Testing these skills

Resolve paths from the answer skill directory. Run remote grading only with permission to send those files to TypeSafe.

The test cases live in the plugin's `evals/<skill>/<case>/` folders (`../../evals/`), because `claude plugin eval` won't read cases inside `skills/`. Each case has a `jev-checks.json`. `scripts/jev_grade.py <jev-checks.json> <run dir> --files <case>/files` asks TypeSafe Jev the case's yes/no questions about a run's files and writes `jev-grading.json` with a pass, fail or unsure for each assertion, and the run's weighted score. Unsure means a person reads it. It sends the run's files to TypeSafe and needs `TYPESAFE_API_KEY`.

Every assertion has a tier and an error code from `references/acceptance-criteria.md`; the tier sets its weight, and each grader's `weight` matches it. Run each case 3 times, then `scripts/eval_summary.py <run dir>...` judges each case by the pass bar: no critical assertion failed or unsure in any run, and a mean score of at least 0.90. `npm test` checks that the tiers, weights and graders agree.

To run the whole suite: `python3 -I ../../evals/run_evals.py` (needs `TYPESAFE_API_KEY`). It runs every case 3 times with the skills loaded, grades each run with the runner's graders and with Jev, and writes `summary.md` with a verdict per case. The skills' own Jev checks inside a run get no key, because the eval sandbox keeps credentials out, so the evals don't cover them.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { nextStep, readPr, redCheckIds } from '../../blue-factory/scripts/blue-status.mjs';
import { collect, fetchPullRequest, openQuestions, parseOptions, pendingFeedback, PrFeedbackError, settled, verdict, watch, watermark } from './pr-feedback.mjs';

const VIEWER = 'eng';
const ENGINEER = { login: VIEWER, __typename: 'User' };
const OTHER = { login: 'karen', __typename: 'User' };
const RABBIT = { login: 'coderabbitai', __typename: 'Bot' };
const NOTE = '> [!NOTE]\n> 🤖 **Claude responding on behalf of eng**\n\nFixed in abc123.';

let commentCount = 0;

function comment(author, body, createdAt = '2026-10-30T10:00:00Z', id = `C${(commentCount += 1)}`) {
  return { id, author, body, url: `https://github.com/x/y/pull/1#${id}`, createdAt };
}

function pr({ comments = [], reviews = [], threads = [] } = {}) {
  return {
    mergeable: 'MERGEABLE',
    comments: { nodes: comments },
    reviews: { nodes: reviews },
    reviewThreads: { nodes: threads },
  };
}

function thread(id, isResolved, comments) {
  return { id, isResolved, path: 'libs/x.ts', line: 4, comments: { nodes: comments } };
}

const feedback = (parts, since) => pendingFeedback(pr(parts), VIEWER, since);

describe('pendingFeedback threads', () => {
  const threadIds = (threads, since) => feedback({ threads }, since).threads.map((t) => t.id);

  it('keeps every open thread', () => {
    assert.deepEqual(threadIds([thread('open', false, [comment(RABBIT, 'bug')])]), ['open']);
  });

  it('brings back a resolved thread where an engineer answered our reply', () => {
    const answered = thread('answered', true, [comment(OTHER, 'why?'), comment(ENGINEER, NOTE), comment(OTHER, 'use B')]);

    assert.deepEqual(threadIds([answered]), ['answered']);
  });

  it('keeps an engineer reply after ours even when a bot answered it later', () => {
    const botLast = thread('bot-last', true, [comment(RABBIT, 'bug'), comment(ENGINEER, NOTE), comment(OTHER, 'no, do X'), comment(RABBIT, 'noted')]);

    assert.deepEqual(threadIds([botLast]), ['bot-last']);
  });

  it('leaves a resolved thread alone when CodeRabbit wrote after our reply', () => {
    const acked = thread('acked', true, [comment(RABBIT, 'bug'), comment(ENGINEER, NOTE), comment(RABBIT, 'looks good')]);

    assert.deepEqual(threadIds([acked]), []);
  });

  it('leaves alone a resolved thread we never replied to, or where our reply is last', () => {
    const byHand = thread('by-hand', true, [comment(OTHER, 'nit')]);
    const done = thread('done', true, [comment(OTHER, 'nit'), comment(ENGINEER, NOTE)]);

    assert.deepEqual(threadIds([byHand, done]), []);
  });

  it("doesn't count another engineer's agent reply as ours", () => {
    const theirs = thread('theirs', false, [comment(RABBIT, 'bug'), comment(OTHER, '> [!NOTE]\n> 🤖 on behalf of karen\n\nPlease rename it too.')]);
    const [open] = feedback({ threads: [theirs] }).threads;

    assert.equal(open.resolveOnly, false);
    assert.equal(open.comments.length, 2);
  });

  it('shows an engineer answer on a resolved thread only once, in the round after it', () => {
    const answered = thread('answered', true, [comment(ENGINEER, NOTE, '2026-10-30T10:00:00Z'), comment(OTHER, 'thanks', '2026-10-30T10:05:00Z', 'C-thanks')]);

    assert.deepEqual(threadIds([answered], '2026-10-30T10:01:00Z'), ['answered']);
    assert.deepEqual(threadIds([answered], '2026-10-30T10:05:00Z+C-thanks'), []);
  });

  it('marks an open thread whose last comment is ours as resolve-only, without its comments', () => {
    const [only] = feedback({ threads: [thread('t', false, [comment(RABBIT, 'bug'), comment(ENGINEER, NOTE)])] }).threads;

    assert.deepEqual(only, { id: 't', path: 'libs/x.ts', line: 4, resolveOnly: true, comments: [] });
  });

  it('strips hidden HTML comments and icon pictures, and labels bots', () => {
    const body = '<!-- fingerprint -->\n<picture><img src="major.svg"></picture>Real problem<!-- x\ny -->';
    const [open] = feedback({ threads: [thread('t', false, [comment(RABBIT, body)])] }).threads;

    assert.equal(open.comments[0].body, 'Real problem');
    assert.equal(open.comments[0].bot, true);
  });

  it('treats a deleted account as an engineer', () => {
    const [open] = feedback({ threads: [thread('t', false, [comment(null, 'from a ghost')])] }).threads;

    assert.equal(open.comments[0].bot, false);
  });
});

describe('pendingFeedback top-level comments and reviews', () => {
  it('keeps only what came after our last top-level reply, without empty bodies', () => {
    const result = feedback({
      comments: [
        comment(OTHER, 'old question', '2026-10-30T09:00:00Z'),
        comment(ENGINEER, NOTE, '2026-10-30T10:00:00Z'),
        comment(OTHER, 'new question', '2026-10-30T11:00:00Z'),
      ],
      reviews: [
        comment(RABBIT, 'old review', '2026-10-30T09:30:00Z'),
        comment(OTHER, '', '2026-10-30T11:00:00Z'),
        comment(RABBIT, '<!-- state -->\nOutside diff range comments (1)', '2026-10-30T12:00:00Z'),
      ],
    });

    assert.deepEqual(
      result.comments.map((c) => c.body),
      ['new question'],
    );
    assert.deepEqual(
      result.reviews.map((r) => r.body),
      ['Outside diff range comments (1)'],
    );
  });

  it('keeps everything when we have not replied at top level yet', () => {
    const result = feedback({ comments: [comment(OTHER, 'question')] });

    assert.equal(result.comments.length, 1);
  });

  it('drops CodeRabbit walkthrough summaries', () => {
    const walkthrough = comment(RABBIT, '<!-- This is an auto-generated comment: summarize by coderabbit.ai -->\n## Walkthrough');

    assert.deepEqual(feedback({ comments: [walkthrough] }).comments, []);
  });
});

describe('pendingFeedback rounds', () => {
  const round = {
    comments: [comment(OTHER, 'early', '2026-10-30T09:00:00Z')],
    reviews: [comment(RABBIT, 'nitpicks', '2026-10-30T10:00:00Z')],
    threads: [thread('t', false, [comment(RABBIT, 'bug', '2026-10-30T11:00:00Z')])],
  };

  it('marks the newest time anywhere, threads included, with the ids seen at that time', () => {
    const marked = pr({ ...round, comments: [...round.comments, comment(OTHER, 'same second', '2026-10-30T11:00:00Z', 'C-late')] });

    const [time, ...ids] = watermark(marked).split('+');

    assert.equal(time, '2026-10-30T11:00:00Z');
    assert.equal(ids.length, 2);
    assert.ok(ids.includes('C-late'));
  });

  it('with --since, keeps a comment from the same second as the mark that the mark did not see', () => {
    const seen = comment(OTHER, 'seen', '2026-10-30T11:00:00Z', 'C-seen');
    const sameSecond = comment(OTHER, 'same second, missed', '2026-10-30T11:00:00Z', 'C-new');
    const next = feedback({ comments: [seen, sameSecond] }, '2026-10-30T11:00:00Z+C-seen');

    assert.deepEqual(
      next.comments.map((c) => c.body),
      ['same second, missed'],
    );
  });

  it('with --since, drops top-level items the previous round saw but keeps open threads', () => {
    const next = feedback(round, '2026-10-30T09:30:00Z');

    assert.deepEqual(next.comments, []);
    assert.deepEqual(
      next.reviews.map((r) => r.body),
      ['nitpicks'],
    );
    assert.deepEqual(
      next.threads.map((t) => t.id),
      ['t'],
    );
  });

  it('with --since, keeps a comment posted mid-round, before our top-level reply', () => {
    const next = feedback(
      {
        comments: [
          comment(OTHER, 'posted while we fixed', '2026-10-30T10:05:00Z'),
          comment(ENGINEER, NOTE, '2026-10-30T10:12:00Z'),
        ],
      },
      '2026-10-30T10:00:00Z',
    );

    assert.deepEqual(
      next.comments.map((c) => c.body),
      ['posted while we fixed'],
    );
  });
});

describe('fetchPullRequest', () => {
  const threadsPage = (ids, endCursor, hasNextPage = Boolean(endCursor), at = '2026-10-30T10:00:00Z') => ({
    pageInfo: { hasNextPage, endCursor },
    nodes: ids.map((id) => thread(id, false, [comment(RABBIT, id, at)])),
  });
  const firstPage = (threads) => ({
    data: { viewer: { login: VIEWER }, repository: { pullRequest: { ...pr(), reviewThreads: threads } } },
  });
  const morePage = (threads) => ({ data: { repository: { pullRequest: { reviewThreads: threads } } } });

  const replay = (pages) => {
    const calls = [];

    const run = (query, fields) => {
      calls.push(fields.after);

      return pages[calls.length - 1];
    };

    return { calls, run };
  };

  it('pages through every review thread, asking for each next page by its cursor', () => {
    const { calls, run } = replay([firstPage(threadsPage(['a', 'b'], 'c1')), morePage(threadsPage(['c'], 'c2')), morePage(threadsPage(['d'], null))]);
    const { pullRequest, viewer } = fetchPullRequest('7', run);

    assert.deepEqual(
      pullRequest.reviewThreads.nodes.map((t) => t.id),
      ['a', 'b', 'c', 'd'],
    );
    assert.deepEqual(calls, [undefined, 'c1', 'c2']);
    assert.equal(viewer, VIEWER);
  });

  it('takes seenUpTo from the first request, so a later page cannot move it past unseen comments', () => {
    const { run } = replay([
      firstPage(threadsPage(['a'], 'c1', true, '2026-10-30T10:00:00Z')),
      morePage(threadsPage(['b'], null, false, '2026-10-30T10:09:00Z')),
    ]);

    assert.match(fetchPullRequest('7', run).seenUpTo, /^2026-10-30T10:00:00Z\+C\d+$/);
  });

  it('stops when GitHub reports more threads without moving the cursor', () => {
    const { run } = replay([firstPage(threadsPage(['a'], 'c1')), morePage(threadsPage(['b'], 'c1')), morePage(threadsPage(['b'], 'c1'))]);

    assert.throws(() => fetchPullRequest('7', run), { name: 'PrFeedbackError' });
  });
});

const HEAD = 'head-1';
const KAREN_APPROVED = { state: 'APPROVED', author: { login: 'karen' }, commit: { oid: HEAD } };

function check(name, conclusion = 'SUCCESS', status = 'COMPLETED') {
  return { __typename: 'CheckRun', name, status, conclusion, databaseId: 1, checkSuite: { workflowRun: { workflow: { name: 'CI' } } } };
}

const rollup = (checks) => ({ state: 'SUCCESS', contexts: { totalCount: checks.length, nodes: checks } });

const GREEN = [check('Validate Pull Request'), check('Dependency Audit')];
const RUNNING = [check('Validate Pull Request'), check('Dependency Audit', null, 'IN_PROGRESS')];
const RED = [check('Validate Pull Request', 'FAILURE'), check('Dependency Audit')];

// An open PR as GitHub returns it. By default GitHub lets it merge: approved on the head commit, checks green
// on the PR and on its base.
function open({
  state = 'OPEN',
  draft = false,
  mergeState = 'CLEAN',
  mergeable = mergeState === 'DIRTY' ? 'CONFLICTING' : 'MERGEABLE',
  review = 'APPROVED',
  reviewsBy = review === 'APPROVED' ? [KAREN_APPROVED] : [],
  requested = [],
  labels = [],
  checks = GREEN,
  baseChecks = GREEN,
  head = HEAD,
  ...feedbackParts
} = {}) {
  return {
    ...pr(feedbackParts),
    state,
    isDraft: draft,
    mergeable,
    mergeStateStatus: mergeState,
    reviewDecision: review,
    headRefOid: head,
    baseRef: { target: { statusCheckRollup: rollup(baseChecks) } },
    labels: { nodes: labels.map((name) => ({ name })) },
    latestOpinionatedReviews: { nodes: reviewsBy },
    reviewRequests: { nodes: requested.map((login) => ({ requestedReviewer: { login } })) },
    commits: { nodes: [{ commit: { statusCheckRollup: rollup(checks) } }] },
  };
}

const judge = (node, options) => verdict(node, pendingFeedback(node, VIEWER), options);
const OPEN_THREAD = thread('T-open', false, [comment(OTHER, 'rename this')]);

describe('verdict', () => {
  it('is ready when GitHub lets the PR merge and nothing waits on us', () => {
    assert.deepEqual({ ...judge(open()), fingerprint: null }, { state: 'ready', reason: 'GitHub lets the PR merge', todo: [], fingerprint: null });
  });

  it('ends on a merged or closed PR', () => {
    assert.equal(judge(open({ state: 'MERGED' })).state, 'merged');
    assert.equal(judge(open({ state: 'CLOSED' })).state, 'closed');
  });

  it('lists the work: conflicts, red checks, feedback', () => {
    const { state, todo } = judge(open({ mergeState: 'DIRTY', checks: RED, threads: [OPEN_THREAD], comments: [comment(RABBIT, 'nit')] }));

    assert.equal(state, 'work');
    assert.deepEqual(todo, ['resolve the merge conflicts with the base', 'fix 1 red check: CI / Validate Pull Request', 'answer 1 thread, 1 comment']);
  });

  it('is pending while checks run, while GitHub works out the merge, and before CI starts', () => {
    assert.equal(judge(open({ mergeState: 'BLOCKED', checks: RUNNING })).reason, 'checks are still running');
    assert.equal(judge(open({ mergeState: 'UNKNOWN', mergeable: 'UNKNOWN' })).state, 'pending');
    assert.equal(judge(open({ mergeState: 'BLOCKED', checks: [] })).reason, 'CI has not started yet');
  });

  it('marks a reading taken before GitHub knew whether the PR can merge, since it can miss a conflict', () => {
    assert.equal(judge(open({ mergeState: 'UNKNOWN', mergeable: 'UNKNOWN' })).transient, true);
    assert.equal(judge(open({ mergeable: 'UNKNOWN', threads: [OPEN_THREAD] })).transient, true);
    assert.equal(judge(open({ mergeState: 'BLOCKED', checks: RUNNING })).transient, undefined);
    assert.equal(judge(open()).transient, undefined);
    assert.equal(judge(open({ state: 'MERGED', mergeState: 'UNKNOWN' })).transient, undefined);
  });

  it('waits on people: a draft, a missing review', () => {
    assert.match(judge(open({ draft: true, mergeState: 'DRAFT' })).reason, /draft/);
    assert.equal(judge(open({ mergeState: 'BLOCKED', review: 'REVIEW_REQUIRED' })).reason, 'an approving review');
  });

  it('asks one approval of a risk/critical PR, like any other, as the main ruleset does', () => {
    assert.equal(judge(open({ labels: ['risk/critical'] })).state, 'ready');
    assert.equal(judge(open({ labels: ['risk/critical'], mergeState: 'BLOCKED', review: 'REVIEW_REQUIRED' })).reason, 'an approving review');
  });

  it('asks a reviewer who requested changes to look again once the fixes are in, then waits on them', () => {
    const changes = { mergeState: 'BLOCKED', review: 'CHANGES_REQUESTED', reviewsBy: [{ state: 'CHANGES_REQUESTED', author: { login: 'karen' }, commit: { oid: 'old' } }] };

    assert.deepEqual(judge(open({ ...changes, threads: [OPEN_THREAD] })).todo, ['answer 1 thread']);
    assert.deepEqual(judge(open(changes)).todo, ['re-request review from karen: the changes they asked for are in']);
    assert.equal(judge(open({ ...changes, requested: ['karen'] })).reason, 'karen to review the fixes (changes requested)');
  });

  it('asks for a new approval when GitHub blocks a PR approved on an older commit', () => {
    const stale = { mergeState: 'BLOCKED', reviewsBy: [{ ...KAREN_APPROVED, commit: { oid: 'old' } }] };

    assert.match(judge(open(stale)).todo[0], /^re-request review from karen: they approved an older commit/);
    assert.match(judge(open({ ...stale, requested: ['karen'] })).reason, /^karen to approve the newest push/);
    assert.match(judge(open({ mergeState: 'BLOCKED' })).reason, /^GitHub to allow the merge: the newest commit is approved/);
  });

  it('reads the approvals when GitHub gives no review decision, as it does under the main ruleset', () => {
    const noDecision = { mergeState: 'BLOCKED', review: null };

    assert.equal(judge(open({ ...noDecision, reviewsBy: [] })).reason, 'an approving review');
    assert.match(judge(open({ ...noDecision, reviewsBy: [{ ...KAREN_APPROVED, commit: { oid: 'old' } }] })).todo[0], /^re-request review from karen/);
    assert.equal(judge(open({ mergeState: 'CLEAN', review: null, reviewsBy: [] })).state, 'ready');
  });

  it('says it cannot read the block when GitHub blocks an approved PR that lists no approver', () => {
    const { state, reason } = judge(open({ mergeState: 'BLOCKED', reviewsBy: [] }));

    assert.equal(state, 'blocked');
    assert.match(reason, /a reason this script cannot read/);
  });

  it("leaves alone a red check that is red on the base too, or that the run ruled out", () => {
    const redOnBase = { checks: RED, baseChecks: RED };
    const ruledOut = ['CI / Validate Pull Request'];

    assert.deepEqual(judge(open({ mergeState: 'UNSTABLE', checks: RED })).todo, ['fix 1 red check: CI / Validate Pull Request']);
    assert.equal(judge(open({ mergeState: 'UNSTABLE', ...redOnBase })).reason, "GitHub lets the PR merge; red but not this PR's to fix: CI / Validate Pull Request");
    assert.equal(judge(open({ mergeState: 'UNSTABLE', checks: RED }), { ruledOut }).state, 'ready');
    assert.equal(judge(open({ mergeState: 'BLOCKED', ...redOnBase })).state, 'blocked');
  });

  it('rules a check out by workflow and job, so a job of the same name in another workflow still counts', () => {
    const deploy = { ...check('Validate Pull Request', 'FAILURE'), checkSuite: { workflowRun: { workflow: { name: 'Deploy' } } } };
    const { state, todo } = judge(open({ mergeState: 'UNSTABLE', checks: [...RED, deploy] }), { ruledOut: ['CI / Validate Pull Request'] });

    assert.equal(state, 'work');
    assert.deepEqual(todo, ['fix 1 red check: Deploy / Validate Pull Request']);
  });

  it('reports CI before the review wait while no workflow check has reported, as right after a push', () => {
    assert.equal(judge(open({ mergeState: 'BLOCKED', review: 'REVIEW_REQUIRED', checks: [] })).reason, 'CI has not started yet');
    assert.equal(judge(open({ mergeState: 'BLOCKED', review: 'REVIEW_REQUIRED' })).reason, 'an approving review');
  });

  it('waits on a question this run asked until an engineer answers it', () => {
    const question = comment(ENGINEER, NOTE);
    const node = open({ threads: [thread('T-asked', true, [comment(OTHER, 'why not B?'), question, comment(RABBIT, 'noted')])] });
    const questions = openQuestions(node, [question.url, 'https://github.com/x/y/pull/1#gone']);

    assert.deepEqual(questions, [question.url]);
    assert.equal(judge(node, { questions }).reason, 'an answer to 1 question this run asked');
  });

  it('drops a question once it is answered, even after our next reply in the same thread', () => {
    const question = comment(ENGINEER, NOTE);
    const answered = open({ threads: [thread('T-asked', true, [question, comment(OTHER, 'use B')])] });
    const fixed = open({ threads: [thread('T-asked', true, [question, comment(OTHER, 'use B', '2026-10-30T09:00:00Z'), comment(ENGINEER, NOTE)])] });

    assert.deepEqual(openQuestions(answered, [question.url]), []);
    assert.equal(judge(answered).state, 'work');
    assert.deepEqual(openQuestions(fixed, [question.url]), []);
  });

  it('keeps its fingerprint while GitHub is busy, and changes it when something needs a round', () => {
    const twoRunning = [check('Validate Pull Request', null, 'QUEUED'), check('Dependency Audit', null, 'IN_PROGRESS')];
    const before = judge(open({ mergeState: 'BLOCKED', checks: twoRunning })).fingerprint;

    assert.equal(judge(open({ mergeState: 'BLOCKED', checks: RUNNING })).fingerprint, before);
    assert.equal(judge(open({ mergeState: 'BLOCKED', checks: [] })).fingerprint, before);
    assert.notEqual(judge(open()).fingerprint, before);
    assert.notEqual(judge(open({ mergeState: 'BLOCKED', checks: RUNNING, comments: [comment(OTHER, 'one more thing')] })).fingerprint, before);
    assert.notEqual(judge(open({ mergeState: 'BLOCKED', checks: RUNNING, head: 'head-2' })).fingerprint, before);
  });

  it('changes its fingerprint when a waiting thread gets another reply', () => {
    const first = comment(OTHER, 'rename this');
    const one = judge(open({ threads: [thread('T-open', false, [first])] }));
    const two = judge(open({ threads: [thread('T-open', false, [first, comment(OTHER, 'and move it')])] }));

    assert.deepEqual(two.todo, one.todo);
    assert.notEqual(two.fingerprint, one.fingerprint);
  });
});

// /blue:status tells the engineer what to do with a PR, and babysit decides when it has work and when it
// is done. The two must agree on both, or status sends people to a babysit run that finds nothing, or
// babysit reports "ready" on a PR status won't let merge. Both sides get the same red-on-base set. Requested
// changes are left out: status can't see whether the reviewer was asked again, so it always sends them to
// babysit.
describe('verdict and /blue:status', () => {
  const task = { key: 'BLU-1', phase: 'ship', status: 'in_review', pr: { number: 7 } };
  const names = new Map([
    [GREEN, 'green'],
    [RUNNING, 'running'],
    [RED, 'red'],
  ]);
  const cases = [];

  for (const mergeState of ['CLEAN', 'UNSTABLE', 'BLOCKED', 'BEHIND', 'DIRTY', 'UNKNOWN']) {
    for (const review of ['APPROVED', 'REVIEW_REQUIRED', null]) {
      for (const draft of [false, true]) {
        for (const checks of [GREEN, RUNNING, RED]) {
          for (const baseChecks of [GREEN, RED]) {
            for (const threads of [[], [OPEN_THREAD]]) {
              for (const labels of [[], ['risk/critical']]) cases.push({ mergeState, review, draft, checks, baseChecks, threads, labels });
            }
          }
        }
      }
    }
  }

  it(`agree on work and on ready across ${cases.length} PR states`, () => {
    for (const each of cases) {
      const node = open(each);
      const live = readPr(node, null, redCheckIds(node.baseRef.target.statusCheckRollup));
      const step = nextStep(task, { live, merged: false });
      const { state } = judge(node);
      const label = JSON.stringify({ ...each, checks: names.get(each.checks), baseChecks: names.get(each.baseChecks), threads: each.threads.length });

      assert.equal(state === 'work', /^(\/blue:babysit-pr|run gh pr update-branch)/.test(step), `work: ${label} → ${state} vs "${step}"`);
      assert.equal(state === 'ready', step.startsWith('merge PR'), `ready: ${label} → ${state} vs "${step}"`);
    }
  });
});

describe('collect', () => {
  it('returns the mark, the verdict and the feedback from one reading', () => {
    const node = open({ threads: [OPEN_THREAD] });
    const report = collect('7', {}, () => ({ pullRequest: node, viewer: VIEWER, seenUpTo: 'mark' }));

    assert.equal(report.seenUpTo, 'mark');
    assert.equal(report.verdict.state, 'work');
    assert.deepEqual(report.approvals, [{ login: 'karen', onHead: true }]);
    assert.deepEqual(
      report.threads.map((t) => t.id),
      ['T-open'],
    );
  });
});

describe('collect approvals', () => {
  const approvalsFor = (node) => collect('7', {}, () => ({ pullRequest: node, viewer: VIEWER, seenUpTo: 'mark' })).approvals;

  it('says when an approval was made on a commit older than the head, even while there is work to do', () => {
    const stale = open({ threads: [OPEN_THREAD], reviewsBy: [{ ...KAREN_APPROVED, commit: { oid: 'old' } }] });

    assert.deepEqual(approvalsFor(stale), [{ login: 'karen', onHead: false }]);
  });

  it('lists nobody when no one approved', () => {
    const changes = [{ state: 'CHANGES_REQUESTED', author: { login: 'karen' }, commit: { oid: HEAD } }];

    assert.deepEqual(approvalsFor(open({ review: 'CHANGES_REQUESTED', reviewsBy: changes })), []);
  });
});

describe('watch', () => {
  const reading = (fingerprint, transient) => ({ verdict: { fingerprint, ...(transient && { transient }) } });
  const down = () => new PrFeedbackError('gh api graphql failed');

  // Plays the steps in order and repeats the last one. An error step is thrown, as a failed GitHub call is.
  function replay(steps) {
    const sleeps = [];
    let at = 0;

    const read = () => {
      const step = steps[Math.min(at, steps.length - 1)];

      at += 1;
      if (step instanceof Error) throw step;

      return step;
    };

    return { sleeps, read, sleep: (ms) => Promise.resolve(sleeps.push(ms)), readings: () => at };
  }

  it('returns the first reading whose fingerprint differs from --from, asking every few seconds', async () => {
    const { sleeps, read, sleep } = replay([reading('a'), reading('a'), reading('b')]);

    assert.deepEqual(await watch('7', { from: 'a', every: 60 }, { read, sleep }), reading('b'));
    assert.deepEqual(sleeps, [60_000, 60_000]);
  });

  it('returns at once when the PR already changed since --from', async () => {
    const { sleeps, read, sleep } = replay([reading('b')]);

    assert.deepEqual(await watch('7', { from: 'a', every: 60 }, { read, sleep }), reading('b'));
    assert.deepEqual(sleeps, []);
  });

  it('waits on its first reading when no --from is given', async () => {
    const { read, sleep } = replay([reading('a'), reading('a'), reading('c')]);

    assert.deepEqual(await watch('7', { every: 60 }, { read, sleep }), reading('c'));
  });

  it('reads again when GitHub is still working out the merge, so a moved base wakes no round', async () => {
    const { read, sleep, readings } = replay([reading('busy', true), reading('busy', true), reading('a'), reading('b')]);

    assert.deepEqual(await watch('7', { from: 'a', every: 60 }, { read, sleep }), reading('b'));
    assert.equal(readings(), 4);
  });

  it('takes "still working it out" as the state after five such readings in a row', async () => {
    const { read, sleep, readings } = replay([reading('busy', true)]);

    assert.deepEqual(await watch('7', { from: 'a', every: 60 }, { read, sleep }), reading('busy', true));
    assert.equal(readings(), 5);
  });

  it('tries again after a failed reading', async () => {
    const { read, sleep } = replay([down(), down(), down(), reading('b')]);

    assert.deepEqual(await watch('7', { from: 'a', every: 60 }, { read, sleep }), reading('b'));
  });

  it('gives up after five failed readings in a row', async () => {
    const { read, sleep, readings } = replay([down()]);

    await assert.rejects(watch('7', { from: 'a', every: 60 }, { read, sleep }), { name: 'PrFeedbackError' });
    assert.equal(readings(), 5);
  });
});

describe('parseOptions', () => {
  it('reads each option, repeating --ruled-out and --asked', () => {
    assert.deepEqual(parseOptions(['--since', 'm', '--ruled-out', 'IaC Scan', '--ruled-out', 'Dependency Audit', '--asked', 'https://x/1', '--from', 'f', '--every', '30']), {
      since: 'm',
      ruledOut: ['IaC Scan', 'Dependency Audit'],
      asked: ['https://x/1'],
      from: 'f',
      every: 30,
    });
    assert.deepEqual(parseOptions([]), { ruledOut: [], asked: [], every: 60 });
  });

  it('refuses an unknown option, a missing value and a wait under 15 seconds', () => {
    assert.equal(parseOptions(['--sinse', 'm']), null);
    assert.equal(parseOptions(['--since']), null);
    assert.equal(parseOptions(['--every', '1']), null);
    assert.equal(parseOptions(['stray']), null);
  });
});

describe('settled', () => {
  const reading = (transient) => ({ verdict: { fingerprint: 'a', ...(transient && { transient }) } });

  function readings(steps) {
    let at = 0;

    return { read: () => steps[Math.min(at++, steps.length - 1)], sleep: () => Promise.resolve(), count: () => at };
  }

  it('reads once when GitHub already knows whether the PR can merge', async () => {
    const { read, sleep, count } = readings([reading()]);

    assert.deepEqual(await settled('7', {}, { read, sleep }), reading());
    assert.equal(count(), 1);
  });

  it('reads again while the reading is transient, three times at most', async () => {
    const soon = readings([reading(true), reading()]);
    const never = readings([reading(true)]);

    assert.deepEqual(await settled('7', {}, soon), reading());
    assert.equal(soon.count(), 2);
    assert.deepEqual(await settled('7', {}, never), reading(true));
    assert.equal(never.count(), 3);
  });
});

describe('pendingFeedback on a thread with no comments', () => {
  it('keeps the open thread and does not throw', () => {
    const [empty] = feedback({ threads: [thread('T-empty', false, [])] }).threads;

    assert.equal(empty.resolveOnly, false);
    assert.deepEqual(empty.comments, []);
  });
});

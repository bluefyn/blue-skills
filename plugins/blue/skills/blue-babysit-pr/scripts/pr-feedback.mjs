#!/usr/bin/env node
// BLUE helper for /blue:babysit-pr (the blue plugin: skills/blue-babysit-pr).
//
// Usage:
//   node pr-feedback.mjs collect <pr> [options]    the PR as JSON: its unhandled feedback (comments, reviews,
//                                                  threads), seenUpTo (the mark to pass as --since next round),
//                                                  who approved and whether that was the head commit, and
//                                                  its verdict: what this run can do now, what it waits on,
//                                                  or that GitHub lets the PR merge
//   node pr-feedback.mjs watch <pr> [options]      ask GitHub once a minute and print the same JSON as soon as
//                                                  the verdict's fingerprint differs from --from
//   node pr-feedback.mjs reply <thread-id> <file>  post <file> as a reply in the thread, then resolve it;
//                                                  prints the reply's url
//   node pr-feedback.mjs resolve <thread-id>       resolve the thread without a reply
//
// Options for collect and watch:
//   --since <mark>         the previous round's seenUpTo: feedback up to it counts as handled
//   --ruled-out <check>    a red check this run proved isn't the PR's to fix, such as a flaky one, named as
//                          the verdict's todo names it: "<workflow> / <job>" (once per check; a check that is
//                          red on the base too needs no flag)
//   --asked <comment-url>  the url reply printed for a question this run asked an engineer (once per question)
//   --from <fingerprint>   watch only: the fingerprint to wait on; without it, the first one watch reads
//   --every <seconds>      watch only: how often to ask GitHub (default 60, at least 15)

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { CHECKS, MERGE_READY, PR_FIELDS, plural, readPr, redCheckIds } from '../../blue-factory/scripts/blue-status.mjs';

const AUTHOR = 'id author{login __typename} body url';

const THREADS = `pageInfo{hasNextPage endCursor} nodes{id isResolved path line comments(last:50){nodes{${AUTHOR} createdAt}}}`;

// What the verdict reads on top of the fields /blue:status reads (PR_FIELDS): whether GitHub sees a conflict,
// the head commit, the checks on the base's head (a check that is red there too isn't this PR's to fix), the
// commit each reviewer looked at, and who has been asked to review. GitHub merges a field selected twice with
// the same arguments, so latestOpinionatedReviews and reviewThreads each come back once.
const MERGE = `${PR_FIELDS} mergeable headRefOid
  baseRef{target{... on Commit{statusCheckRollup{${CHECKS}}}}}
  latestOpinionatedReviews(first:20,writersOnly:true){nodes{author{login} commit{oid}}}
  reviewRequests(first:20){nodes{requestedReviewer{... on User{login}}}}`;

// A review's createdAt is when its author started it; submittedAt is when it became visible.
// Comments and reviews take the newest page only: older ones came before any reply a round needs.
// Threads are paged in full, since one left out could be open.
const COLLECT_QUERY = `query($owner:String!,$repo:String!,$n:Int!){viewer{login} repository(owner:$owner,name:$repo){pullRequest(number:$n){${MERGE}
  comments(last:100){nodes{${AUTHOR} createdAt}}
  reviews(last:50){nodes{${AUTHOR} createdAt:submittedAt}}
  reviewThreads(first:100){${THREADS}}}}}`;

const MORE_THREADS_QUERY = `query($owner:String!,$repo:String!,$n:Int!,$after:String!){repository(owner:$owner,name:$repo){pullRequest(number:$n){
  reviewThreads(first:100,after:$after){${THREADS}}}}}`;

const REPLY_MUTATION = `mutation($t:ID!,$b:String!){
  addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$t,body:$b}){comment{url}}
  resolveReviewThread(input:{threadId:$t}){thread{isResolved}}}`;

const RESOLVE_MUTATION = `mutation($t:ID!){resolveReviewThread(input:{threadId:$t}){thread{isResolved}}}`;

// How many times in a row watch lets GitHub fail to answer before it gives up.
const MAX_FAILURES = 5;

// How many readings in a row may say "GitHub is still working out whether the PR can merge" before watch
// takes that as the PR's state.
const MAX_TRANSIENT = 5;

const MIN_EVERY_SECONDS = 15;

// A gh call that hangs would hang the watcher with it. A reply gets longer: one cut off after GitHub took it
// would look like a failure and be posted twice.
const GH_TIMEOUT_MS = 30_000;
const GH_WRITE_TIMEOUT_MS = 120_000;

// gh's colour variables would put colour codes into the JSON this script parses.
const GH_COLOUR = new Set(['CLICOLOR_FORCE', 'GH_FORCE_TTY']);

export class PrFeedbackError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'PrFeedbackError';
  }
}

const isBot = (comment) => comment.author?.__typename === 'Bot';

// CodeRabbit's walkthrough summarises the PR and asks for nothing.
const isSummary = (comment) => comment.body.includes('summarize by coderabbit.ai');

// CodeRabbit hides state in HTML comments and decorates with icon pictures; both only cost context.
const visibleBody = (body) =>
  body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<picture>[\s\S]*?<\/picture>/g, '')
    .trim();

const latest = (times) => times.reduce((max, at) => (at > max ? at : max), '');

function brief(comment) {
  return { author: comment.author?.login ?? 'ghost', bot: isBot(comment), body: visibleBody(comment.body), url: comment.url };
}

const allNodes = ({ comments, reviews, reviewThreads }) => [
  ...comments.nodes,
  ...reviews.nodes,
  ...reviewThreads.nodes.flatMap((thread) => thread.comments.nodes),
];

// A round's mark is the newest time it saw plus the ids it saw at that time, joined by "+". GitHub
// times have whole seconds, so a comment can land in the same second after the round read the PR.
export function watermark(pullRequest) {
  const nodes = allNodes(pullRequest);
  const time = latest(nodes.map((node) => node.createdAt));

  return [time, ...nodes.filter((node) => node.createdAt === time).map((node) => node.id)].join('+');
}

function after(mark) {
  const [time = '', ...ids] = mark.split('+');
  const seen = new Set(ids);

  return (node) => node.createdAt > time || (node.createdAt === time && !seen.has(node.id));
}

// Feedback counts as handled up to `since` (the previous round's mark). Without it, top-level items
// count as handled up to our last top-level reply. Our replies are the viewer's comments that open
// with the leaving-pr-comments note; another engineer's agent writes the same note.
export function pendingFeedback(pullRequest, viewer, since = '') {
  const { comments, reviews, reviewThreads } = pullRequest;
  const isOurs = (comment) => comment.author?.login === viewer && comment.body.startsWith('> [!NOTE]');
  const isNew = after(since || latest(comments.nodes.filter(isOurs).map((comment) => comment.createdAt)));
  const isNewInThread = after(since);

  // A thread needs us while it's open, or when an engineer wrote after our last reply in a resolved
  // one, even if a bot answered them after that.
  const needsUs = (thread) => {
    if (!thread.isResolved) return true;
    const nodes = thread.comments.nodes;
    const ourLast = nodes.findLastIndex(isOurs);

    return ourLast >= 0 && nodes.slice(ourLast + 1).some((comment) => !isBot(comment) && isNewInThread(comment));
  };

  const unhandled = (nodes) =>
    nodes.filter((node) => isNew(node) && !isOurs(node) && !isSummary(node) && visibleBody(node.body) !== '').map(brief);

  return {
    comments: unhandled(comments.nodes),
    reviews: unhandled(reviews.nodes),
    threads: reviewThreads.nodes.filter(needsUs).map((thread) => {
      // A thread can come back with no comments, when its only one was deleted.
      const last = thread.comments.nodes.at(-1);
      const resolveOnly = Boolean(last) && isOurs(last);

      return {
        id: thread.id,
        path: thread.path,
        line: thread.line,
        resolveOnly,
        comments: resolveOnly ? [] : thread.comments.nodes.map(brief),
      };
    }),
  };
}

// The questions this run asked that nobody has answered. `asked` holds the url of each question comment,
// and a question is open while it is still the last thing a person wrote in its thread. Babysit resolves a
// thread after asking in it, so GitHub alone can't tell a waiting question from a finished thread. Once an
// engineer answers, the question is no longer last, and pendingFeedback brings the thread back.
export function openQuestions(pullRequest, asked = []) {
  const urls = new Set(asked);

  return pullRequest.reviewThreads.nodes
    .map((thread) => thread.comments.nodes.filter((comment) => !isBot(comment)).at(-1)?.url)
    .filter((url) => urls.has(url));
}

// Who approved the PR, and whether they approved the head commit. main's ruleset wants the newest push
// approved, so an approval of an older commit no longer counts. Reviews with no author are left out.
export function approvalsOf(pullRequest) {
  return (pullRequest.latestOpinionatedReviews?.nodes ?? [])
    .filter((review) => review?.state === 'APPROVED' && review.author?.login)
    .map((review) => ({ login: review.author.login, onHead: Boolean(review.commit?.oid) && review.commit.oid === pullRequest.headRefOid }));
}

const fingerprintOf = (parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 12);

// What the PR needs next:
//
//   work     todo lists what this run can do now
//   pending  GitHub is still busy: checks running, or the merge verdict not worked out yet
//   waiting  this run has done what it can; reason names who or what it waits on
//   ready    GitHub lets the PR merge
//   blocked  GitHub blocks the merge for a reason this run can't fix
//   merged, closed
//
// The fingerprint changes when the state, the todo list, the head commit, the review decision, the approvals
// or the waiting feedback change, and when the reason does, except while the PR is pending. So watch wakes a
// round when something needs it, not each time one check finishes or GitHub moves from one kind of busy to
// another. `transient` marks a reading of an open PR taken before GitHub knew whether it can merge: GitHub
// forgets that each time the base or the head moves and works it out again on the next request. Such a
// reading can miss a conflict, so collect and watch read again before they trust it.
export function verdict(pullRequest, pending, { ruledOut = [], questions = [] } = {}) {
  const live = readPr(pullRequest, null, redCheckIds(pullRequest.baseRef?.target?.statusCheckRollup));
  const head = pullRequest.headRefOid ?? '';
  const ruled = new Set(ruledOut);

  // A check that is red on the base's head too, or that this run ruled out, isn't this PR's to fix. Checks
  // go by their id, "<workflow> / <job>", because two workflows can name a job alike: ruling out one of
  // them by its bare name would hide the other.
  const isOurs = (check) => !check.onMain && !ruled.has(check.id);
  const ours = live.checks.red.filter(isOurs).map((check) => check.id);
  const notOurs = live.checks.red.filter((check) => !isOurs(check)).map((check) => check.id);

  const reviews = (pullRequest.latestOpinionatedReviews?.nodes ?? []).filter((review) => review?.author?.login);
  const requested = new Set((pullRequest.reviewRequests?.nodes ?? []).map((node) => node?.requestedReviewer?.login));
  const notAsked = (logins) => logins.filter((login) => !requested.has(login));
  const changes = reviews.filter((review) => review.state === 'CHANGES_REQUESTED').map((review) => review.author.login);
  const approvals = approvalsOf(pullRequest);

  // Under main's ruleset GitHub often gives no review decision at all (null) for an approved PR it still
  // blocks, so with no decision the approvals say whether anyone has reviewed.
  const unreviewed = live.review === 'REVIEW_REQUIRED' || (!live.review && live.approvals === 0 && live.mergeState === 'BLOCKED');

  const feedback = [
    pending.threads.length > 0 && plural(pending.threads.length, 'thread'),
    pending.comments.length > 0 && plural(pending.comments.length, 'comment'),
    pending.reviews.length > 0 && plural(pending.reviews.length, 'review'),
  ].filter(Boolean);

  const isOpen = live.state !== 'MERGED' && live.state !== 'CLOSED';
  const unsure = pullRequest.mergeable === 'UNKNOWN' || !live.mergeState || live.mergeState === 'UNKNOWN';

  const finish = (state, reason, todo = []) => ({
    state,
    reason,
    todo,
    ...(isOpen && unsure && { transient: true }),
    fingerprint: fingerprintOf([
      state,
      state === 'pending' ? '' : reason,
      todo,
      head,
      live.review,
      live.approvals,
      pending.threads.map((thread) => [thread.id, thread.comments.at(-1)?.url ?? '']),
      [...pending.comments, ...pending.reviews].map((item) => item.url),
      questions,
    ]),
  });

  const work = (todo) => finish('work', 'this run has work to do', todo);

  if (live.state === 'MERGED') return finish('merged', 'the PR has merged');
  if (live.state === 'CLOSED') return finish('closed', 'the PR was closed without merging');

  // A reviewer who asked for changes is asked again once the fixes are in: nothing red, nothing unanswered.
  const fixesIn = ours.length === 0 && feedback.length === 0;
  const askAgain = fixesIn ? notAsked(changes) : [];

  const todo = [
    (pullRequest.mergeable === 'CONFLICTING' || live.mergeState === 'DIRTY') && 'resolve the merge conflicts with the base',
    ours.length > 0 && `fix ${plural(ours.length, 'red check')}: ${ours.join(', ')}`,
    feedback.length > 0 && `answer ${feedback.join(', ')}`,
    askAgain.length > 0 && `re-request review from ${askAgain.join(', ')}: the changes they asked for are in`,
  ].filter(Boolean);

  if (todo.length > 0) return work(todo);

  if (live.checks.running > 0) return finish('pending', 'checks are still running');

  if (unsure) return finish('pending', 'GitHub is still working out whether the PR can merge');

  // Right after a push GitHub blocks the merge until the required checks report. This comes before the wait
  // for a review on purpose: a fresh push is both, and saying "pending" keeps one fingerprint until the
  // checks finish, when the next reading reports the review wait. If no workflow ever starts, the short CI
  // watch ends the run with that fact, which matters more than the review.
  if (live.mergeState === 'BLOCKED' && live.checks.fromWorkflows === 0) return finish('pending', 'CI has not started yet');

  if (live.draft) return finish('waiting', 'the PR is a draft: mark it ready for review');

  if (!live.checks.complete && live.ci !== 'SUCCESS') {
    return finish('blocked', 'the PR has more checks than this script reads: check it on GitHub');
  }

  if (questions.length > 0) return finish('waiting', `an answer to ${plural(questions.length, 'question')} this run asked`);

  if (changes.length > 0) return finish('waiting', `${changes.join(', ')} to review the fixes (changes requested)`);
  if (unreviewed) return finish('waiting', 'an approving review');

  if (MERGE_READY.has(live.mergeState)) {
    const note = notOurs.length > 0 ? `; red but not this PR's to fix: ${notOurs.join(', ')}` : '';

    return finish('ready', `GitHub lets the PR merge${note}`);
  }

  if (live.mergeState === 'BEHIND') return work(['update the branch with its base']);

  if (notOurs.length > 0) {
    return finish('blocked', `GitHub blocks the merge and a red check isn't this PR's to fix: ${notOurs.join(', ')}`);
  }

  // Checks done, nothing open, and GitHub still blocks the merge. main's ruleset wants the newest push
  // approved by someone other than its pusher, so an approval made on an older commit no longer counts.
  const approvers = approvals.map((approval) => approval.login);

  if (approvers.length === 0) {
    return finish('blocked', 'GitHub blocks the merge for a reason this script cannot read: open the PR on GitHub');
  }

  if (approvals.some((approval) => approval.onHead)) {
    return finish('waiting', 'GitHub to allow the merge: the newest commit is approved and a required check may not have reported yet');
  }

  const again = notAsked(approvers);

  if (again.length > 0) {
    return work([`re-request review from ${again.join(', ')}: they approved an older commit and main wants the newest push approved`]);
  }

  return finish('waiting', `${approvers.join(', ')} to approve the newest push: main doesn't count an approval of an older commit`);
}

function graphql(query, fields, timeout = GH_TIMEOUT_MS) {
  const args = ['api', 'graphql', '-f', `query=${query}`, ...Object.entries(fields).flatMap(([key, value]) => ['-F', `${key}=${value}`])];
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !GH_COLOUR.has(name))), NO_COLOR: '1' };

  try {
    return JSON.parse(
      execFileSync('gh', args, { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], timeout }),
    );
  } catch (error) {
    throw new PrFeedbackError(`gh api graphql failed: ${error.stderr?.trim() || error.message}`, { cause: error });
  }
}

// The PR with every review thread, fetching further pages of threads while GitHub reports more.
// seenUpTo comes from the first request alone: a comment posted while later pages load isn't in it,
// so a later page mustn't move the mark past it.
export function fetchPullRequest(number, run = graphql) {
  const fields = { owner: '{owner}', repo: '{repo}', n: number };
  const { data } = run(COLLECT_QUERY, fields);
  const pullRequest = data?.repository?.pullRequest;
  if (!pullRequest) throw new PrFeedbackError(`GitHub returned no PR #${number} for this repository`);

  const seenUpTo = watermark(pullRequest);
  let page = pullRequest.reviewThreads;

  while (page.pageInfo.hasNextPage) {
    const after = page.pageInfo.endCursor;

    page = run(MORE_THREADS_QUERY, { ...fields, after }).data.repository.pullRequest.reviewThreads;

    if (page.pageInfo.hasNextPage && (!page.pageInfo.endCursor || page.pageInfo.endCursor === after)) {
      throw new PrFeedbackError(`GitHub returned review threads after ${after} without moving the cursor`);
    }

    pullRequest.reviewThreads.nodes.push(...page.nodes);
  }

  return { pullRequest, viewer: data.viewer.login, seenUpTo };
}

// One reading of the PR: the feedback that still needs an answer and the verdict.
export function collect(number, { since = '', ruledOut = [], asked = [] } = {}, fetch = fetchPullRequest) {
  const { pullRequest, viewer, seenUpTo } = fetch(number);
  const pending = pendingFeedback(pullRequest, viewer, since);
  const questions = openQuestions(pullRequest, asked);

  return { seenUpTo, verdict: verdict(pullRequest, pending, { ruledOut, questions }), approvals: approvalsOf(pullRequest), questions, ...pending };
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// Reads the PR every `every` seconds until its fingerprint differs from `from`, then returns that reading.
// It has no time limit of its own: babysit starts it through time-limit.mjs. A GitHub call that fails is
// tried again at the next reading, MAX_FAILURES times in a row at most. A transient reading is read again
// too, and stands only after MAX_TRANSIENT of them in a row.
export async function watch(number, options, { read = collect, sleep = pause } = {}) {
  let { from } = options;
  let failures = 0;
  let transient = 0;

  for (;;) {
    try {
      const report = read(number, options);

      failures = 0;
      transient = report.verdict.transient ? transient + 1 : 0;

      if (transient === 0 || transient >= MAX_TRANSIENT) {
        from ??= report.verdict.fingerprint;
        if (report.verdict.fingerprint !== from) return report;
      }
    } catch (error) {
      failures += 1;
      if (!(error instanceof PrFeedbackError) || failures >= MAX_FAILURES) throw error;
    }

    await sleep(options.every * 1000);
  }
}

// The options after `collect <pr>` or `watch <pr>`, or null when one is unknown, has no value, or
// --every is under the minimum.
export function parseOptions(args) {
  let values;

  try {
    ({ values } = parseArgs({
      args,
      options: {
        since: { type: 'string' },
        from: { type: 'string' },
        every: { type: 'string', default: '60' },
        'ruled-out': { type: 'string', multiple: true, default: [] },
        asked: { type: 'string', multiple: true, default: [] },
      },
    }));
  } catch {
    return null;
  }

  const every = Number(values.every);
  if (!Number.isFinite(every) || every < MIN_EVERY_SECONDS) return null;

  return {
    ...(values.since !== undefined && { since: values.since }),
    ...(values.from !== undefined && { from: values.from }),
    ruledOut: values['ruled-out'],
    asked: values.asked,
    every,
  };
}

// collect's own answer to a transient reading: read again a few times, two seconds apart, so a round
// doesn't start from a todo list that may miss a conflict when the real state is one request away.
export async function settled(number, options, { read = collect, sleep = pause } = {}) {
  let report = read(number, options);

  for (let tries = 1; report.verdict.transient && tries < 3; tries += 1) {
    await sleep(2000);
    report = read(number, options);
  }

  return report;
}

async function main([command, first, ...rest]) {
  const out = (value) => process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  const options = (command === 'collect' || command === 'watch') && /^\d+$/.test(first ?? '') ? parseOptions(rest) : null;

  if (options) {
    out(command === 'watch' ? await watch(first, options) : await settled(first, options));

    return 0;
  }

  if (command === 'reply' && first && rest.length === 1) {
    const response = graphql(REPLY_MUTATION, { t: first, b: `@${rest[0]}` }, GH_WRITE_TIMEOUT_MS);

    out({
      url: response.data.addPullRequestReviewThreadReply.comment.url,
      resolved: response.data.resolveReviewThread.thread.isResolved,
    });

    return 0;
  }

  if (command === 'resolve' && first && rest.length === 0) {
    const response = graphql(RESOLVE_MUTATION, { t: first }, GH_WRITE_TIMEOUT_MS);

    out({ resolved: response.data.resolveReviewThread.thread.isResolved });

    return 0;
  }

  process.stdout.write(
    'usage: pr-feedback.mjs collect <pr> [--since <mark>] [--ruled-out <check>]… [--asked <comment-url>]…\n' +
      '       pr-feedback.mjs watch <pr> [--from <fingerprint>] [--every <seconds>] [collect options]\n' +
      '       pr-feedback.mjs reply <thread-id> <body-file> | resolve <thread-id>\n',
  );

  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof PrFeedbackError)) throw error;
    process.stderr.write(`pr-feedback: ${error.message}\n`);
    process.exitCode = 2;
  }
}

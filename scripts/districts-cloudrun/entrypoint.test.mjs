import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildPlan, runJob } from './entrypoint.mjs';

const dir = '/tmp/lq-districts';
const owner = 'test-owner';
const state = (name, ...args) => ['state-sync', name, dir, ...args];
const work = (name, ...args) => ['daily', name, dir, ...args];
const lock = state('lock', '--owner', owner);
const unlock = state('unlock', '--owner', owner);
const pull = state('pull');
const pullFeeds = state('pull-feeds');
const commit = state('commit');
const pushFeeds = state('push-feeds');
const collect = work('collect');
const publish = work('publish', '--most', '200');
const alert = ['alert', 'LocationQuest 자치구 소식 일일 작업 실패', 'Cloud Run 실행 test-execution', 'error', 'cloudrun-daily-test-execution'];
const daily = [lock, pull, pullFeeds, collect, commit, pushFeeds, publish, commit, unlock];

function record(onCommand = () => {}) {
  const calls = [];
  return {
    calls,
    async execute({ module, args }, options) {
      const command = [module, ...args];
      calls.push(command);
      await onCommand(command, calls.length - 1, options);
    },
  };
}

function plan(env = {}) {
  return buildPlan({ CLOUD_RUN_EXECUTION: 'test-execution', ...env }, owner);
}

test('daily follows the workflow and uses the same owner to lock and unlock', async () => {
  const { calls, execute } = record();
  await runJob(plan({ LQ_JOB: 'daily', LQ_DRY_RUN: 'false' }), execute);
  assert.deepEqual(calls, daily);
});

test('daily dry run pulls state and feeds, scopes collect, and passes the publish limit', async () => {
  const { calls, execute } = record();
  await runJob(plan({ LQ_DRY_RUN: 'true', LQ_ONLY: 'gangdong,seongdong', LQ_MOST: '0' }), execute);
  assert.deepEqual(calls, [
    pull, pullFeeds,
    work('collect', '--manual', '--only', 'gangdong,seongdong', '--no-upload'),
    work('publish', '--most', '0', '--no-upload'),
  ]);
});

test('daily manual collection leaves the normal persistence and publish steps in place', async () => {
  const { calls, execute } = record();
  await runJob(plan({ LQ_ONLY: ' gangdong ', LQ_MOST: '35' }), execute);
  assert.deepEqual(calls, [
    lock, pull, pullFeeds, work('collect', '--manual', '--only', 'gangdong'),
    commit, pushFeeds, work('publish', '--most', '35'), commit, unlock,
  ]);
});

test('partial collection is reported after both commits and publication', async () => {
  const partial = new Error('partial collect');
  const { calls, execute } = record(([, name]) => {
    if (name === 'collect') throw partial;
  });
  await assert.rejects(runJob(plan(), execute), { message: 'daily collect 실패', cause: partial });
  assert.deepEqual(calls, [...daily.slice(0, -1), alert, unlock]);
});

for (const index of [1, 2, 4, 5, 6, 7]) {
  const [module, name] = daily[index];
  test(`daily stops at failed step ${index} (${name}), alerts, and unlocks`, async () => {
    const failure = new Error('command failed');
    const { calls, execute } = record((command, at) => {
      if (at === index) throw failure;
    });
    await assert.rejects(runJob(plan(), execute), { message: `${module} ${name} 실패`, cause: failure });
    assert.deepEqual(calls, [...daily.slice(0, index + 1), alert, unlock]);
  });
}

test('failed lock acquisition alerts without trying to release another owner’s lock', async () => {
  const { calls, execute } = record(([, name]) => {
    if (name === 'lock') throw new Error('already held');
  });
  await assert.rejects(runJob(plan(), execute), /state-sync lock 실패/u);
  assert.deepEqual(calls, [lock, alert]);
});

test('failed alert does not stop unlock or hide the job failure', async () => {
  const { calls, execute } = record(([module, name]) => {
    if (name === 'publish' || module === 'alert') throw new Error('command failed');
  });
  await assert.rejects(runJob(plan(), execute), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors.map(({ message }) => message), ['daily publish 실패', 'alert 실패']);
    return true;
  });
  assert.deepEqual(calls, [...daily.slice(0, 7), alert, unlock]);
});

test('unlock failure on its own fails the job and triggers an alert', async () => {
  const { calls, execute } = record(([, name]) => {
    if (name === 'unlock') throw new Error('release failed');
  });
  await assert.rejects(runJob(plan(), execute), /state-sync unlock 실패/u);
  assert.deepEqual(calls, [...daily, alert]);
});

test('cancellation during lock waits for the result and attempts unlock before alerting', async () => {
  const controller = new AbortController();
  const cancelled = new Error('SIGTERM');
  const { calls, execute } = record(([, name], _index, { signal }) => {
    assert.equal(signal, undefined);
    if (name === 'lock') controller.abort(cancelled);
  });
  await assert.rejects(runJob(plan(), execute, { signal: controller.signal }), cancelled);
  assert.deepEqual(calls, [lock, unlock, alert]);
});

test('daily dry run still publishes and reports a failed collect without remote writes', async () => {
  const { calls, execute } = record(([, name]) => {
    if (name === 'collect') throw new Error('partial');
  });
  await assert.rejects(runJob(plan({ LQ_DRY_RUN: 'true' }), execute), /daily collect 실패/u);
  assert.deepEqual(calls, [pull, pullFeeds, work('collect', '--no-upload'), work('publish', '--most', '200', '--no-upload'), alert]);
});

const pullWithoutBook = state('pull', '--no-address-book');
for (const [job, expected] of [
  ['recover', [pull, pullFeeds, work('recover'), commit, pushFeeds]],
  ['search', [pullWithoutBook, pullFeeds, work('search'), commit]],
  ['backup', [pullWithoutBook, work('backup'), state('backup'), commit]],
]) {
  test(`${job} follows its workflow`, async () => {
    const { calls, execute } = record();
    await runJob(plan({ LQ_JOB: job }), execute);
    assert.deepEqual(calls, [lock, ...expected, unlock]);
  });
}

for (const [job, expected] of [
  ['recover', [pull, pullFeeds, work('recover', '--most', '25', '--no-upload')]],
  ['search', [pullWithoutBook, pullFeeds, work('search', '--no-upload')]],
  ['backup', [pullWithoutBook, work('backup', '--no-upload')]],
]) {
  test(`${job} dry run skips lock, sync writes, and uploads`, async () => {
    const { calls, execute } = record();
    await runJob(plan({ LQ_JOB: job, LQ_DRY_RUN: 'true', LQ_MOST: '25' }), execute);
    assert.deepEqual(calls, expected);
  });
}

test('maintenance failure uses the correct alert and unlocks', async () => {
  const { calls, execute } = record(([module, name]) => {
    if (module === 'state-sync' && name === 'backup') throw new Error('backup upload failed');
  });
  await assert.rejects(runJob(plan({ LQ_JOB: 'backup' }), execute), /state-sync backup 실패/u);
  assert.deepEqual(calls, [
    lock, pullWithoutBook, work('backup'), state('backup'),
    ['alert', 'LocationQuest 자치구 소식 주간 작업(backup) 실패', 'Cloud Run 실행 test-execution', 'error', 'cloudrun-backup-test-execution'],
    unlock,
  ]);
});

test('invalid job, dry-run value, and translation limits are rejected while building the plan', () => {
  for (const job of ['collect', 'constructor', '']) assert.throws(() => plan({ LQ_JOB: job }), /LQ_JOB/u);
  assert.throws(() => plan({ LQ_DRY_RUN: 'yes' }), /LQ_DRY_RUN/u);
  for (const most of ['-1', '3.5', 'NaN', '9007199254740992']) assert.throws(() => plan({ LQ_MOST: most }), /LQ_MOST/u);
});

test('a CLI invocation with an invalid LQ_JOB exits non-zero', () => {
  const entrypoint = fileURLToPath(new URL('./entrypoint.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [entrypoint], { env: { ...process.env, LQ_JOB: 'invalid' }, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /LQ_JOB/u);
});

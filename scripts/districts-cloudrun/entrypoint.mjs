import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const districts = new URL('../../src/features/manage-sources/districts/', import.meta.url);
const taskTitles = {
  daily: '일일 작업',
  recover: '되살리기',
  search: '주간 작업(search)',
  backup: '주간 작업(backup)',
};

export function buildPlan(env, owner) {
  const job = env.LQ_JOB ?? 'daily';
  if (!Object.hasOwn(taskTitles, job)) throw new Error('LQ_JOB은 daily, recover, search, backup 중 하나여야 합니다.');

  const dry = env.LQ_DRY_RUN ?? 'false';
  if (dry !== 'true' && dry !== 'false') throw new Error('LQ_DRY_RUN은 true 또는 false여야 합니다.');
  const dryRun = dry === 'true';
  if (!dryRun && !owner) throw new Error('잠금 소유자가 필요합니다.');

  const most = env.LQ_MOST ?? '200';
  if (!/^\d+$/u.test(most) || !Number.isSafeInteger(Number(most))) {
    throw new Error('LQ_MOST는 0 이상의 안전한 정수여야 합니다.');
  }

  const dataDir = env.LQ_DATA_DIR || '/tmp/lq-districts';
  const state = (name, ...flags) => ({ module: 'state-sync', args: [name, dataDir, ...flags] });
  const work = (name, ...flags) => ({ module: 'daily', args: [name, dataDir, ...flags, ...(dryRun ? ['--no-upload'] : [])] });
  const maintenance = job === 'search' || job === 'backup';
  const steps = [state('pull', ...(maintenance ? ['--no-address-book'] : []))];
  if (job !== 'backup') steps.push(state('pull-feeds'));

  if (job === 'daily') {
    const only = env.LQ_ONLY?.trim();
    const scope = only ? ['--manual', '--only', only] : [];
    steps.push({ ...work('collect', ...scope), continueOnError: true });
    if (!dryRun) steps.push(state('commit'), state('push-feeds'));
    steps.push(work('publish', '--most', most));
    if (!dryRun) steps.push(state('commit'));
  } else {
    const recoverLimit = job === 'recover' && env.LQ_MOST !== undefined ? ['--most', most] : [];
    steps.push(work(job, ...recoverLimit));
    if (!dryRun) {
      if (job === 'backup') steps.push(state('backup'));
      steps.push(state('commit'));
      if (job === 'recover') steps.push(state('push-feeds'));
    }
  }

  const execution = env.CLOUD_RUN_EXECUTION || owner || 'local';
  return {
    lock: dryRun ? null : state('lock', '--owner', owner),
    steps,
    alert: {
      module: 'alert',
      args: [`LocationQuest 자치구 소식 ${taskTitles[job]} 실패`, `Cloud Run 실행 ${execution}`, 'error', `cloudrun-${job}-${execution}`],
    },
    unlock: dryRun ? null : state('unlock', '--owner', owner),
  };
}

// execute resolves after a successful command and rejects after a failed command.
export async function runJob(plan, execute, { signal } = {}) {
  const failures = [];
  let locked = false;
  let alerted = false;

  async function run(command, commandSignal) {
    commandSignal?.throwIfAborted();
    try {
      await execute(command, { signal: commandSignal });
    } catch (cause) {
      const step = command.module === 'alert' ? 'alert' : `${command.module} ${command.args[0]}`;
      throw new Error(`${step} 실패`, { cause });
    }
  }

  async function finish(command, commandSignal) {
    try {
      await run(command, commandSignal);
    } catch (error) {
      failures.push(error);
    }
  }

  try {
    signal?.throwIfAborted();
    if (plan.lock) {
      // Let an in-flight lock report its result so cleanup knows whether it owns the lock.
      await run(plan.lock);
      locked = true;
    }
    for (const step of plan.steps) {
      try {
        await run(step, signal);
      } catch (error) {
        if (!step.continueOnError || signal?.aborted) throw error;
        failures.push(error);
      }
    }
    signal?.throwIfAborted();
  } catch (error) {
    failures.push(error);
  } finally {
    if (failures.length && !signal?.aborted) {
      alerted = true;
      await finish(plan.alert, signal);
    }
    if (locked) await finish(plan.unlock);
    if (failures.length && !alerted) await finish(plan.alert);
  }

  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, '자치구 작업의 여러 단계가 실패했습니다.');
  signal?.throwIfAborted();
}

function executeNode({ module, args }, { signal }) {
  const file = fileURLToPath(new URL(`${module}.mjs`, districts));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--no-warnings', file, ...args], {
      env: { ...process.env, LQ_SERVER_MODE: '1' },
      stdio: 'inherit',
      signal,
    });
    let spawnError;
    child.once('error', error => { spawnError = error; });
    child.once('close', (code, killedBy) => {
      if (spawnError) reject(spawnError);
      else if (code === 0) resolve();
      else reject(new Error(killedBy ? `종료 신호 ${killedBy}` : `종료 코드 ${code}`));
    });
  });
}

if (import.meta.main ?? (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)) {
  const controller = new AbortController();
  for (const name of ['SIGTERM', 'SIGINT']) {
    process.on(name, () => controller.abort(new Error(`종료 신호 ${name}`)));
  }
  try {
    const owner = `cloudrun-${process.env.CLOUD_RUN_EXECUTION || 'local'}-${randomUUID()}`;
    await runJob(buildPlan(process.env, owner), executeNode, { signal: controller.signal });
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}

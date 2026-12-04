// Intercepts the completion call only in a disposable test worker process.
const { access, writeFile } = require('node:fs/promises');
const { setTimeout: delay } = require('node:timers/promises');
const pg = require('pg');

const original = pg.Pool.prototype.query;
const signal = process.env.LQ_TEST_EVIDENCE_FINISH_SIGNAL;
const mode = process.env.LQ_TEST_EVIDENCE_FINISH_MODE;
if (!signal || !['disconnect', 'pause'].includes(mode)) throw new Error('Missing inspection test fixture configuration');

pg.Pool.prototype.query = async function (statement, ...parameters) {
  if (statement.startsWith('SELECT finish_evidence_job(')) {
    await writeFile(signal, 'pending', { flag: 'wx', mode: 0o600 });
    if (mode === 'disconnect') throw new Error('Synthetic connection failure before inspection commit');
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      try {
        await access(signal + '.resume');
        return original.call(this, statement, ...parameters);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        await delay(10);
      }
    }
    throw new Error('Inspection test synchronization timed out');
  }
  return original.call(this, statement, ...parameters);
};

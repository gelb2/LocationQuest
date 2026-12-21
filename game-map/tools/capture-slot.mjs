// At most ~/.lq-capture.slots (2 when missing) LocationQuest Chrome captures run at once on this machine, in the order they began to wait, and none while DuskSortie
// measures frames. Same line and slots as capslot.sh: a ticket /Users/sokol/.lq-capture.queue/<start ns>-<pid>, and the slots
// /Users/sokol/.lq-capture.slot1, slot2, …, each a folder holding its owner's pid. Only the first ticket in the line may take a slot.
// A run started inside capslot.sh already holds a slot and does not line up again. No capture starts while shiplock.sh holds ~/.lq-ship.lock.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const queue = join(homedir(), '.lq-capture.queue');
// How many captures may run at once: ~/.lq-capture.slots (the same file capslot.sh reads), 2 when it is missing.
const slotCount = () => Math.max(1, Number(read(join(homedir(), '.lq-capture.slots'))) || 2);
const slotsNow = () => Array.from({ length: slotCount() }, (_, i) => join(homedir(), `.lq-capture.slot${i + 1}`));
const dusk = join(homedir(), '.gpu-measure.lock', 'project');
const read = path => { try { return readFileSync(path, 'utf8').trim(); } catch { return ''; } };
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Waits in line for a free slot and holds it until the process ends. */
export async function takeSlot(say = console.log, { handleSignals = true } = {}) {
  // capslot.sh (a numbered slot, or the quick slot ~/.lq-capture.slotq with CAPSLOT_QUICK=1) already holds one for this run.
  // The quick slot is never taken here.
  const parents = readdirSync(homedir()).filter(name => name.startsWith('.lq-capture.slot') && name !== '.lq-capture.slots').map(name => join(homedir(), name));
  if (parents.some(slot => Number(read(join(slot, 'pid'))) === process.ppid)) return;
  mkdirSync(queue, { recursive: true });
  const ticket = join(queue, `${BigInt(Date.now()) * 1000000n + process.hrtime.bigint() % 1000000n}-${process.pid}`);
  writeFileSync(ticket, '');
  let held;
  const free = () => { rmSync(ticket, { force: true }); if (held) rmSync(held, { recursive: true, force: true }); };
  process.on('exit', free);
  // A browser owner with its own signal handlers closes Chrome first. The exit handler releases its slot.
  if (handleSignals) for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { free(); process.exit(130); });
  let told = false;
  for (;;) {
    for (const name of readdirSync(queue)) if (!alive(Number(name.split('-').pop()))) rmSync(join(queue, name), { force: true });
    const first = readdirSync(queue).sort()[0];
    // While a commit or ship holds the ship lock (shiplock.sh), no new capture starts.
    const shipping = Number(read(join(homedir(), '.lq-ship.lock', 'pid')));
    // The first in line may take any slot; the rest only slot 3 and up (as capslot.sh), so no slot stands idle behind the line.
    const all = slotsNow(), open = first === ticket.split('/').pop() ? all : all.slice(2);
    if (read(dusk) !== 'DuskSortie' && !(shipping && alive(shipping))) for (const slot of open) {
      const owner = Number(read(join(slot, 'pid')));
      if (owner && !alive(owner)) rmSync(slot, { recursive: true, force: true });
      try {
        mkdirSync(slot);
        writeFileSync(join(slot, 'pid'), String(process.pid));
        held = slot;
        rmSync(ticket, { force: true });
        return;
      } catch { /* taken */ }
    }
    if (!told) { say('캡처 줄에서 차례를 기다립니다.'); told = true; }
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
}

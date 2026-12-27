// 앱이나 브라우저 하나의 프로세스를 골라 메모리, CPU, 그래픽 시간을 잰다.
// 맥의 WebKit 도우미는 launchd 아래에서 뜬다. 어느 앱의 일을 하는지는 운영체제에 묻는다(responsible pid).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { gpuTimes, sampleFootprints } from '../../../verification/web-instruments/system.mjs';

const run = promisify(execFile), owner = fileURLToPath(new URL('../../../tauri/scripts/owner.py', import.meta.url));
const command = async (file, args) => (await run(file, args, { timeout: 6000, maxBuffer: 16 << 20 })).stdout;
const seconds = time => time.split(/[-:]/).reverse().reduce((sum, part, i) => sum + Number(part) * [1, 60, 3600, 86400][i], 0);

/** `mine` 은 주인이 적히지 않는 도우미(창 없는 WebKit)를 가려낸다. */
export function rolesOf(text, root, owners, mine = () => false) {
  const rows = text.split('\n').flatMap(line => {
    const found = line.match(/^\s*(\d+)\s+(\d+)\s+([\d:.-]+)\s+(.+)$/);
    return found ? [{ pid: +found[1], parent: +found[2], cpuSeconds: seconds(found[3]), name: found[4] }] : [];
  });
  const own = new Set([root]);
  for (let n = 0; n !== own.size;) { n = own.size; for (const row of rows) if (own.has(row.parent) || own.has(owners[row.pid]) || mine(row)) own.add(row.pid); }
  return rows.filter(({ pid }) => own.has(pid)).map(row => ({ ...row, role: /GPU/i.test(row.name) ? 'gpu' : /WebContent|Renderer/.test(row.name) ? 'web' : /Networking/.test(row.name) ? 'network' : 'app' }));
}

/** 지금 이 앱이 쓰는 프로세스와 값. `full` 이면 그래픽 시간도 읽는다. */
export async function sample(root, { full = false, mine } = {}) {
  const text = await command('ps', ['-axww', '-o', 'pid=,ppid=,time=,comm=']);
  const helpers = text.split('\n').filter(line => /WebKit|Chrome|Chromium|Playwright/.test(line)).map(line => String(parseInt(line, 10)));
  const owners = JSON.parse(await command('python3', ['-I', owner, ...helpers]));
  let rows = await sampleFootprints(rolesOf(text, root, owners, mine));
  if (full) rows = gpuTimes(await command('ioreg', ['-c', 'AGXDeviceUserClient', '-r', '-d', '1']).catch(() => ''), rows);
  // Chrome 의 그래픽 프로세스는 이름이 다른 도우미와 같다. 그래픽 장치를 연 도우미가 그것이다.
  for (const row of rows) if (row.role === 'app' && row.pid !== root && /Helper/.test(row.name) && row.gpuSeconds != null) row.role = 'gpu';
  return { at: Date.now(), rows };
}

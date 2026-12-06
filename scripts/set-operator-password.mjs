// node scripts/set-operator-password.mjs <운영자 아이디> — sets or replaces an operator account's password over the database owner's connection.
// 정본: [최고관리자 계정](../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// The password is typed twice at a hidden prompt: never an argument, so it stays out of shell history, process lists and logs. Only the
// scrypt hash goes to the database, in the format the web compares (src/shared/server/password.ts). The account's operator sessions
// close and the change is recorded in operator_account_audit (actor: the database owner).
// Production, on the user's own Mac: vercel env run -e production -- node scripts/set-operator-password.mjs admin
// There only the Neon integration's owner address counts; the web role's DATABASE_URL is refused before anything is typed.
// A disposable database: DATABASE_URL=<owner's direct address> node scripts/set-operator-password.mjs admin
// Unattended checks give both lines on standard input with --stdin.
import { randomBytes, scrypt } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import tty from 'node:tty';
import pg from 'pg';
import { missingOwner, onVercel, ownerConnection, ownerSource } from './owner-connection.mjs';

const usage = `사용법: node scripts/set-operator-password.mjs <운영자 아이디>
  운영 DB: vercel env run -e production -- node scripts/set-operator-password.mjs admin
  비밀번호는 인수로 받지 않습니다. 숨김 입력으로 두 번 묻습니다. 시험만 --stdin으로 표준 입력의 두 줄을 읽습니다.`;
const args = process.argv.slice(2);
const fromStdin = args.includes('--stdin');
const names = args.filter(arg => arg !== '--stdin');
const username = (names[0] ?? '').normalize('NFKC').trim().toLowerCase();
if (names.length !== 1 || args.length > 2 || !/^[a-z][a-z0-9_.-]{2,31}$/u.test(username) || !ownerConnection() || onVercel) {
  console.error(missingOwner() ? `${missingOwner()} 바꾸지 않았습니다.` : usage);
  process.exit(2);
}

/** One line typed without echo. Backspace removes the last character; Ctrl-C stops. */
function hiddenLine(input, output, question) {
  output.write(question);
  input.setRawMode(true);
  input.setEncoding('utf8');
  input.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error) => {
      input.removeListener('data', typed);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      if (error) reject(error); else resolve(value);
    };
    function typed(chunk) {
      for (const letter of chunk) {
        if (letter === '\r' || letter === '\n' || letter === '\u0004') return finish();
        if (letter === '\u0003') return finish(new Error('취소했습니다. 비밀번호를 바꾸지 않았습니다.'));
        if (letter === '\u007f' || letter === '\b') value = [...value].slice(0, -1).join('');
        else if (letter >= ' ') value += letter;
      }
    }
    input.on('data', typed);
  });
}

async function readTwice() {
  if (fromStdin) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const lines = Buffer.concat(chunks).toString('utf8').split(/\r?\n/u);
    return [lines[0] ?? '', lines[1] ?? ''];
  }
  // `vercel env run` may hand the command a pipe; the terminal itself is still there.
  let fd;
  const input = process.stdin.isTTY ? process.stdin : new tty.ReadStream(fd = openSync('/dev/tty', 'r+'));
  const output = process.stdin.isTTY ? process.stdout : new tty.WriteStream(fd);
  try {
    return [await hiddenLine(input, output, `${username} 새 비밀번호(8~100자, 화면에 보이지 않음): `), await hiddenLine(input, output, '한 번 더: ')];
  } finally {
    if (fd !== undefined) { input.destroy(); output.destroy(); try { closeSync(fd); } catch { /* closed with the streams */ } }
  }
}

/** scrypt N=32768, r=8, p=2 over the NFKC form: `s1.<salt>.<key>` in base64url, as the web hashes. */
function hash(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => scrypt(password.normalize('NFKC'), salt, 32, { N: 32_768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 },
    (error, key) => error ? reject(error) : resolve(['s1', salt.toString('base64url'), key.toString('base64url')].join('.'))));
}

let first, second;
try {
  [first, second] = await readTwice();
} catch (error) {
  console.error(error instanceof Error && error.message.startsWith('취소') ? error.message : '터미널에서 실행하세요. 숨김 입력을 열지 못했습니다.');
  process.exit(1);
}
if (first.length < 8 || first.length > 100) {
  console.error('비밀번호는 8~100자로 정하세요. 바꾸지 않았습니다.');
  process.exit(1);
}
if (first !== second) {
  console.error('두 번 넣은 비밀번호가 다릅니다. 바꾸지 않았습니다.');
  process.exit(1);
}

const client = new pg.Client({ connectionString: ownerConnection() });
try {
  await client.connect();
} catch {
  console.error(`DB에 연결하지 못했습니다(${ownerSource()}). 바꾸지 않았습니다.`);
  process.exit(1);
}
try {
  const { rows: [row] } = await client.query('SELECT set_operator_password($1, $2, $3) AS closed', [username, await hash(first), 'DB 소유자의 비밀번호 명령']);
  console.log(`${username} 비밀번호를 저장했습니다. 열려 있던 운영 로그인 ${row.closed}개를 닫았습니다. 연결: ${ownerSource()}`);
  console.log(`다음: 게임 주소의 /admin/login을 열고 아이디 ${username}, 비밀번호는 방금 정한 것으로 로그인합니다. 인증 앱이 없으면 그 자리에서 등록합니다.`);
} catch (error) {
  // 42501: the web role reaches the database too, but may not run this function. 42883: the function is not there yet.
  const message = String(error?.message ?? '');
  console.error(message.includes('No operator account') ? `${username} 운영자 계정이 없습니다. 바꾸지 않았습니다.`
    : error?.code === '42501' ? `DB 소유자 연결이 아닙니다(연결: ${ownerSource()}). 바꾸지 않았습니다.`
    : error?.code === '42883' ? '이 DB에 비밀번호 명령 함수가 없습니다. 마이그레이션 055를 먼저 적용하세요. 바꾸지 않았습니다.'
    : `비밀번호를 저장하지 못했습니다(오류 코드 ${error?.code ?? '없음'}). 바꾸지 않았습니다.`);
  process.exitCode = 1;
} finally {
  await client.end();
}

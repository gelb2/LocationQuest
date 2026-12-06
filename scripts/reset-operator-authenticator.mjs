// node scripts/reset-operator-authenticator.mjs <운영자 아이디> — removes an operator's authenticator over the database owner's connection.
// 정본: [최고관리자 계정](../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// For the only super administrator who lost the authenticator: nobody else can remove it in the CMS. The account's operator sessions
// close, and operator_enrollment_audit keeps the removal with the database owner as the actor. At the next sign-in, after the password,
// the operator registers a new authenticator. Another operator's authenticator is removed in the CMS by a super administrator.
// Production, on the user's own Mac: vercel env run -e production -- node scripts/reset-operator-authenticator.mjs admin
// A disposable database: DATABASE_URL=<owner's direct address> node scripts/reset-operator-authenticator.mjs admin
import pg from 'pg';
import { onVercel, ownerConnection, ownerSource } from './owner-connection.mjs';

const usage = `사용법: node scripts/reset-operator-authenticator.mjs <운영자 아이디>
  운영 DB: vercel env run -e production -- node scripts/reset-operator-authenticator.mjs admin
  인증 앱 등록을 지우고 그 계정의 운영 로그인을 모두 닫습니다. 기록에는 DB 소유자가 해제한 것으로 남습니다.`;
const args = process.argv.slice(2);
const username = (args[0] ?? '').normalize('NFKC').trim().toLowerCase();
if (args.length !== 1 || !/^[a-z][a-z0-9_.-]{2,31}$/u.test(username) || !ownerConnection() || onVercel) {
  console.error(usage);
  process.exit(2);
}

const client = new pg.Client({ connectionString: ownerConnection() });
try {
  await client.connect();
} catch {
  console.error(`DB에 연결하지 못했습니다(${ownerSource()}). 바꾸지 않았습니다.`);
  process.exit(1);
}
try {
  const { rows: [row] } = await client.query('SELECT remove_operator_authenticator($1, $2) AS closed', [username, 'DB 소유자의 인증 앱 해제 명령']);
  console.log(`${username} 인증 앱 등록을 해제했습니다. 열려 있던 운영 로그인 ${row.closed}개를 닫았습니다. 연결: ${ownerSource()}`);
  console.log(`다음: 게임 주소의 /admin/login에서 ${username}와 비밀번호로 로그인하면 새 인증 앱을 등록하는 QR 코드가 나옵니다. 비밀번호를 잊었으면 먼저 scripts/set-operator-password.mjs로 정합니다.`);
} catch (error) {
  const message = String(error?.message ?? '');
  console.error(message.includes('No operator account') ? `${username} 운영자 계정이 없습니다. 바꾸지 않았습니다.`
    : message.includes('no authenticator') ? `${username} 계정은 인증 앱을 등록하지 않았습니다. 바꾸지 않았습니다. 첫 로그인에서 등록합니다.`
    : message.includes('remove_operator_authenticator') ? '이 DB에 인증 앱 해제 함수가 없습니다. 마이그레이션을 먼저 적용하세요.'
    : '인증 앱 등록을 해제하지 못했습니다. DB 소유자 연결인지 확인하세요.');
  process.exitCode = 1;
} finally {
  await client.end();
}

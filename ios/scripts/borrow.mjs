// 여러 저장소가 함께 쓰는 꾸러미 폴더(~/.cargo/registry/src)에 파일을 잠깐 놓았다가 원래대로 돌려놓는다.
// 놓기 전의 모습을 `note` 에 먼저 적는다. 강제로 꺼져 돌려놓지 못했으면 다음에 빌릴 때 그 글을 보고 돌려놓는다.
import { existsSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** 놓는 파일과, SwiftPM 이 꾸러미 폴더에 만들 수 있는 폴더. 이 이름만 만지고, 빌리기 전에 있던 폴더는 두고 본다. */
export const placed = 'Package.resolved', made = ['.build', '.swiftpm'];
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
/** 고친 시각까지 되돌린다. cargo 는 이 폴더의 시각이 새로우면 타우리를 처음부터 다시 굽는다. */
const stamp = (path, ms) => utimesSync(path, ms / 1000, ms / 1000);

/** 적어 둔 대로 돌려놓고 글을 지운다. 글이 없으면 할 일이 없다. */
export function giveBack(note) {
  if (!existsSync(note)) return;
  const { folder, text, time, folders, folderTime } = JSON.parse(readFileSync(note, 'utf8')), file = join(folder, placed);
  if (existsSync(folder)) {
    if (text === null) rmSync(file, { force: true });
    else { writeFileSync(file, text); stamp(file, time); }
    for (const name of made) if (!folders.includes(name)) rmSync(join(folder, name), { recursive: true, force: true });
    stamp(folder, folderTime);
  }
  rmSync(note);
}

/** `folder` 의 Package.resolved 를 `text` 로 바꾸고, 돌려놓는 함수를 준다. 살아 있는 다른 대본이 빌려 쓰는 동안에는 빌리지 않는다. */
export function borrow(folder, text, note) {
  if (existsSync(note)) {
    const { pid } = JSON.parse(readFileSync(note, 'utf8'));
    if (alive(pid)) throw new Error(`다른 작업 사본이 앱을 굽고 있습니다(프로세스 ${pid}). 끝난 뒤에 다시 하세요.`);
    giveBack(note);
  }
  const file = join(folder, placed), had = existsSync(file), folderTime = statSync(folder).mtimeMs, folders = made.filter(name => existsSync(join(folder, name)));
  const before = { pid: process.pid, folder, text: had ? readFileSync(file, 'utf8') : null, time: had ? statSync(file).mtimeMs : null, folders, folderTime };
  writeFileSync(note, JSON.stringify(before), { flag: 'wx' });
  writeFileSync(file, text);
  stamp(file, folderTime); stamp(folder, folderTime);
  return () => giveBack(note);
}

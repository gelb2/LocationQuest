// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 편집기가 건물 하나의 설정을 바꿔 그려 보는 일. 시험 설정과, 새 조각이 설 때까지 남기는 옛 벽을 혼자 갖는다.
import * as THREE from 'three';

const shell = ({ userData }) => ['facade', 'roof', 'tile', 'foundation'].includes(userData.part);

/** `held(key)` 는 그 건물이 든 열린 조각이고 `again(tile)` 은 조각을 닫고 다시 여는 일이다. */
export function tileDrafts({ renderer, world, held, again }) {
  // 조각마다 시험하는 설정. 편집기가 null 을 보낼 때까지 발행한 설정을 대신한다.
  const drafts = new Map(), redrawn = new Map(), ghosts = new Map();
  let listener;
  function dropGhost(id) {
    const ghost = ghosts.get(id);
    if (!ghost) return;
    ghosts.delete(id);
    ghost.removeFromParent();
    ghost.traverse(object => { if (object.geometry && !object.geometry.userData.pooled) object.geometry.dispose(); });
    renderer.shadowMap.needsUpdate = true;
  }
  return {
    /** 조각에서 시험하는 설정. */
    of: id => drafts.get(id),
    /** 건물 하나를 시험 설정으로 다시 그린다. null 이면 발행한 설정이다. */
    redraw(key, draft, seq) {
      const old = held(key);
      if (!old) return false;
      const { id } = old, entries = { ...drafts.get(id) };
      if (draft === null) delete entries[key]; else entries[key] = draft;
      if (Object.keys(entries).length) drafts.set(id, entries); else drafts.delete(id);
      redrawn.set(id, { key, seq });
      // The walls of the old tile stay on screen until the new tile has made its own (editor-bridge.js, 6.4).
      // 새 벽이 서기 전에 또 바꾸면 처음 남긴 벽을 그대로 둔다.
      if (!ghosts.has(id)) {
        const ghost = new THREE.Group();
        ghost.position.copy(old.group.position);
        // 옮기면 원래 묶음의 목록이 줄어든다. 먼저 다 고른 뒤에 옮긴다.
        for (const mesh of [...old.group.children, ...old.group.children.flatMap(child => child.children)].filter(shell)) ghost.add(mesh);
        world.add(ghost);
        ghosts.set(id, ghost);
      }
      again(old);
      return true;
    },
    /** 조각의 새 벽이 섰다. 옛 벽을 걷고 편집기에 알린다. */
    drawn(tile) {
      const wanted = redrawn.get(tile.id);
      if (!wanted) return;
      redrawn.delete(tile.id);
      queueMicrotask(() => dropGhost(tile.id));
      listener?.(wanted.key, wanted.seq, tile.use.list().find(row => row.key === wanted.key) ?? null);
    },
    onDrawn(next) { listener = next; },
  };
}

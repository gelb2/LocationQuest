// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 지금 우리 전차를 치는 적. 웨이브마다 정한 수만큼만 한꺼번에 쏜다.

export function attackerList(waves, ports) {
  const attackers = new Set();
  return {
    drop(e) { attackers.delete(e); },
    clear() { attackers.clear(); },
    // 반전한 전투기는 우리 전차를 치지 않으므로 동시 주공격 수에 들지 않는다. 반전 전에 전차로 오던 전투기는 쏘지 않고 지나간다.
    has: e => e.isJet && (e.prey || ports.spoofing()) ? Boolean(e.prey) : attackers.has(e),
    assign() {
      attackers.clear();
      if (!ports.fireEnabled()) return;
      const slots = waves.level.slots;
      for (const e of ports.enemies) {
        if (!e.alive || !ports.visible(e) || !e.isJet || e.prey || e.jetProgress < -105 || e.jetProgress > -10) continue;
        attackers.add(e);
        if (attackers.size >= slots) return;
      }
      for (const e of ports.enemies) {
        if (!e.alive || !ports.visible(e) || e.isJet || e.crushing) continue;
        const p = ports.position(e), foe = ports.foeOf(e), q = foe ? ports.position(foe) : ports.playerPosition();
        const dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, d = dx * dx + dy * dy + dz * dz;
        if (d < 121 || d > 122 * 122 || !ports.seesFoe(e)) continue;
        attackers.add(e);
        if (attackers.size >= slots) return;
      }
    },
  };
}

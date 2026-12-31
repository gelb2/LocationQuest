// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
export function createSessionStep({ field, update, escort, squad, stepScenery, smoke, units, breach, trace, native, seeded, rate }) {
  return function advance(now, dt) {
    field.finishRuins();
    field.ruinView(field.steadyCamera);
    const preparing = trace && performance.now();
    field.prepareSpawns();
    trace?.cost('planPositions', preparing);
    if (field.seeded) Math.random = seeded;
    // 검수용: 한 프레임에 여러 걸음을 돌려 긴 주행을 줄인다.
    for (let more = rate(); more > 0; more--) try {
      field.tick++; field.clock += dt;
      field.queue.drain(field.clock);
      if (field.tick % 30 === 1 || field.gatheringRoads()) field.refreshRoads(1);
      update(now, dt);
      escort?.step(dt);
      squad?.step(dt);
      field.updateDecks(dt);
      field.updateStreets(dt);
      field.updateDrivers(dt);
      field.updateRuins(dt);
      stepScenery(dt);
      smoke.step(dt);
      if (field.tick % 30 === 0) { field.trim(); const at = trace && performance.now(); units.collect(); trace?.cost('collect', at); }
      field.watch();
      breach.step();
    } catch (error) {
      field.stats.errors.push(String(error?.stack ?? error).slice(0, 400));
      throw error;
    }
    finally { Math.random = native; }
  };
}

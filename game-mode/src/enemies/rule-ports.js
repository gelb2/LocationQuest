export let rulePorts;

export function bindEnemyRules(ports) {
  rulePorts = ports;
  return () => {
    if (rulePorts === ports) rulePorts = undefined;
  };
}

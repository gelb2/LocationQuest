let secondary;

export function configureSecondary(port) {
  secondary = port;
}

export function fireSingleSecondary(mod, aimPointWorld, allowMissile, target) {
  return secondary.fireSingleSecondary(mod, aimPointWorld, allowMissile, target);
}

export function fireSecondaryWeapons() {
  return secondary.fireSecondaryWeapons();
}

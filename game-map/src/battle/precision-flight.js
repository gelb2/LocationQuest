export let jetPath, jetPose, pulloutOver, gone;

export function configurePrecisionFlight(path) {
  jetPath = path.jetPath;
  jetPose = path.jetPose;
  pulloutOver = path.pulloutOver;
  gone = (jetPath.end - jetPath.start) / jetPath.speed;
}

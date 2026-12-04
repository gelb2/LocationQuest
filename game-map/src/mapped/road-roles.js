export function roadIsFootpath({ role }) {
  return ['cycleway', 'footway', 'steps', 'path', 'pedestrian'].includes(role);
}

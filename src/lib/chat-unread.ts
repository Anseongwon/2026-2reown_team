export function combineUnread(legacyAllowance: number, legacyUnmarked: number, trackedUnread: number) {
  return Math.min(Math.max(0, legacyAllowance), legacyUnmarked) + trackedUnread;
}

export function registerSecretTap(
  recentTimestamps: number[],
  now: number,
  requiredTaps = 5,
  windowMs = 2500
): { triggered: boolean; timestamps: number[] } {
  const active = [...recentTimestamps.filter((t) => now - t <= windowMs), now];
  if (active.length >= requiredTaps) {
    return { triggered: true, timestamps: [] };
  }
  return { triggered: false, timestamps: active };
}

export function getArcticMaximumResolution(width: number, height: number, gridHalfSize: number, inverseRadius: number): number {
  // Leaflet rounds the pixel origin and may leave the constrained center within one pixel of its limit.
  const paddedWidth = width + 8;
  const paddedHeight = height + 8;
  return Math.min(
    2 * inverseRadius / Math.hypot(paddedWidth, paddedHeight),
    2 * Math.sqrt(inverseRadius ** 2 - gridHalfSize ** 2) / Math.max(paddedWidth, paddedHeight),
  );
}

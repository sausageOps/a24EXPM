/** Return the stable record index for an unbounded logical rail position. */
export function circularIndex(logicalIndex: number, count: number): number {
  if (!Number.isInteger(count) || count <= 0) throw new RangeError('count must be a positive integer');
  return ((logicalIndex % count) + count) % count;
}

/**
 * Resolve a stable record index to the nearest logical occurrence around the
 * current rail position. This lets a click on a unique Index entry target the
 * closest recycled visual copy without changing the underlying record list.
 */
export function nearestCircularIndex(recordIndex: number, currentPosition: number, count: number): number {
  const normalized = circularIndex(recordIndex, count);
  return normalized + Math.round((currentPosition - normalized) / count) * count;
}

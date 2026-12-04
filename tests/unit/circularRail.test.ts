import { describe, expect, it } from 'vitest';
import { circularIndex, nearestCircularIndex } from '../../src/runtime/circularRail';

describe('circular rail indexing', () => {
  it('wraps positive and negative logical positions over the unique record set', () => {
    expect(circularIndex(0, 12)).toBe(0);
    expect(circularIndex(11, 12)).toBe(11);
    expect(circularIndex(12, 12)).toBe(0);
    expect(circularIndex(25, 12)).toBe(1);
    expect(circularIndex(-1, 12)).toBe(11);
    expect(circularIndex(-25, 12)).toBe(11);
  });

  it('targets the nearest visual occurrence of a unique record', () => {
    expect(nearestCircularIndex(0, 0, 12)).toBe(0);
    expect(nearestCircularIndex(11, 0, 12)).toBe(-1);
    expect(nearestCircularIndex(0, 11, 12)).toBe(12);
    expect(nearestCircularIndex(3, 26, 12)).toBe(27);
    expect(nearestCircularIndex(8, -28, 12)).toBe(-28);
  });

  it('rejects an empty or non-integer record count', () => {
    expect(() => circularIndex(0, 0)).toThrow(RangeError);
    expect(() => circularIndex(0, 1.5)).toThrow(RangeError);
  });
});

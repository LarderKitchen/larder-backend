import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getIsoWeek, getWeekSlot } from '../src/menu.js';

describe('getIsoWeek and getWeekSlot', () => {
  it('computes ISO week 1 for the start of 2026', () => {
    const date = new Date(Date.UTC(2026, 0, 1));
    assert.equal(getIsoWeek(date), 1);
    assert.equal(getWeekSlot(date), 1);
  });

  it('cycles week slots modulo 4 across consecutive weeks', () => {
    const slots = [0, 1, 2, 3].map((offset) =>
      getWeekSlot(new Date(Date.UTC(2026, 0, 1 + offset * 7))),
    );
    assert.deepEqual(slots, [1, 2, 3, 0]);
  });

  it('handles year-boundary ISO weeks', () => {
    const dec29 = new Date(Date.UTC(2025, 11, 29));
    assert.equal(getIsoWeek(dec29), 1);
    assert.equal(getWeekSlot(dec29), 1);

    const dec31 = new Date(Date.UTC(2020, 11, 31));
    assert.equal(getIsoWeek(dec31), 53);
    assert.equal(getWeekSlot(dec31), 1);
  });
});

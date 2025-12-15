import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateOrderTotal } from '../src/pricing.js';

describe('calculateOrderTotal', () => {
  it('returns zero for an empty list', () => {
    assert.equal(calculateOrderTotal([]), 0);
  });

  it('calculates the total for a single item with quantity', () => {
    assert.equal(calculateOrderTotal([{ price_cents: 1450, qty: 2 }]), 2900);
  });

  it('sums multiple line items', () => {
    const total = calculateOrderTotal([
      { price_cents: 1200, qty: 1 },
      { price_cents: 650, qty: 3 },
      { price_cents: 450, qty: 2 },
    ]);
    assert.equal(total, 4050);
  });
});

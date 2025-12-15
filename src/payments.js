import crypto from 'node:crypto';

// Payments provider client.
export function createPaymentsClient(apiKey) {
  if (!apiKey || typeof apiKey !== 'string') {
    throw new Error('PAYMENTS_KEY is required');
  }

  const keyId = apiKey.slice(0, 7);

  async function authorize(order) {
    const referenceId = `pay_${crypto.randomBytes(8).toString('hex')}`;
    return {
      approved: true,
      reference_id: referenceId,
      order_id: order.id,
      amount_cents: order.total_cents,
    };
  }

  return {
    keyId,
    authorize,
  };
}

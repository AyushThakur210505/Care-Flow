import crypto from 'crypto';

/**
 * Razorpay integration using its plain HTTPS REST API.
 *
 * Deliberately no npm SDK: the sandbox that installs dependencies is locked
 * down, and Razorpay's API is simple enough to call with fetch + node crypto.
 * This keeps the dependency list unchanged and works on any Node >= 18.
 *
 * If RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are absent the helpers return
 * null and the callers fall back to the mock transaction flow, so the demo
 * never breaks when test keys are not configured.
 */

const RAZORPAY_BASE = process.env.RAZORPAY_BASE_URL || 'https://api.razorpay.com';

export const isRazorpayConfigured = () =>
  Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

const authHeader = () =>
  'Basic ' +
  Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');

async function razorpayRequest(path, body) {
  const response = await fetch(`${RAZORPAY_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader(),
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* non-JSON error body */
  }

  if (!response.ok) {
    const message = data?.error?.description || `Razorpay API error (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.razorpayError = data?.error;
    throw err;
  }

  return data;
}

/**
 * Create an order. amountRupees is the rupee amount (converted to paise).
 */
export async function createRazorpayOrder({ amountRupees, receipt, notes = {} }) {
  if (!isRazorpayConfigured()) return null;

  const amountInPaise = Math.round(Number(amountRupees) * 100);
  if (!Number.isFinite(amountInPaise) || amountInPaise < 50) {
    throw new Error('Payment amount must be at least ₹1.');
  }

  return razorpayRequest('/v1/orders', {
    amount: amountInPaise,
    currency: 'INR',
    receipt,
    notes,
  });
}

/**
 * Verify the HMAC signature Razorpay returns after checkout.
 * For the emergency/appointment flow we verify order_payment_id + order id.
 */
export function verifyRazorpaySignature({ paymentId, orderId, signature }) {
  if (!isRazorpayConfigured()) return false;
  if (!paymentId || !orderId || !signature) return false;

  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Mock fallback used when Razorpay keys are not configured.
 */
export function mockTransaction(prefix) {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

import api from './api';

const RAZORPAY_CHECKOUT_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptLoading = null;

function loadCheckoutScript() {
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptLoading) return scriptLoading;

  scriptLoading = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptLoading = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptLoading;
}

/**
 * Open Razorpay Checkout for an emergency due.
 *
 * Flow: backend creates an order -> Checkout opens in the browser -> on success
 * the browser posts the razorpay_* signature fields back to the backend, which
 * re-verifies the HMAC signature with the server-side secret before marking the
 * due paid. The key secret never reaches the browser - only the public key id.
 *
 * Returns { ok: true, verified } on success, or { ok: false, reason } so the
 * caller can fall back to the mock payment flow.
 */
export async function payEmergencyDueWithRazorpay(callId, { onVerified } = {}) {
  let order;
  try {
    const { data } = await api.post(`/emergency/${callId}/payment-order`);
    if (!data.razorpayEnabled) {
      return { ok: false, razorpayDisabled: true };
    }
    order = data;
  } catch (err) {
    return { ok: false, reason: err.response?.data?.message || 'Could not create payment order.' };
  }

  const scriptLoaded = await loadCheckoutScript();
  if (!scriptLoaded || !window.Razorpay) {
    return { ok: false, reason: 'Razorpay Checkout script could not be loaded (offline?).' };
  }

  return new Promise((resolve) => {
    const checkout = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: 'CareFlow Healthcare',
      description: 'Emergency consultation fee',
      order_id: order.orderId,
      prefill: {
        name: order.prefill?.name || '',
        email: order.prefill?.email || '',
      },
      theme: { color: '#0f766e' },
      handler: async (response) => {
        try {
          const { data } = await api.post(`/emergency/${callId}/verify-payment`, {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
          });
          if (onVerified) onVerified(data);
          resolve({ ok: true, verified: true, data });
        } catch (err) {
          resolve({
            ok: false,
            verified: false,
            reason: err.response?.data?.message || 'Signature verification failed on the server.',
          });
        }
      },
      modal: {
        ondismiss: () => resolve({ ok: false, dismissed: true }),
      },
    });

    checkout.open();
  });
}

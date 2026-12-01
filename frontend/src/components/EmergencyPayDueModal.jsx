import { useState } from 'react';
import { X, CheckCircle, Smartphone, CreditCard, Building2, AlertTriangle, ShieldCheck } from 'lucide-react';
import api from '../utils/api';
import './EmergencyStyles.css';

export default function EmergencyPayDueModal({ dueInfo, onClose, onSuccess }) {
  const [method, setMethod] = useState('upi');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const amount = dueInfo?.dueAmount || dueInfo?.amount || 499;
  const callId = dueInfo?.dueCall?._id || dueInfo?._id;

  const handlePay = async () => {
    if (!callId) {
      setError('Invalid emergency call reference.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      await api.post(`/emergency/${callId}/pay`, { paymentMethod: method });
      setSuccess(true);
      setTimeout(() => {
        if (onSuccess) onSuccess();
        onClose();
      }, 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'Payment failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="emergency-modal-backdrop" onClick={onClose}>
      <div className="emergency-pay-modal surface" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close icon-button" onClick={onClose}>
          <X size={18} />
        </button>

        {success ? (
          <div className="pay-success-state" style={{ padding: '24px 0' }}>
            <CheckCircle size={48} color="#10b981" />
            <h3 style={{ marginTop: '14px', fontSize: '18px' }}>Emergency Due Cleared!</h3>
            <p style={{ color: '#64748b', fontSize: '13px' }}>
              Your outstanding emergency fee has been paid in full. Your emergency calling line is now active and ready.
            </p>
          </div>
        ) : (
          <>
            <div style={{ textAlign: 'center', marginBottom: '18px' }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#fee2e2', color: '#dc2626', display: 'grid', placeItems: 'center', margin: '0 auto 10px' }}>
                <AlertTriangle size={24} />
              </div>
              <h3 style={{ fontSize: '18px', margin: 0 }}>Pay Outstanding Emergency Due</h3>
              <p style={{ color: '#64748b', fontSize: '12px', marginTop: '4px' }}>
                Clear your prior emergency consultation fee to restore instant emergency calling.
              </p>
            </div>

            <div className="summary-metrics-card" style={{ marginBottom: '16px' }}>
              <div className="metric-row">
                <span>Doctor</span>
                <strong>{dueInfo?.dueCall?.doctorName || 'Emergency Doctor'}</strong>
              </div>
              <div className="metric-row">
                <span>Consultation Date</span>
                <span>{dueInfo?.dueCall?.date || 'Recent Session'}</span>
              </div>
              <div className="metric-divider" />
              <div className="metric-row total-fee-row">
                <span>Amount Due</span>
                <span className="fee-amount" style={{ color: '#dc2626' }}>₹{amount}</span>
              </div>
            </div>

            {error && <div className="auth-error" style={{ marginBottom: '12px' }}>{error}</div>}

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
              Select Payment Method
            </label>
            <div className="pay-method-selector" style={{ marginBottom: '18px' }}>
              <button
                type="button"
                className={`pay-method-chip ${method === 'upi' ? 'active' : ''}`}
                onClick={() => setMethod('upi')}
              >
                <Smartphone size={16} /> UPI (Fast & Instant)
              </button>
              <button
                type="button"
                className={`pay-method-chip ${method === 'card' ? 'active' : ''}`}
                onClick={() => setMethod('card')}
              >
                <CreditCard size={16} /> Credit / Debit Card
              </button>
              <button
                type="button"
                className={`pay-method-chip ${method === 'netbanking' ? 'active' : ''}`}
                onClick={() => setMethod('netbanking')}
              >
                <Building2 size={16} /> Net Banking
              </button>
            </div>

            <button
              type="button"
              className="button button-primary button-wide"
              disabled={loading}
              onClick={handlePay}
            >
              {loading ? 'Processing...' : `Pay ₹${amount} & Restore Emergency Call`}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#94a3b8', fontSize: '11px', marginTop: '12px' }}>
              <ShieldCheck size={13} color="#10b981" /> 256-bit Secure Medical Gateway
            </div>
          </>
        )}
      </div>
    </div>
  );
}

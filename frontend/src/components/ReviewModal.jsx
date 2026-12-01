import { useState } from 'react';
import { Star, Send, X, CheckCircle } from 'lucide-react';
import api from '../utils/api';
import './CareAddons.css';

const STAR_LABELS = ['Poor', 'Below par', 'Okay', 'Good', 'Excellent'];

export default function ReviewModal({ target, onClose, onSuccess }) {
  // target: { doctorId, doctorName, type: 'appointment'|'emergency', consultationId }
  const [rating, setRating] = useState(0);
  const [communication, setCommunication] = useState(0);
  const [punctuality, setPunctuality] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!rating) {
      setError('Please choose an overall rating.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const payload = {
        doctorId: target.doctorId,
        rating,
        comment: comment.trim(),
        ...(target.type === 'appointment'
          ? { appointmentId: target.consultationId }
          : { emergencyCallId: target.consultationId }),
        ...(communication ? { communicationRating: communication } : {}),
        ...(punctuality ? { punctualityRating: punctuality } : {}),
      };

      const { data } = await api.post('/reviews', payload);
      setDone(true);
      setTimeout(() => {
        if (onSuccess) onSuccess(data);
        onClose();
      }, 1600);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your review.');
    } finally {
      setBusy(false);
    }
  };

  const Stars = ({ value, onChange }) => (
    <div className="star-picker">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          className={`star-btn ${value >= star ? 'star-on' : ''}`}
          onClick={() => onChange(star)}
          title={STAR_LABELS[star - 1]}
        >
          <Star size={16} fill={value >= star ? 'currentColor' : 'none'} />
        </button>
      ))}
      {value > 0 && (
        <span style={{ fontSize: '0.76rem', color: '#64748b', marginLeft: '0.3rem' }}>
          {STAR_LABELS[value - 1]}
        </span>
      )}
    </div>
  );

  return (
    <div className="emergency-modal-backdrop" onClick={onClose}>
      <div className="emergency-pay-modal surface" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close icon-button" onClick={onClose}>
          <X size={18} />
        </button>

        {done ? (
          <div className="pay-success-state" style={{ padding: '24px 0' }}>
            <CheckCircle size={44} color="#10b981" />
            <h3 style={{ marginTop: '12px' }}>Review submitted</h3>
            <p style={{ color: '#64748b', fontSize: '13px' }}>
              Thank you — your feedback helps other patients choose the right doctor.
            </p>
          </div>
        ) : (
          <div className="review-modal-body">
            <div>
              <h3 style={{ margin: 0 }}>Rate your consultation</h3>
              <p style={{ color: '#64748b', fontSize: '12.5px', margin: '4px 0 0' }}>
                {target.type === 'emergency' ? 'Emergency consultation' : 'Appointment'} with{' '}
                <strong>{target.doctorName}</strong>
              </p>
            </div>

            <div>
              <b style={{ fontSize: '0.78rem', color: '#475569' }}>Overall rating *</b>
              <Stars value={rating} onChange={setRating} />
            </div>

            <div>
              <b style={{ fontSize: '0.78rem', color: '#475569' }}>Communication</b>
              <Stars value={communication} onChange={setCommunication} />
            </div>

            <div>
              <b style={{ fontSize: '0.78rem', color: '#475569' }}>Punctuality</b>
              <Stars value={punctuality} onChange={setPunctuality} />
            </div>

            <label style={{ display: 'grid', gap: '0.35rem' }}>
              <b style={{ fontSize: '0.78rem', color: '#475569' }}>Your experience</b>
              <textarea
                className="form-input"
                rows={3}
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="What went well, and what could be better?"
              />
            </label>

            {error && <div className="auth-error">{error}</div>}

            <button type="button" className="button button-primary button-wide" disabled={busy} onClick={submit}>
              <Send size={15} /> {busy ? 'Submitting...' : 'Submit review'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

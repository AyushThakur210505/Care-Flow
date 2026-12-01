import { useState } from 'react';
import { ClipboardList, Plus, Trash2, Send, CheckCircle } from 'lucide-react';
import api from '../utils/api';
import './CareAddons.css';

const emptyMedicine = () => ({
  name: '',
  dosage: '',
  duration: 3,
  startDate: new Date().toISOString().slice(0, 10),
});

/**
 * Doctor-side prescription writer shown inside the live emergency call window,
 * so the e-prescription is issued while the consultation is still open and
 * emailed to the patient immediately.
 */
export default function EmergencyPrescriptionPanel({ callId, onIssued, compact = false }) {
  const [expanded, setExpanded] = useState(!compact);
  const [diagnosis, setDiagnosis] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [medicines, setMedicines] = useState([emptyMedicine()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const updateMedicine = (index, field, value) => {
    setMedicines((current) =>
      current.map((m, i) => (i === index ? { ...m, [field]: value } : m))
    );
  };

  const handleSubmit = async () => {
    setError('');
    const valid = medicines.filter((m) => m.name.trim());
    if (!diagnosis.trim() && valid.length === 0) {
      setError('Add a diagnosis or at least one medicine before issuing the prescription.');
      return;
    }

    setBusy(true);
    try {
      const { data } = await api.post(`/emergency/${callId}/prescription`, {
        diagnosis: diagnosis.trim(),
        advice: advice.trim(),
        followUpDate,
        medicines: valid,
      });
      setDone(true);
      if (onIssued) onIssued(data.prescription);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not issue the prescription.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="prescription-panel">
        <h4>
          <CheckCircle size={15} /> Prescription issued
        </h4>
        <p style={{ margin: 0, fontSize: '0.8rem', color: '#0f766e' }}>
          Saved to the patient's health record and emailed to them.
        </p>
      </div>
    );
  }

  if (!expanded) {
    return (
      <div className="prescription-panel">
        <button type="button" className="button button-soft button-sm" onClick={() => setExpanded(true)}>
          <ClipboardList size={14} /> Write prescription
        </button>
      </div>
    );
  }

  return (
    <div className="prescription-panel">
      <h4>
        <ClipboardList size={15} /> Issue e-prescription
      </h4>

      <label>
        Diagnosis / clinical assessment
        <input
          className="form-input"
          value={diagnosis}
          onChange={(e) => setDiagnosis(e.target.value)}
          placeholder="e.g. Acute gastroenteritis, mild dehydration"
        />
      </label>

      <div style={{ display: 'grid', gap: '0.4rem' }}>
        <b style={{ fontSize: '0.74rem', color: '#475569' }}>Medicines</b>
        {medicines.map((medicine, index) => (
          <div className="rx-medicine-row" key={index}>
            <input
              className="form-input"
              value={medicine.name}
              onChange={(e) => updateMedicine(index, 'name', e.target.value)}
              placeholder="Medicine"
            />
            <input
              className="form-input"
              value={medicine.dosage}
              onChange={(e) => updateMedicine(index, 'dosage', e.target.value)}
              placeholder="1-0-1"
            />
            <input
              className="form-input"
              type="number"
              min={1}
              max={90}
              value={medicine.duration}
              onChange={(e) => updateMedicine(index, 'duration', Number(e.target.value))}
              title="Days"
            />
            <button
              type="button"
              className="icon-button"
              title="Remove medicine"
              onClick={() => setMedicines((current) => current.filter((_, i) => i !== index))}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="button button-soft button-sm"
          style={{ justifySelf: 'start' }}
          onClick={() => setMedicines((current) => [...current, emptyMedicine()])}
        >
          <Plus size={13} /> Add medicine
        </button>
      </div>

      <label>
        Advice for the patient
        <textarea
          className="form-input"
          rows={2}
          value={advice}
          onChange={(e) => setAdvice(e.target.value)}
          placeholder="Rest, ORS twice a day, return immediately if blood in stool"
        />
      </label>

      <label>
        Follow-up date (optional)
        <input className="form-input" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
      </label>

      {error && <div className="auth-error" style={{ fontSize: '0.78rem' }}>{error}</div>}

      <button type="button" className="button button-primary" disabled={busy} onClick={handleSubmit}>
        <Send size={15} /> {busy ? 'Issuing...' : 'Issue & email prescription'}
      </button>
    </div>
  );
}

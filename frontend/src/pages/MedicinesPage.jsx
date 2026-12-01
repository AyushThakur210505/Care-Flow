import { useState, useEffect, useMemo } from 'react';
import {
  Pill,
  Plus,
  Search,
  Check,
  X,
  Clock3,
  CalendarDays,
  FileText,
  Bell,
  BellOff,
  Stethoscope,
  Pencil,
  Trash2,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import api from '../utils/api';
import '../MedicinesMessages.css';

const emptyForm = {
  name: '',
  dosage: '',
  frequency: 'Once daily',
  time: '08:00 AM',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: '',
  instructions: '',
  reminderEnabled: true,
};

const FREQUENCY_OPTIONS = [
  'Once daily',
  'Twice daily (1-0-1)',
  'Three times daily (1-1-1)',
  'Four times daily (1-1-1-1)',
  'Every 8 hours',
  'Every 12 hours',
  'Before meals',
  'After meals',
  'At bedtime',
  'As needed (SOS)',
  'Weekly',
];

const TIME_PRESETS = [
  '08:00 AM (Morning)',
  '01:00 PM (Afternoon)',
  '08:00 PM (Night)',
  '08:00 AM & 08:00 PM',
  '08:00 AM, 01:00 PM, 08:00 PM',
  'Before Breakfast',
  'After Dinner',
  'Before Bedtime',
];

const COLOR_TONES = ['mint', 'peach', 'blue', 'lavender'];

export default function MedicinesPage({ navigate }) {
  const [medicines, setMedicines] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  // Modals state
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | null
  const [activeMedicine, setActiveMedicine] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Toast notification
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', message: string }

  const todayStr = new Date().toISOString().slice(0, 10);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchMedicines = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/medicines');
      setMedicines(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load medicines:', err);
      setError(err.response?.data?.message || 'Unable to load medicines from server.');
      setMedicines([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMedicines();
  }, []);

  // Filter calculations
  const counts = useMemo(() => {
    const list = medicines || [];
    const active = list.filter((m) => !m.endDate || m.endDate >= todayStr).length;
    const completed = list.filter((m) => m.endDate && m.endDate < todayStr).length;
    const takenToday = list.filter((m) => m.takenToday || m.taken).length;
    const notTaken = list.filter((m) => !(m.takenToday || m.taken)).length;
    return { all: list.length, active, completed, takenToday, notTaken };
  }, [medicines, todayStr]);

  const filteredMedicines = useMemo(() => {
    if (!medicines) return [];
    return medicines.filter((medicine) => {
      const isCompleted = medicine.endDate && medicine.endDate < todayStr;
      const isTaken = Boolean(medicine.takenToday || medicine.taken);

      // Filter check
      if (activeFilter === 'Active' && isCompleted) return false;
      if (activeFilter === 'Completed' && !isCompleted) return false;
      if (activeFilter === 'Taken today' && !isTaken) return false;
      if (activeFilter === 'Not taken today' && isTaken) return false;

      // Search query check
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = medicine.name?.toLowerCase().includes(q);
        const matchesDosage = medicine.dosage?.toLowerCase().includes(q);
        const matchesInstructions = medicine.instructions?.toLowerCase().includes(q);
        const matchesDoctor = medicine.prescribedByName?.toLowerCase().includes(q);
        if (!matchesName && !matchesDosage && !matchesInstructions && !matchesDoctor) {
          return false;
        }
      }

      return true;
    });
  }, [medicines, activeFilter, searchQuery, todayStr]);

  // Open Add Modal
  const handleOpenAdd = () => {
    setFormData({
      ...emptyForm,
      startDate: new Date().toISOString().slice(0, 10),
    });
    setFormError('');
    setModalMode('add');
    setActiveMedicine(null);
  };

  // Open Edit Modal
  const handleOpenEdit = (medicine) => {
    setFormData({
      name: medicine.name || '',
      dosage: medicine.dosage || '',
      frequency: medicine.frequency || 'Once daily',
      time: medicine.time || '08:00 AM',
      startDate: medicine.startDate || todayStr,
      endDate: medicine.endDate || '',
      instructions: medicine.instructions || '',
      reminderEnabled: medicine.reminderEnabled !== false,
    });
    setFormError('');
    setActiveMedicine(medicine);
    setModalMode('edit');
  };

  // Save medicine (Add or Edit)
  const handleSaveMedicine = async (e) => {
    e.preventDefault();
    const { name, dosage, frequency, time, startDate } = formData;
    if (!name.trim() || !dosage.trim() || !frequency.trim() || !time.trim() || !startDate) {
      setFormError('Please fill out all required fields (Name, Dosage, Frequency, Time, Start Date).');
      return;
    }

    if (formData.endDate && formData.endDate < formData.startDate) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    setSubmitting(true);
    setFormError('');

    try {
      if (modalMode === 'add') {
        const { data } = await api.post('/medicines', formData);
        setMedicines((prev) => [data, ...(prev || [])]);
        showToast(`"${data.name}" added to your medication plan.`);
      } else if (modalMode === 'edit' && activeMedicine) {
        const { data } = await api.put(`/medicines/${activeMedicine._id}`, formData);
        setMedicines((prev) =>
          (prev || []).map((m) => (m._id === activeMedicine._id ? { ...m, ...data } : m))
        );
        showToast(`"${data.name}" updated successfully.`);
      }
      setModalMode(null);
    } catch (err) {
      console.error('Error saving medicine:', err);
      setFormError(err.response?.data?.message || 'Failed to save medicine. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Medicine
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/medicines/${deleteTarget._id}`);
      setMedicines((prev) => (prev || []).filter((m) => m._id !== deleteTarget._id));
      showToast(`Removed "${deleteTarget.name}" from your plan.`);
      setDeleteTarget(null);
    } catch (err) {
      console.error('Error deleting medicine:', err);
      showToast(err.response?.data?.message || 'Failed to remove medicine.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  // Toggle Taken Status
  const handleToggleTaken = async (medicine) => {
    const currentTaken = Boolean(medicine.takenToday || medicine.taken);
    const nextTaken = !currentTaken;

    // Optimistic UI update
    setMedicines((prev) =>
      (prev || []).map((m) =>
        m._id === medicine._id ? { ...m, taken: nextTaken, takenToday: nextTaken } : m
      )
    );

    try {
      await api.patch(`/medicines/${medicine._id}/status`, { taken: nextTaken });
      showToast(
        nextTaken
          ? `Marked "${medicine.name}" as taken.`
          : `Marked "${medicine.name}" as not taken.`
      );
    } catch (err) {
      console.error('Error updating taken status:', err);
      // Rollback
      setMedicines((prev) =>
        (prev || []).map((m) =>
          m._id === medicine._id ? { ...m, taken: currentTaken, takenToday: currentTaken } : m
        )
      );
      showToast('Failed to update status. Please check your connection.', 'error');
    }
  };

  return (
    <div className="page page-enter medicines-container">
      {/* Header */}
      <div className="page-header">
        <div>
          <span className="eyebrow">Your Care Plan</span>
          <h1>Medicines</h1>
          <p>Manage your daily prescriptions, schedule reminders, and track your adherence.</p>
        </div>
        <button className="button button-primary" onClick={handleOpenAdd} id="btn-add-medicine">
          <Plus size={16} /> Add Medicine
        </button>
      </div>

      {/* Global Error Notice if initial fetch failed */}
      {error && (
        <div className="auth-error flex items-center justify-between">
          <span>{error}</span>
          <button className="text-button" onClick={fetchMedicines}>
            <RotateCcw size={13} /> Retry
          </button>
        </div>
      )}

      {/* Filters & Search Toolbar */}
      <div className="medicine-toolbar">
        <div className="medicine-filter-row">
          {[
            { id: 'All', label: 'All', count: counts.all },
            { id: 'Active', label: 'Active', count: counts.active },
            { id: 'Taken today', label: 'Taken today', count: counts.takenToday },
            { id: 'Not taken today', label: 'Not taken today', count: counts.notTaken },
            { id: 'Completed', label: 'Completed', count: counts.completed },
          ].map((item) => (
            <button
              key={item.id}
              className={`medicine-filter-btn ${activeFilter === item.id ? 'active' : ''}`}
              onClick={() => setActiveFilter(item.id)}
            >
              <span>{item.label}</span>
              <span className="medicine-filter-count">{item.count}</span>
            </button>
          ))}
        </div>

        <div className="directory-search medicine-search-box">
          <Search size={15} />
          <input
            placeholder="Search by name, dosage, or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              className="icon-button"
              style={{ width: '22px', height: '22px' }}
              onClick={() => setSearchQuery('')}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && medicines === null && (
        <div className="medicine-grid-layout">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface" style={{ padding: '24px', minHeight: '220px', borderRadius: '14px', background: '#f8fafc' }}>
              <div className="skeleton" style={{ height: '36px', width: '40%', marginBottom: '14px', borderRadius: '8px' }} />
              <div className="skeleton" style={{ height: '20px', width: '70%', marginBottom: '10px', borderRadius: '6px' }} />
              <div className="skeleton" style={{ height: '50px', width: '100%', marginBottom: '16px', borderRadius: '8px' }} />
              <div className="skeleton" style={{ height: '36px', width: '100%', borderRadius: '8px' }} />
            </div>
          ))}
        </div>
      )}

      {/* Empty State: No medicines at all */}
      {!loading && medicines && medicines.length === 0 && (
        <div className="empty-state-card surface">
          <div className="empty-state-icon">
            <Pill size={28} />
          </div>
          <h3>No medicines added yet.</h3>
          <p>Keep your health on track by adding your daily medications, vitamins, and prescriptions.</p>
          <button className="button button-primary" onClick={handleOpenAdd} style={{ marginTop: '8px' }}>
            <Plus size={16} /> Add your first medicine
          </button>
        </div>
      )}

      {/* Empty State: Filter produced 0 results */}
      {!loading && medicines && medicines.length > 0 && filteredMedicines.length === 0 && (
        <div className="empty-state-card surface">
          <div className="empty-state-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
            <AlertCircle size={28} />
          </div>
          <h3>No medicines match your filter.</h3>
          <p>Try switching filter tabs or clearing your search query.</p>
          <button
            className="button button-soft"
            onClick={() => {
              setActiveFilter('All');
              setSearchQuery('');
            }}
            style={{ marginTop: '6px' }}
          >
            Reset filters
          </button>
        </div>
      )}

      {/* Medicines Cards Grid */}
      {!loading && filteredMedicines.length > 0 && (
        <div className="medicine-grid-layout">
          {filteredMedicines.map((medicine, index) => {
            const tone = COLOR_TONES[index % COLOR_TONES.length];
            const isTaken = Boolean(medicine.takenToday || medicine.taken);
            const isCompleted = medicine.endDate && medicine.endDate < todayStr;

            return (
              <div
                key={medicine._id}
                className={`med-card ${isCompleted ? 'med-completed' : ''}`}
              >
                {/* Top Section */}
                <div className="med-card-header">
                  <div className="med-card-icon-title">
                    <div className={`med-icon-badge stat-${tone}`}>
                      <div className="stat-icon">
                        <Pill size={20} />
                      </div>
                    </div>
                    <div className="med-card-titles">
                      <h3 title={medicine.name}>{medicine.name}</h3>
                      <span className="med-dosage-tag">{medicine.dosage}</span>
                    </div>
                  </div>

                  {/* Actions: Edit / Delete */}
                  <div className="med-card-actions">
                    <button
                      className="med-action-btn"
                      onClick={() => handleOpenEdit(medicine)}
                      title={`Edit ${medicine.name}`}
                      aria-label={`Edit ${medicine.name}`}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className="med-action-btn btn-delete"
                      onClick={() => setDeleteTarget(medicine)}
                      title={`Delete ${medicine.name}`}
                      aria-label={`Delete ${medicine.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Details List */}
                <div className="med-details-list">
                  <div className="med-detail-item">
                    <Clock3 size={14} />
                    <span>
                      <b>{medicine.frequency}</b> · {medicine.time}
                    </span>
                  </div>

                  <div className="med-detail-item">
                    <CalendarDays size={14} />
                    <span>
                      {medicine.startDate}
                      {medicine.endDate ? ` to ${medicine.endDate}` : ' (Ongoing)'}
                      {isCompleted && <em style={{ color: '#dc2626', marginLeft: '6px' }}>[Completed]</em>}
                    </span>
                  </div>

                  <div className="med-detail-item">
                    <Stethoscope size={14} />
                    <span>
                      {medicine.prescribedByName ? (
                        <>Prescribed by <b>Dr. {medicine.prescribedByName}</b></>
                      ) : (
                        'Self-added medication'
                      )}
                    </span>
                  </div>

                  <div className="med-detail-item">
                    {medicine.reminderEnabled ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--teal)' }}>
                        <Bell size={13} /> Reminder active
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#94a3b8' }}>
                        <BellOff size={13} /> No reminders
                      </span>
                    )}
                  </div>
                </div>

                {/* Special Instructions (if any) */}
                {medicine.instructions && (
                  <div className="med-instructions-box">
                    <strong>Instructions:</strong> {medicine.instructions}
                  </div>
                )}

                {/* Footer: Taken / Not Taken Tracker */}
                <div className="med-card-footer">
                  <div className={`med-status-indicator ${isTaken ? 'taken' : 'not-taken'}`}>
                    {isTaken ? (
                      <>
                        <Check size={14} />
                        <span>Taken today</span>
                      </>
                    ) : (
                      <>
                        <Clock3 size={14} />
                        <span>Not taken today</span>
                      </>
                    )}
                  </div>

                  <button
                    className={`med-toggle-btn ${isTaken ? 'is-taken' : ''}`}
                    onClick={() => handleToggleTaken(medicine)}
                    aria-label={`Mark ${medicine.name} as ${isTaken ? 'not taken' : 'taken'}`}
                  >
                    <div
                      className={`check-button ${isTaken ? 'checked' : ''}`}
                      style={{ width: '18px', height: '18px' }}
                    >
                      {isTaken && <Check size={13} />}
                    </div>
                    <span>{isTaken ? 'Taken' : 'Mark as Taken'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Medicine Modal */}
      {modalMode && (
        <div className="modal-overlay" onClick={() => setModalMode(null)}>
          <div className="med-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="med-modal-header">
              <div>
                <h2>{modalMode === 'add' ? 'Add New Medicine' : 'Edit Medicine'}</h2>
                <p>
                  {modalMode === 'add'
                    ? 'Enter details to add a new medication to your care plan.'
                    : 'Update your medication dosage, schedule, and reminder preferences.'}
                </p>
              </div>
              <button className="icon-button" onClick={() => setModalMode(null)} aria-label="Close modal">
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="auth-error" style={{ marginBottom: '16px' }}>
                <AlertCircle size={14} style={{ display: 'inline', marginRight: '6px' }} />
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveMedicine}>
              <div className="med-form-grid">
                {/* Name */}
                <div className="med-form-group full-width">
                  <label className="med-form-label">
                    Medicine Name <span className="req">*</span>
                  </label>
                  <input
                    className="med-form-input"
                    placeholder="e.g. Metformin, Amoxicillin, Vitamin D3"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>

                {/* Dosage */}
                <div className="med-form-group">
                  <label className="med-form-label">
                    Dosage <span className="req">*</span>
                  </label>
                  <input
                    className="med-form-input"
                    placeholder="e.g. 500 mg, 1 tablet, 10 ml"
                    value={formData.dosage}
                    onChange={(e) => setFormData({ ...formData, dosage: e.target.value })}
                    required
                  />
                </div>

                {/* Frequency */}
                <div className="med-form-group">
                  <label className="med-form-label">
                    Frequency <span className="req">*</span>
                  </label>
                  <input
                    className="med-form-input"
                    list="frequency-options"
                    placeholder="e.g. Once daily, Twice daily"
                    value={formData.frequency}
                    onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
                    required
                  />
                  <datalist id="frequency-options">
                    {FREQUENCY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>

                {/* Time of Day */}
                <div className="med-form-group">
                  <label className="med-form-label">
                    Time of Day <span className="req">*</span>
                  </label>
                  <input
                    className="med-form-input"
                    list="time-options"
                    placeholder="e.g. 08:00 AM, Morning, Night"
                    value={formData.time}
                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                    required
                  />
                  <datalist id="time-options">
                    {TIME_PRESETS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>

                {/* Start Date */}
                <div className="med-form-group">
                  <label className="med-form-label">
                    Start Date <span className="req">*</span>
                  </label>
                  <input
                    type="date"
                    className="med-form-input"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    required
                  />
                </div>

                {/* End Date */}
                <div className="med-form-group">
                  <label className="med-form-label">
                    End Date <small style={{ color: '#94a3b8' }}>(Optional)</small>
                  </label>
                  <input
                    type="date"
                    className="med-form-input"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    min={formData.startDate}
                  />
                </div>

                {/* Instructions */}
                <div className="med-form-group full-width">
                  <label className="med-form-label">Special Instructions</label>
                  <textarea
                    rows={2}
                    className="med-form-textarea"
                    placeholder="e.g. Take after breakfast with a full glass of water. Avoid alcohol."
                    value={formData.instructions}
                    onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
                  />
                </div>
              </div>

              {/* Reminder Toggle */}
              <div className="med-toggle-row">
                <div>
                  <label htmlFor="reminderToggle">Daily Reminders</label>
                  <small>Receive reminders on your dashboard to take this medicine on schedule</small>
                </div>
                <input
                  id="reminderToggle"
                  type="checkbox"
                  className="switch-checkbox"
                  checked={formData.reminderEnabled}
                  onChange={(e) => setFormData({ ...formData, reminderEnabled: e.target.checked })}
                />
              </div>

              {/* Modal Actions */}
              <div className="med-modal-actions">
                <button
                  type="button"
                  className="button button-soft"
                  onClick={() => setModalMode(null)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : modalMode === 'add' ? 'Add Medicine' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="modal-overlay" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-dialog-icon">
              <AlertTriangle size={24} />
            </div>
            <h3>Remove Medicine</h3>
            <p>
              Are you sure you want to remove <strong>"{deleteTarget.name}"</strong> ({deleteTarget.dosage}) from your medication plan?
            </p>
            <div className="confirm-dialog-actions">
              <button
                className="button button-soft"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                className="button btn-danger"
                style={{ background: '#dc2626', color: '#fff', border: 'none' }}
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Removing...' : 'Yes, Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Bar */}
      {toast && (
        <div className={`notification-toast-bar toast-${toast.type}`}>
          <Check size={16} />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

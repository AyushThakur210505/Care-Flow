import { useState, useEffect, useCallback } from 'react';
import {
  Users, Stethoscope, Clock, CalendarCheck, ShieldCheck,
  FileText, Trash2, CheckCircle, XCircle, RefreshCw,
} from 'lucide-react';
import api from '../utils/api';
import { useToast } from '../context/ToastContext';
import './AdminDashboard.css';

// ── Constants ─────────────────────────────────────────────────────────────────

const TABS = ['Overview', 'Doctor Verification', 'Users', 'Appointments'];

// ── Shared UI atoms ───────────────────────────────────────────────────────────

const StatusBadge = ({ status }) => (
  <span className={`status-badge ${status}`}>
    {status === 'approved' && '✓ '}
    {status === 'pending'  && '⏳ '}
    {status === 'rejected' && '✗ '}
    {status}
  </span>
);

const DocLink = ({ doc, label }) => {
  if (!doc?.url) return <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>—</span>;
  return (
    <a className="doc-link" href={doc.url} target="_blank" rel="noopener noreferrer">
      <FileText size={12} /> {doc.originalName || label}
    </a>
  );
};

const StatCard = ({ icon, value, label, colorClass }) => (
  <div className={`stat-card card ${colorClass}`}>
    <div className="stat-icon">{icon}</div>
    <div className="stat-info">
      <div className="stat-value">{value ?? '—'}</div>
      <div className="stat-label">{label}</div>
    </div>
  </div>
);

const EmptyState = ({ message }) => (
  <div className="empty-state"><p className="text-muted">{message}</p></div>
);

// ── Overview Tab ──────────────────────────────────────────────────────────────

const OverviewTab = ({ stats }) => (
  <>
    <div className="stats-grid">
      <StatCard icon={<Users size={22} color="white" />}         value={stats?.totalUsers}        label="Total Users"         colorClass="stat-blue"   />
      <StatCard icon={<Stethoscope size={22} color="white" />}   value={stats?.totalDoctors}      label="Total Doctors"       colorClass="stat-purple" />
      <StatCard icon={<Clock size={22} color="white" />}         value={stats?.pendingKYC}        label="Pending KYC"         colorClass="stat-amber"  />
      <StatCard icon={<ShieldCheck size={22} color="white" />}   value={stats?.approvedDoctors}   label="Verified Doctors"    colorClass="stat-green"  />
      <StatCard icon={<CalendarCheck size={22} color="white" />} value={stats?.totalAppointments} label="Appointments"        colorClass="stat-rose"   />
    </div>
    <div className="card" style={{ padding: '1.5rem' }}>
      <h3 style={{ marginBottom: '0.75rem' }}>Quick Summary</h3>
      <p className="text-muted" style={{ fontSize: '0.9rem', lineHeight: '1.7' }}>
        Welcome to the <strong>HealthConnect Admin Panel</strong>. Doctors must be{' '}
        <strong>approved</strong> before they appear in the public listing and can accept bookings.
        Use the <em>Doctor Verification</em> tab to review uploaded credentials.
      </p>
    </div>
  </>
);

// ── Doctor Dossier Modal ──────────────────────────────────────────────────────

const DoctorDossierModal = ({ doctor, onClose, onVerify }) => {
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [processing, setProcessing] = useState(false);

  if (!doctor) return null;

  const handleApprove = async () => {
    setProcessing(true);
    try {
      await onVerify(doctor._id, 'approved', '');
      onClose();
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectNote.trim()) {
      alert('Please enter a rejection reason or guidance for the doctor.');
      return;
    }
    setProcessing(true);
    try {
      await onVerify(doctor._id, 'rejected', rejectNote.trim());
      onClose();
    } finally {
      setProcessing(false);
    }
  };

  const docs = doctor.documents || {};
  const regCert = docs.registrationCertificate?.url || docs.licenseDocument?.url;
  const degreeCert = docs.degreeCertificate?.url || docs.medicalDegree?.url;
  const govtId = docs.governmentId?.url;
  const specCert = docs.specialistCertificate?.url;

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-header">
          <div>
            <span className={`status-badge ${doctor.verificationStatus}`} style={{ marginBottom: '0.4rem', display: 'inline-block' }}>
              {doctor.verificationStatus.toUpperCase()}
            </span>
            <h2 style={{ margin: '0 0 0.25rem 0', fontSize: '1.4rem' }}>
              Dr. {doctor.userId?.name || 'Doctor'}
            </h2>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Application submitted on {new Date(doctor.appliedAt || doctor.createdAt).toLocaleDateString()}
            </p>
          </div>
          <button className="btn btn-outline btn-sm" onClick={onClose}>✕ Close</button>
        </div>

        <div className="admin-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto', padding: '1.25rem 0' }}>
          {/* Section A & B */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.25rem', marginBottom: '1.25rem' }}>
            <div className="card" style={{ padding: '1.1rem' }}>
              <h4 style={{ margin: '0 0 0.8rem 0', color: 'var(--primary)' }}>Section A — Personal & Contact</h4>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Email:</strong> {doctor.userId?.email || '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Phone:</strong> {doctor.userId?.phone || '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Gender:</strong> {doctor.userId?.gender || '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>DOB:</strong> {doctor.userId?.dateOfBirth || '—'}</p>
            </div>

            <div className="card" style={{ padding: '1.1rem' }}>
              <h4 style={{ margin: '0 0 0.8rem 0', color: 'var(--primary)' }}>Section B — Medical Qualifications</h4>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Highest Qualification:</strong> {doctor.qualification || 'MBBS'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>College / University:</strong> {doctor.medicalCollege || '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Graduation Year:</strong> {doctor.graduationYear || '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Council Reg. No:</strong> <span style={{ fontFamily: 'monospace', background: '#e2e8f0', padding: '2px 6px', borderRadius: 4 }}>{doctor.councilRegistrationNumber || doctor.licenseNumber || '—'}</span></p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Issuing Authority:</strong> {doctor.issuingCouncil || 'State Medical Council'}</p>
            </div>
          </div>

          {/* Section C & D */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.25rem', marginBottom: '1.25rem' }}>
            <div className="card" style={{ padding: '1.1rem' }}>
              <h4 style={{ margin: '0 0 0.8rem 0', color: '#2563eb' }}>Section C — Professional Practice</h4>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Specialty:</strong> {doctor.specialization}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Experience:</strong> {doctor.experience || 1} Years</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Consultation Fee:</strong> ₹{doctor.consultationFee}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Consultation Mode:</strong> {doctor.consultationType || 'both'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Hospital Affiliation:</strong> {doctor.currentHospital || doctor.hospitalAffiliation || '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Languages:</strong> {Array.isArray(doctor.languages) ? doctor.languages.join(', ') : (doctor.languages || 'English')}</p>
            </div>

            <div className="card" style={{ padding: '1.1rem' }}>
              <h4 style={{ margin: '0 0 0.8rem 0', color: '#2563eb' }}>Section D — Clinic & Facility Location</h4>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Clinic Name:</strong> {doctor.clinicName || 'Primary Facility'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Full Address:</strong> {doctor.clinicAddress || '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>City & State:</strong> {doctor.clinicCity ? `${doctor.clinicCity}, ${doctor.clinicState}` : '—'}</p>
              <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}><strong>Clinic Contact:</strong> {doctor.clinicContact || '—'}</p>
            </div>
          </div>

          {/* Section E — Verification Documents */}
          <div className="card" style={{ padding: '1.1rem' }}>
            <h4 style={{ margin: '0 0 0.8rem 0', color: '#10b981' }}>Section E — Verification Documents & Proofs</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.82rem', fontWeight: 600 }}>Medical Council Certificate</p>
                {regCert ? (
                  <a href={regCert} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <FileText size={13} /> View Certificate (External Link)
                  </a>
                ) : <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Not uploaded</span>}
              </div>

              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.82rem', fontWeight: 600 }}>Medical Degree Certificate</p>
                {degreeCert ? (
                  <a href={degreeCert} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <FileText size={13} /> View Degree Document
                  </a>
                ) : <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Not uploaded</span>}
              </div>

              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.82rem', fontWeight: 600 }}>Government ID Proof</p>
                {govtId ? (
                  <a href={govtId} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <FileText size={13} /> View Identity Document
                  </a>
                ) : <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Not uploaded</span>}
              </div>

              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.82rem', fontWeight: 600 }}>Specialist Certificate</p>
                {specCert ? (
                  <a href={specCert} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <FileText size={13} /> View Specialist Document
                  </a>
                ) : <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Optional (Not provided)</span>}
              </div>
            </div>
          </div>

          {rejecting && (
            <div style={{ marginTop: '1.25rem', padding: '1rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8 }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#991b1b', marginBottom: '0.35rem' }}>
                Rejection Reason (will be sent in official email to doctor):
              </label>
              <textarea
                style={{ width: '100%', padding: '0.6rem', borderRadius: 6, border: '1px solid #f87171', fontSize: '0.85rem' }}
                rows="3"
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Explain what credentials were missing or why verification failed..."
              />
            </div>
          )}
        </div>

        <div className="admin-modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              ✉ Approving or rejecting will trigger automated notification emails to the applicant.
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem' }}>
            {!rejecting ? (
              <>
                <button
                  className="btn btn-danger"
                  onClick={() => setRejecting(true)}
                  disabled={processing}
                >
                  <XCircle size={15} /> Reject Application
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleApprove}
                  disabled={processing}
                >
                  <CheckCircle size={15} /> {processing ? 'Approving...' : 'Approve Doctor & Send Email'}
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn btn-outline"
                  onClick={() => setRejecting(false)}
                  disabled={processing}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-danger"
                  onClick={handleReject}
                  disabled={processing}
                >
                  {processing ? 'Sending...' : 'Confirm Rejection & Send Email'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Doctor Verification Tab ───────────────────────────────────────────────────

const DoctorVerificationTab = ({ doctors, onVerify }) => {
  const [rejectState, setRejectState] = useState({}); // { [id]: { open, note } }
  const [selectedDossier, setSelectedDossier] = useState(null);

  const toggleReject = (id) =>
    setRejectState((prev) => ({ ...prev, [id]: prev[id]?.open ? undefined : { open: true, note: '' } }));

  const setNote = (id, note) =>
    setRejectState((prev) => ({ ...prev, [id]: { ...prev[id], note } }));

  const submitReject = async (id) => {
    const note = rejectState[id]?.note || '';
    await onVerify(id, 'rejected', note);
    setRejectState((prev) => ({ ...prev, [id]: undefined }));
  };

  if (!doctors.length) return <EmptyState message="No doctors found." />;

  return (
    <>
      <div className="card admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Doctor</th>
              <th>Specialization</th>
              <th>License / Council Reg</th>
              <th>Qualification</th>
              <th>Documents</th>
              <th>Status</th>
              <th style={{ minWidth: '220px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {doctors.map((doc) => (
                <tr key={doc._id}>
                  <td>
                    <p style={{ fontWeight: 600, marginBottom: '0.15rem' }}>Dr. {doc.userId?.name || 'N/A'}</p>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>{doc.userId?.email}</p>
                  </td>
                  <td>
                    <span style={{ fontWeight: 600 }}>{doc.specialization}</span>
                    <br />
                    <small style={{ color: 'var(--text-muted)' }}>{doc.experience || 1} yrs exp</small>
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>
                    <span style={{ fontFamily: 'monospace', background: '#f1f5f9', padding: '2px 6px', borderRadius: 4 }}>
                      {doc.councilRegistrationNumber || doc.licenseNumber || '—'}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>
                    <strong>{doc.qualification || 'MBBS'}</strong>
                    <br />
                    <small style={{ color: 'var(--text-muted)' }}>{doc.medicalCollege || '—'}</small>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <DocLink doc={doc.documents?.registrationCertificate || doc.documents?.licenseDocument} label="Council Reg" />
                      <DocLink doc={doc.documents?.degreeCertificate || doc.documents?.medicalDegree} label="Degree" />
                      <DocLink doc={doc.documents?.governmentId} label="Govt ID" />
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={doc.verificationStatus} />
                    {doc.verificationNote && doc.verificationStatus === 'rejected' && (
                      <p style={{ fontSize: '0.72rem', color: '#ef4444', marginTop: '0.25rem', maxWidth: '140px' }}>
                        {doc.verificationNote}
                      </p>
                    )}
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => setSelectedDossier(doc)}
                        title="Review complete 5-section medical dossier"
                      >
                        📄 Review Dossier
                      </button>
                      {doc.verificationStatus !== 'approved' && (
                        <button className="btn btn-primary btn-sm" onClick={() => onVerify(doc._id, 'approved', '')}>
                          <CheckCircle size={13} /> Approve
                        </button>
                      )}
                      {doc.verificationStatus !== 'rejected' && (
                        <button className="btn btn-danger btn-sm" onClick={() => toggleReject(doc._id)}>
                          <XCircle size={13} /> Reject
                        </button>
                      )}
                      {doc.verificationStatus === 'rejected' && (
                        <button className="btn btn-outline btn-sm" onClick={() => onVerify(doc._id, 'approved', '')}>
                          Re-approve
                        </button>
                      )}
                    </div>
                    {rejectState[doc._id]?.open && (
                      <div className="verify-inline">
                        <textarea
                          placeholder="Rejection reason (will be emailed to doctor)…"
                          value={rejectState[doc._id].note}
                          onChange={(e) => setNote(doc._id, e.target.value)}
                        />
                        <div className="verify-inline-actions">
                          <button className="btn btn-danger btn-sm" onClick={() => submitReject(doc._id)}>Confirm & Email</button>
                          <button className="btn btn-outline btn-sm" onClick={() => toggleReject(doc._id)}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedDossier && (
        <DoctorDossierModal
          doctor={selectedDossier}
          onClose={() => setSelectedDossier(null)}
          onVerify={onVerify}
        />
      )}
    </>
  );
};

// ── Users Tab ─────────────────────────────────────────────────────────────────

const UsersTab = ({ users, onDeleteUser }) => {
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (id) => {
    if (deletingId !== id) { setDeletingId(id); return; }
    setDeletingId(null);
    await onDeleteUser(id);
  };

  if (!users.length) return <EmptyState message="No users found." />;

  return (
    <div className="card admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Joined</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u._id}>
              <td style={{ fontWeight: 500 }}>{u.name}</td>
              <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{u.email}</td>
              <td><StatusBadge status={u.role} /></td>
              <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{new Date(u.createdAt).toLocaleDateString()}</td>
              <td>
                {u.role !== 'admin' && (
                  deletingId === u._id ? (
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Confirm?</span>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(u._id)}>Yes</button>
                      <button className="btn btn-outline btn-sm" onClick={() => setDeletingId(null)}>No</button>
                    </div>
                  ) : (
                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(u._id)}>
                      <Trash2 size={13} /> Delete
                    </button>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// ── Appointments Tab ──────────────────────────────────────────────────────────

const AppointmentsTab = ({ appointments }) => {
  if (!appointments.length) return <EmptyState message="No appointments found." />;

  return (
    <div className="card admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Patient</th>
            <th>Doctor</th>
            <th>Date & Time</th>
            <th>Reason</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {appointments.map((apt) => (
            <tr key={apt._id}>
              <td style={{ fontWeight: 500 }}>{apt.userId?.name || '—'}</td>
              <td>Dr. {apt.doctorId?.userId?.name || '—'}</td>
              <td style={{ fontSize: '0.82rem' }}>{apt.date} · {apt.time}</td>
              <td style={{ fontSize: '0.82rem', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {apt.reason}
              </td>
              <td><StatusBadge status={apt.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// ── Skeleton Loader ───────────────────────────────────────────────────────────

const SkeletonLoader = () => (
  <div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
      {[...Array(5)].map((_, i) => (
        <div key={i} style={{ height: '90px', borderRadius: '1rem', background: '#e2e8f0' }} className="skeleton" />
      ))}
    </div>
    <div style={{ height: '200px', borderRadius: '1rem', background: '#e2e8f0' }} className="skeleton" />
  </div>
);

// ── Main Component ────────────────────────────────────────────────────────────

const AdminDashboard = () => {
  const toast = useToast();

  const [activeTab,    setActiveTab]    = useState('Overview');
  const [stats,        setStats]        = useState(null);
  const [doctors,      setDoctors]      = useState([]);
  const [users,        setUsers]        = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, doctorsRes, usersRes, aptsRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/doctors'),
        api.get('/admin/users'),
        api.get('/admin/appointments'),
      ]);
      setStats(statsRes.data);
      setDoctors(doctorsRes.data);
      setUsers(usersRes.data);
      setAppointments(aptsRes.data);
    } catch {
      setError('Failed to load admin data. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleVerify = async (doctorId, status, note) => {
    try {
      const res = await api.put(`/admin/doctors/${doctorId}/verify`, { status, note });
      setDoctors((prev) => prev.map((d) => (d._id === doctorId ? res.data : d)));
      const statsRes = await api.get('/admin/stats');
      setStats(statsRes.data);
      toast.success(`Doctor ${status === 'approved' ? 'approved' : 'rejected'} successfully.`);
    } catch {
      toast.error('Failed to update verification status.');
    }
  };

  const handleDeleteUser = async (userId) => {
    try {
      await api.delete(`/admin/users/${userId}`);
      setUsers((prev) => prev.filter((u) => u._id !== userId));
      const statsRes = await api.get('/admin/stats');
      setStats(statsRes.data);
      toast.success('User deleted successfully.');
    } catch {
      toast.error('Failed to delete user.');
    }
  };

  const pendingKYCCount = doctors.filter((d) => d.verificationStatus === 'pending').length;

  return (
    <div className="admin-page container animate-fade-in">
      {/* Header */}
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2>Admin Dashboard</h2>
          <p className="text-muted">Manage the HealthConnect platform — verify doctors, monitor users and appointments.</p>
        </div>
        <button onClick={fetchAll} className="btn btn-outline" style={{ flexShrink: 0, gap: '0.4rem' }} disabled={loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div style={{ padding: '0.85rem 1.25rem', borderRadius: '0.6rem', background: '#fee2e2', color: '#991b1b', marginBottom: '1rem', borderLeft: '4px solid #ef4444' }}>
          {error}
        </div>
      )}

      {loading ? <SkeletonLoader /> : (
        <>
          {/* Tabs */}
          <div className="admin-tabs">
            {TABS.map((tab) => (
              <button
                key={tab}
                className={`admin-tab-btn ${activeTab === tab ? 'active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
                {tab === 'Doctor Verification' && pendingKYCCount > 0 && (
                  <span style={{
                    marginLeft: '0.4rem', background: '#f59e0b', color: 'white',
                    borderRadius: '999px', fontSize: '0.7rem', padding: '0.1rem 0.45rem', fontWeight: 700,
                  }}>
                    {pendingKYCCount}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Content */}
          {activeTab === 'Overview'            && <OverviewTab           stats={stats} />}
          {activeTab === 'Doctor Verification' && <DoctorVerificationTab doctors={doctors}      onVerify={handleVerify} />}
          {activeTab === 'Users'               && <UsersTab              users={users}          onDeleteUser={handleDeleteUser} />}
          {activeTab === 'Appointments'        && <AppointmentsTab       appointments={appointments} />}
        </>
      )}
    </div>
  );
};

export default AdminDashboard;

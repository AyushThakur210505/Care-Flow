import { useState } from 'react';
import {
  Clock, CheckCircle, XCircle, FileText, RefreshCw, LogOut,
  Building2, GraduationCap, Stethoscope, ShieldCheck, Mail, AlertTriangle
} from 'lucide-react';
import api from '../utils/api';
import './DoctorApplicationStatus.css';

export default function DoctorApplicationStatus({ user, onLogout, onRefreshUser }) {
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState('');

  const doctor = user?.doctorProfile || {};
  const status = user?.verificationStatus || doctor?.verificationStatus || 'pending';
  const isRejected = status === 'rejected';

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshMsg('');
    try {
      const { data } = await api.get('/auth/me');
      if (onRefreshUser) onRefreshUser(data);
      if (data.verificationStatus === 'approved') {
        setRefreshMsg('🎉 Congratulations! Your account has been approved by the Admin.');
      } else {
        setRefreshMsg('Verification status is still pending review by the medical board.');
      }
    } catch {
      setRefreshMsg('Unable to refresh verification status at this time.');
    } finally {
      setRefreshing(false);
      setTimeout(() => setRefreshMsg(''), 4000);
    }
  };

  return (
    <div className="doc-status-page">
      <div className="doc-status-card">
        {/* Top Status Header */}
        <div className={`doc-status-banner ${isRejected ? 'banner-rejected' : 'banner-pending'}`}>
          <div className="doc-status-icon">
            {isRejected ? <XCircle size={32} /> : <Clock size={32} />}
          </div>
          <div>
            <span className="doc-status-tag">
              {isRejected ? 'Application Revision Required' : 'Application Under Administrative Review'}
            </span>
            <h2>
              {isRejected
                ? 'Your Medical Application Requires Re-Verification'
                : 'Welcome, Dr. ' + (user?.name || 'Doctor')}
            </h2>
            <p>
              {isRejected
                ? 'The CareFlow Medical Review Directorate was unable to verify your application with the provided credentials.'
                : 'Your doctor credentials have been submitted to the CareFlow Medical Verification Directorate.'}
            </p>
          </div>
        </div>

        {/* Rejection Note if applicable */}
        {isRejected && doctor.verificationNote && (
          <div className="doc-rejection-callout">
            <AlertTriangle size={18} />
            <div>
              <strong>Medical Reviewer Feedback:</strong>
              <p>{doctor.verificationNote}</p>
            </div>
          </div>
        )}

        {/* Email confirmation note */}
        <div className="doc-email-notice">
          <Mail size={18} />
          <div>
            <strong>Automated Notification Dispatched:</strong>
            <p>
              A confirmation email has been logged and sent to <u>{user?.email}</u>. You will also receive an automated email as soon as an Administrator approves your license.
            </p>
          </div>
        </div>

        {/* Application Summary Grid */}
        <div className="doc-dossier-grid">
          <div className="doc-dossier-card">
            <div className="doc-dossier-title">
              <GraduationCap size={18} className="icon-teal" />
              <h4>Section B — Medical Qualifications</h4>
            </div>
            <div className="doc-dossier-rows">
              <div>
                <span>Qualification:</span>
                <strong>{doctor.qualification || 'MBBS'}</strong>
              </div>
              <div>
                <span>Medical College:</span>
                <strong>{doctor.medicalCollege || 'Under review'}</strong>
              </div>
              <div>
                <span>Graduation Year:</span>
                <strong>{doctor.graduationYear || '—'}</strong>
              </div>
              <div>
                <span>Council Reg. Number:</span>
                <strong className="code-badge">{doctor.councilRegistrationNumber || 'Pending'}</strong>
              </div>
              <div>
                <span>Issuing Council:</span>
                <strong>{doctor.issuingCouncil || 'State Medical Council'}</strong>
              </div>
            </div>
          </div>

          <div className="doc-dossier-card">
            <div className="doc-dossier-title">
              <Stethoscope size={18} className="icon-blue" />
              <h4>Section C — Clinical Practice Details</h4>
            </div>
            <div className="doc-dossier-rows">
              <div>
                <span>Specialization:</span>
                <strong>{doctor.specialization || 'General Medicine'}</strong>
              </div>
              <div>
                <span>Experience:</span>
                <strong>{doctor.experience || 1} Years</strong>
              </div>
              <div>
                <span>Consultation Fee:</span>
                <strong>₹{doctor.consultationFee || 500}</strong>
              </div>
              <div>
                <span>Consultation Mode:</span>
                <strong style={{ textTransform: 'capitalize' }}>{doctor.consultationType || 'both'}</strong>
              </div>
              <div>
                <span>Current Hospital:</span>
                <strong>{doctor.currentHospital || 'Private Practice'}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Document Checklist */}
        <div className="doc-doc-checklist">
          <h4>
            <ShieldCheck size={18} className="icon-green" /> Submitted Verification Documents (Section E)
          </h4>
          <div className="doc-doc-grid">
            <div className="doc-doc-item">
              <CheckCircle size={16} className="icon-green" />
              <span>Medical Council Registration Certificate</span>
              <small>Submitted</small>
            </div>
            <div className="doc-doc-item">
              <CheckCircle size={16} className="icon-green" />
              <span>Medical Degree Certificate (MBBS / MD)</span>
              <small>Submitted</small>
            </div>
            <div className="doc-doc-item">
              <CheckCircle size={16} className="icon-green" />
              <span>Government Identity Verification Proof</span>
              <small>Submitted</small>
            </div>
          </div>
        </div>

        {refreshMsg && (
          <div className="doc-refresh-alert">
            <p>{refreshMsg}</p>
          </div>
        )}

        {/* Footer Actions */}
        <div className="doc-status-footer">
          <button className="doc-btn doc-btn-secondary" onClick={onLogout}>
            <LogOut size={16} /> Log out
          </button>
          <button className="doc-btn doc-btn-primary" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? 'spin-icon' : ''} />
            {refreshing ? 'Checking Board Approval...' : 'Check Approval Status'}
          </button>
        </div>
      </div>
    </div>
  );
}

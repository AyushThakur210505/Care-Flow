import { useState, useEffect, useCallback } from 'react';
import {
  FileText, Upload, Stethoscope, AlertTriangle, CheckCircle, Clock,
  Video, Pill, ClipboardList, RefreshCw, Trash2, Loader2, ShieldAlert, Sparkles
} from 'lucide-react';
import api from '../utils/api';
import './CareAddons.css';

const URGENCY_TONE = {
  low: 'urgency-low',
  moderate: 'urgency-moderate',
  high: 'urgency-high',
  emergency: 'urgency-emergency',
};

const REPORT_TYPES = [
  ['blood-test', 'Blood test'],
  ['x-ray', 'X-Ray'],
  ['mri-ct-scan', 'MRI / CT scan'],
  ['ecg-ekg', 'ECG / EKG'],
  ['ultrasound', 'Ultrasound'],
  ['prescription-photo', 'Prescription photo'],
  ['discharge-summary', 'Discharge summary'],
  ['vaccination-record', 'Vaccination record'],
  ['other', 'Other'],
];

const KIND_ICON = {
  appointment: CalendarMini,
  emergency: Video,
  report: FileText,
};

function CalendarMini({ size = 16 }) {
  return <ClipboardList size={size} />;
}

function MarkersTable({ markers }) {
  if (!markers?.length) return null;
  return (
    <div className="report-detail-block">
      <h4>Observed markers &amp; values</h4>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', marginTop: '6px' }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '1px solid rgba(148,163,184,0.25)' }}>
            <th style={{ padding: '4px 6px' }}>Parameter</th>
            <th style={{ padding: '4px 6px' }}>Value</th>
            <th style={{ padding: '4px 6px' }}>Reference</th>
            <th style={{ padding: '4px 6px' }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {markers.map((m, i) => (
            <tr key={i} style={{ borderBottom: '1px solid rgba(148,163,184,0.12)' }}>
              <td style={{ padding: '4px 6px' }}>{m.marker || m.parameter}</td>
              <td style={{ padding: '4px 6px' }}>{m.value}</td>
              <td style={{ padding: '4px 6px' }}>{m.normalRange || m.referenceRange || '-'}</td>
              <td style={{ padding: '4px 6px' }}>{m.status || 'observed'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function HealthRecordsPage() {
  const [record, setRecord] = useState(null);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [openReportId, setOpenReportId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recordRes, reportsRes] = await Promise.all([
        api.get('/records/my'),
        api.get('/reports'),
      ]);
      setRecord(recordRes.data || null);
      setReports(Array.isArray(reportsRes.data) ? reportsRes.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load your health record.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="page page-enter">
        <div className="empty-state surface">Loading your health record...</div>
      </div>
    );
  }

  const timeline = record?.timeline || [];

  return (
    <div className="page page-enter records-page">
      <div className="page-header-row">
        <div>
          <span className="eyebrow">Health record</span>
          <h2>Your complete medical timeline</h2>
          <p className="text-muted">
            Every appointment, emergency consultation, prescription and uploaded report in one chronological record.
          </p>
        </div>
        <button className="button button-primary" onClick={() => setUploadOpen(true)}>
          <Upload size={16} /> Upload a report
        </button>
      </div>

      {error && <div className="auth-error" style={{ margin: '14px 0' }}>{error}</div>}

      {record?.totals && (
        <div className="records-summary-strip">
          <div className="records-summary-item">
            <b>{record.totals.completedAppointments}</b>
            <span>Completed visits</span>
          </div>
          <div className="records-summary-item">
            <b>{record.totals.emergencyCalls}</b>
            <span>Emergency calls</span>
          </div>
          <div className="records-summary-item">
            <b>{record.totals.prescriptions}</b>
            <span>Prescriptions</span>
          </div>
          <div className="records-summary-item">
            <b>{record.totals.reports}</b>
            <span>Uploaded reports</span>
          </div>
          <div className={`records-summary-item ${record.totals.pendingDues > 0 ? 'records-summary-alert' : ''}`}>
            <b>{record.totals.pendingDues}</b>
            <span>Pending dues</span>
          </div>
        </div>
      )}

      {uploadOpen && (
        <ReportUploadForm
          onClose={() => setUploadOpen(false)}
          onUploaded={() => {
            setUploadOpen(false);
            load();
          }}
        />
      )}

      {/* ── Uploaded reports with AI analysis ─────────────────────────── */}
      <section className="surface records-section">
        <div className="section-heading">
          <div>
            <h3>Uploaded reports & AI analysis</h3>
            <p>
              Upload a lab report, scan or prescription photo. CareFlow reads it and returns a plain-language summary,
              precautions, and the specialist you should consult.
            </p>
          </div>
        </div>

        {reports.length === 0 ? (
          <div className="empty-state">No reports uploaded yet. Upload one to get an instant analysis.</div>
        ) : (
          <div className="report-card-list">
            {reports.map((report) => {
              const expanded = openReportId === String(report._id);
              return (
                <article className="report-card" key={report._id}>
                  <header className="report-card-head">
                    <div className="report-card-title">
                      <FileText size={17} />
                      <div>
                        <b>{report.title}</b>
                        <small>
                          {REPORT_TYPES.find(([v]) => v === report.reportType)?.[1] || report.reportType}
                          {report.labName ? ` · ${report.labName}` : ''}
                          {report.reportDate ? ` · ${report.reportDate}` : ''}
                        </small>
                      </div>
                    </div>
                    <div className="report-card-badges">
                      {report.urgency && (
                        <span className={`urgency-chip ${URGENCY_TONE[report.urgency] || ''}`}>
                          {report.urgency === 'emergency' || report.urgency === 'high'
                            ? <AlertTriangle size={12} />
                            : <CheckCircle size={12} />}
                          {report.urgency}
                        </span>
                      )}
                      {report.analysisSource === 'gemini' && (
                        <span className="analysis-source-chip"><Sparkles size={12} /> AI analysed</span>
                      )}
                      {report.analysisSource === 'rule-engine' && (
                        <span className="analysis-source-chip muted">Clinical summary</span>
                      )}
                    </div>
                  </header>

                  <div className="report-detail-block">
                    <h4>Report summary</h4>
                    <p className="report-card-summary">{report.aiSummary || 'Analysis pending.'}</p>
                  </div>

                  {report.recommendedSpecialty && (
                    <div className="report-card-specialist">
                      <Stethoscope size={15} />
                      <span>
                        Consult a <b>{report.recommendedSpecialty}</b>
                      </span>
                    </div>
                  )}

                  {report.abnormalMarkers?.length > 0 && (
                    <div className="report-marker-table">
                      <div className="report-marker-head">
                        <span>Marker</span>
                        <span>Your value</span>
                        <span>Normal range</span>
                        <span>Status</span>
                      </div>
                      {report.abnormalMarkers.map((m, idx) => (
                        <div className="report-marker-row" key={`${m.marker}-${idx}`}>
                          <span>{m.marker}</span>
                          <span>{m.value}</span>
                          <span>{m.normalRange || '—'}</span>
                          <span className={`marker-status marker-${m.status || 'unknown'}`}>{m.status || '—'}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    className="button button-soft button-sm"
                    onClick={() => setOpenReportId(expanded ? null : String(report._id))}
                  >
                    {expanded ? 'Hide details' : 'View findings, precautions & advice'}
                  </button>

                  {expanded && (
                    <div className="report-card-details">
                      <MarkersTable markers={report.abnormalMarkers} />
                      {report.aiFindings?.length > 0 && (
                        <div className="report-detail-block">
                          <h4>Key findings</h4>
                          <ul>
                            {report.aiFindings.map((f, i) => <li key={i}>{f}</li>)}
                          </ul>
                        </div>
                      )}
                      {report.aiPrecautions?.length > 0 && (
                        <div className="report-detail-block">
                          <h4>Precautions</h4>
                          <ul>
                            {report.aiPrecautions.map((p, i) => <li key={i}>{p}</li>)}
                          </ul>
                        </div>
                      )}
                      {report.aiAdvice && (
                        <div className="report-detail-block">
                          <h4>Recommended next steps</h4>
                          <p>{report.aiAdvice}</p>
                        </div>
                      )}
                      {report.file?.url && (
                        <a className="report-file-link" href={report.file.url} target="_blank" rel="noreferrer">
                          <FileText size={14} /> Open original uploaded file
                        </a>
                      )}
                      <p className="disclaimer-note">
                        <ShieldAlert size={13} /> This analysis is advisory only and is not a medical diagnosis.
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Chronological timeline ────────────────────────────────────── */}
      <section className="surface records-section" style={{ marginTop: '22px' }}>
        <div className="section-heading">
          <div>
            <h3>Consultation timeline</h3>
            <p>Appointments, emergency calls and reports ordered by date.</p>
          </div>
          <button className="button button-soft button-sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {timeline.length === 0 ? (
          <div className="empty-state">Nothing recorded yet.</div>
        ) : (
          <ol className="records-timeline">
            {timeline.map((item) => {
              const Icon = KIND_ICON[item.kind] || FileText;
              return (
                <li className={`timeline-item timeline-${item.kind}`} key={`${item.kind}-${item.id}`}>
                  <span className="timeline-dot">
                    <Icon size={15} />
                  </span>
                  <div className="timeline-body">
                    <div className="timeline-title-row">
                      <b>{item.title}</b>
                      <span className="timeline-date">
                        {new Date(item.date).toLocaleDateString('en-IN', {
                          day: '2-digit', month: 'short', year: 'numeric',
                        })}
                      </span>
                    </div>
                    <small>{item.subtitle}</small>

                    {item.kind === 'appointment' && item.details?.medicines?.length > 0 && (
                      <div className="timeline-medicines">
                        <Pill size={13} />
                        {item.details.medicines.map((m, i) => (
                          <span key={i}>{m.name} {m.dosage} · {m.duration}d</span>
                        ))}
                      </div>
                    )}

                    {item.kind === 'emergency' && (
                      <div className="timeline-emergency-meta">
                        {item.details?.connectedDuration > 0 && (
                          <span><Clock size={12} /> {Math.floor(item.details.connectedDuration / 60)}m {item.details.connectedDuration % 60}s connected</span>
                        )}
                        {item.details?.triageUrgency && (
                          <span className={`urgency-chip ${URGENCY_TONE[item.details.triageUrgency]}`}>{item.details.triageUrgency}</span>
                        )}
                        {item.details?.prescription?.issuedAt && (
                          <span><ClipboardList size={12} /> Prescription issued</span>
                        )}
                        {item.details?.feeWaived && <span><CheckCircle size={12} /> Fee waived</span>}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

function ReportUploadForm({ onClose, onUploaded }) {
  const [title, setTitle] = useState('');
  const [reportType, setReportType] = useState('blood-test');
  const [reportDate, setReportDate] = useState('');
  const [labName, setLabName] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!title.trim()) return setError('Please give the report a title.');
    if (!file) return setError('Please choose a report file (JPEG, PNG or PDF).');

    setBusy(true);
    try {
      const form = new FormData();
      form.append('reportFile', file);
      form.append('title', title.trim());
      form.append('reportType', reportType);
      if (reportDate) form.append('reportDate', reportDate);
      if (labName) form.append('labName', labName.trim());
      if (notes) form.append('notes', notes.trim());

      const { data } = await api.post('/reports', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 90000,
      });
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Upload failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="report-analysis-result surface">
        <div className="result-head">
          <CheckCircle size={22} color="#10b981" />
          <div>
            <b>{result.title}</b>
            <small>
              {result.aiAvailable ? 'Analysed by Gemini AI' : 'CareFlow Clinical Summary'}
            </small>
          </div>
        </div>

        <div className="report-detail-block">
          <h4>Report summary</h4>
          <p className="report-card-summary">{result.aiSummary}</p>
        </div>

        {result.recommendedSpecialty && (
          <div className="report-card-specialist">
            <Stethoscope size={15} />
            <span>Consult a <b>{result.recommendedSpecialty}</b></span>
            {result.urgency && (
              <span className={`urgency-chip ${URGENCY_TONE[result.urgency]}`}>{result.urgency}</span>
            )}
          </div>
        )}

        <MarkersTable markers={result.abnormalMarkers} />

        {result.aiFindings?.length > 0 && (
          <div className="report-detail-block">
            <h4>Key findings</h4>
            <ul>
              {result.aiFindings.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          </div>
        )}

        {result.aiPrecautions?.length > 0 && (
          <div className="report-detail-block">
            <h4>Precautions</h4>
            <ul>
              {result.aiPrecautions.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          </div>
        )}

        {result.aiAdvice && (
          <div className="report-detail-block">
            <h4>Recommended next steps</h4>
            <p>{result.aiAdvice}</p>
          </div>
        )}

        <p className="disclaimer-note">
          <ShieldAlert size={13} /> {result.disclaimer}
        </p>

        <div className="summary-buttons-row">
          <button className="button button-primary" onClick={onUploaded}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <form className="report-upload-form surface" onSubmit={handleSubmit}>
      <div className="upload-form-head">
        <h3>Upload a medical report</h3>
        <button type="button" className="button button-soft button-sm" onClick={onClose}>Close</button>
      </div>

      <label>
        Report title *
        <input
          className="form-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. CBC blood test - October 2026"
          maxLength={160}
        />
      </label>

      <div className="upload-form-row">
        <label>
          Report type
          <select className="form-input" value={reportType} onChange={(e) => setReportType(e.target.value)}>
            {REPORT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>
          Report date
          <input className="form-input" type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} />
        </label>
        <label>
          Lab / hospital
          <input className="form-input" value={labName} onChange={(e) => setLabName(e.target.value)} placeholder="Optional" />
        </label>
      </div>

      <label>
        Report file * (JPEG, PNG or PDF, max 8 MB)
        <input
          className="form-input"
          type="file"
          accept="image/jpeg,image/png,application/pdf,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </label>

      <label>
        Anything you want the analysis to consider
        <textarea
          className="form-input"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. I have been dizzy for 3 days and my father has diabetes"
          maxLength={1000}
        />
      </label>

      {error && <div className="auth-error">{error}</div>}

      <button type="submit" className="button button-primary button-wide" disabled={busy}>
        {busy ? (
          <>
            <Loader2 size={16} className="spin" /> Analysing report...
          </>
        ) : (
          <>
            <Upload size={16} /> Upload & analyse
          </>
        )}
      </button>

    </form>
  );
}

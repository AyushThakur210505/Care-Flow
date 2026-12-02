import MedicalReport from '../models/MedicalReport.js';
import Doctor from '../models/Doctor.js';
import { uploadReportFile, analyzeWithGemini, localReportTriage, extractReadableTextFromBuffer } from '../utils/reportAnalysis.js';
import { sendReportAnalysisEmail } from '../utils/emailService.js';

// @desc    Upload a medical report and get AI analysis
// @route   POST /api/reports
// @access  Private/Patient
export const uploadMedicalReport = async (req, res) => {
  try {
    const { title, reportType, reportDate, labName, notes } = req.body;

    if (!title?.trim()) {
      return res.status(400).json({ message: 'A report title is required.' });
    }

    const stored = await uploadReportFile(req);

    const report = await MedicalReport.create({
      patientId: req.user._id,
      title: title.trim().slice(0, 160),
      reportType: reportType || 'other',
      reportDate: reportDate || '',
      labName: (labName || '').trim().slice(0, 120),
      notes: (notes || '').trim().slice(0, 1000),
      file: {
        url: stored.url,
        publicId: stored.publicId,
        originalName: stored.originalName,
        mimetype: stored.mimetype,
      },
      analysisStatus: 'analyzing',
    });

    // ── Analysis: Gemini (reads images/PDFs) -> deterministic rule engine ──
    let analysis = null;
    let source = '';

    try {
      analysis = await analyzeWithGemini({
        base64: stored.base64,
        mimetype: stored.mimetype,
        notes: report.notes,
      });
      if (analysis) source = 'gemini';
    } catch (err) {
      console.warn('Gemini analysis unavailable:', err.message);
    }

    if (!analysis) {
      // Extract any readable text from PDFs/text files plus report metadata
      const extractedText = extractReadableTextFromBuffer(stored.buffer, stored.mimetype);
      source = 'rule-engine';
      analysis = localReportTriage(
        `${report.title} ${report.reportType} ${report.labName} ${report.notes} ${stored.originalName} ${extractedText}`,
        {
          title: report.title,
          reportType: report.reportType,
          labName: report.labName,
          reportDate: report.reportDate,
          notes: report.notes,
          originalName: stored.originalName,
        }
      );
    }

    report.analysisStatus = 'completed';
    report.analysisSource = source;
    report.aiSummary = (analysis.summary || '').slice(0, 2000);
    report.aiFindings = analysis.findings || [];
    report.aiPrecautions = analysis.precautions || [];
    report.aiAdvice = (analysis.advice || '').slice(0, 1500);
    report.recommendedSpecialty = (analysis.recommendedSpecialty || 'General Physician').slice(0, 90);
    report.urgency = analysis.urgency || 'moderate';
    report.abnormalMarkers = analysis.abnormalMarkers || [];
    report.analyzedAt = new Date();
    await report.save();

    // Base64 payload is never needed after analysis - keep the DB lean
    await MedicalReport.updateOne(
      { _id: report._id },
      { $unset: { 'file.dataBase64': 1 } }
    );

    sendReportAnalysisEmail({
      patientName: req.user.name || 'Patient',
      patientEmail: req.user.email,
      reportTitle: report.title,
      summary: report.aiSummary,
      recommendedSpecialty: report.recommendedSpecialty,
      urgency: report.urgency,
    }).catch((err) => console.error('Report analysis email error:', err.message));

    const payload = report.toObject();
    delete payload.file?.dataBase64;

    res.status(201).json({
      ...payload,
      aiAvailable: source === 'gemini',
      disclaimer:
        'This analysis is advisory only and is not a medical diagnosis. Confirm all findings with a qualified doctor.',
    });
  } catch (error) {
    console.error('Report upload error:', error.message);
    res.status(error.status || 500).json({ message: error.message });
  }
};

// @desc    List the patient's uploaded reports
// @route   GET /api/reports
// @access  Private/Patient
export const getMyReports = async (req, res) => {
  try {
    const reports = await MedicalReport.find({ patientId: req.user._id })
      .sort({ createdAt: -1 })
      .select('-file.dataBase64')
      .lean();

    res.json(reports);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get one report with its full analysis
// @route   GET /api/reports/:id
// @access  Private
export const getReport = async (req, res) => {
  try {
    const report = await MedicalReport.findById(req.params.id).select('-file.dataBase64');
    if (!report) return res.status(404).json({ message: 'Report not found.' });

    const isOwner = String(report.patientId) === String(req.user._id);
    if (!isOwner) {
      // A doctor who this report was shared with may view it
      if (req.user.role !== 'doctor') return res.status(403).json({ message: 'Not authorised.' });
      const doctor = await Doctor.findOne({ userId: req.user._id }).select('_id');
      if (!doctor || String(report.sharedWithDoctorId) !== String(doctor._id)) {
        return res.status(403).json({ message: 'Not authorised.' });
      }
    }

    res.json(report);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Re-run analysis for a stored report (e.g. after adding a Gemini key)
// @route   POST /api/reports/:id/analyze
// @access  Private/Patient
export const reanalyzeReport = async (req, res) => {
  try {
    const report = await MedicalReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found.' });
    if (String(report.patientId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not authorised.' });
    }

    report.analysisStatus = 'analyzing';
    await report.save();

    let analysis = null;
    let source = '';

    try {
      analysis = await analyzeWithGemini({
        base64: await fetchFileAsBase64(report.file.url),
        mimetype: report.file.mimetype,
        notes: report.notes,
      });
      if (analysis) source = 'gemini';
    } catch (err) {
      console.warn('Re-analysis unavailable:', err.message);
    }

    if (!analysis) {
      source = 'rule-engine';
      analysis = localReportTriage(
        `${report.title} ${report.reportType} ${report.labName} ${report.notes} ${report.file.originalName}`,
        {
          title: report.title,
          reportType: report.reportType,
          labName: report.labName,
          reportDate: report.reportDate,
          notes: report.notes,
          originalName: report.file.originalName,
        }
      );
    }

    report.analysisStatus = 'completed';
    report.analysisSource = source;
    report.aiSummary = (analysis.summary || '').slice(0, 2000);
    report.aiFindings = analysis.findings || [];
    report.aiPrecautions = analysis.precautions || [];
    report.aiAdvice = (analysis.advice || '').slice(0, 1500);
    report.recommendedSpecialty = (analysis.recommendedSpecialty || 'General Physician').slice(0, 90);
    report.urgency = analysis.urgency || 'moderate';
    report.abnormalMarkers = analysis.abnormalMarkers || [];
    report.analyzedAt = new Date();
    await report.save();

    res.json({
      ...report.toObject(),
      aiAvailable: source === 'gemini',
      disclaimer: 'This AI analysis is advisory only and is not a medical diagnosis.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete a stored report
// @route   DELETE /api/reports/:id
// @access  Private/Patient
export const deleteReport = async (req, res) => {
  try {
    const report = await MedicalReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found.' });
    if (String(report.patientId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not authorised.' });
    }

    if (report.file?.publicId) {
      try {
        await cloudinaryDelete(report.file.publicId);
      } catch {
        /* local file or cloudinary not configured */
      }
    }

    await report.deleteOne();
    res.json({ success: true, message: 'Report deleted.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

async function fetchFileAsBase64(url) {
  if (!url) return '';

  if (url.startsWith('/uploads/')) {
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const dir = process.env.VERCEL ? path.join(os.tmpdir(), 'uploads') : path.resolve('uploads');
    const local = path.join(dir, path.basename(url));
    if (fs.existsSync(local)) return fs.readFileSync(local).toString('base64');
    return '';
  }

  try {
    const response = await fetch(url);
    if (!response.ok) return '';
    const buffer = await response.arrayBuffer();
    return Buffer.from(buffer).toString('base64');
  } catch {
    return '';
  }
}

async function cloudinaryDelete(publicId) {
  const cloudinary = (await import('../config/cloudinary.js')).default;
  await cloudinary.uploader.destroy(publicId);
}

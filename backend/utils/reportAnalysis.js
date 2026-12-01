import fs from 'fs';
import os from 'os';
import path from 'path';

// ---------------------------------------------------------------------------
// File helpers — expect req.file.buffer (multer memoryStorage)
// ---------------------------------------------------------------------------

const uploadDirectory = process.env.VERCEL
  ? path.join(os.tmpdir(), 'uploads')
  : path.resolve('uploads');
try {
  fs.mkdirSync(uploadDirectory, { recursive: true });
} catch (err) {
  console.warn('Could not create report upload directory:', err.message);
}

/**
 * Store the uploaded report and return its location plus the base64 payload
 * needed for AI analysis.
 */
export const uploadReportFile = async (req) => {
  const file = req.file;
  if (!file) {
    const err = new Error('A report file is required (JPEG, PNG or PDF).');
    err.status = 400;
    throw err;
  }

  const buffer = file.buffer || fs.readFileSync(file.path);

  const extension = path.extname(file.originalname).toLowerCase() || '.png';
  const filename = `report-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;
  const destination = path.join(uploadDirectory, filename);

  fs.writeFileSync(destination, buffer);

  return {
    url: `/uploads/${filename}`,
    publicId: '',
    originalName: file.originalname,
    mimetype: file.mimetype,
    base64: buffer.toString('base64'),
  };
};

// ---------------------------------------------------------------------------
// Deterministic report triage (works with no AI key at all)
// ---------------------------------------------------------------------------

const REPORT_KEYWORDS = [
  {
    specialty: 'Cardiologist',
    keywords: ['cholesterol', 'ldl', 'hdl', 'triglyceride', 'ecg', 'ekg', 'echocardiogram', 'bp', 'blood pressure', 'hypertension', 'cardiac', 'troponin', 'ckt', 'ck-mb', 'heart'],
    summary: 'This report contains cardiac and cardiovascular markers that should be reviewed by a cardiologist.',
    precautions: [
      'Reduce salt, deep-fried food and packaged snacks.',
      'Avoid strenuous exertion until the cardiologist reviews these values.',
      'Monitor blood pressure at home twice daily and record the readings.',
      'Do not stop any existing cardiac medication without medical advice.',
    ],
    urgency: 'high',
  },
  {
    specialty: 'Endocrinologist / Diabetologist',
    keywords: ['hba1c', 'fasting blood sugar', 'fbs', 'postprandial', 'ppbs', 'glucose', 'diabetes', 'insulin', 'homa', 'tsh', 'thyroid', 't3', 't4'],
    summary: 'Glucose or thyroid metabolism values are present in this report and require an endocrine review.',
    precautions: [
      'Avoid refined sugar, white bread and sweetened beverages.',
      'Continue regular meals; do not skip meals if you take diabetes medication.',
      'Keep a log of fasting and post-meal readings for the consultation.',
      'Carry previous HbA1c reports for comparison.',
    ],
    urgency: 'moderate',
  },
  {
    specialty: 'Nephrologist',
    keywords: ['creatinine', 'urea', 'bun', 'kidney', 'renal', 'uric acid', 'gfr', 'microalbumin', 'protein in urine'],
    summary: 'Kidney function markers appear in this report and need a nephrology assessment.',
    precautions: [
      'Stay well hydrated unless a doctor has restricted your fluids.',
      'Avoid NSAID painkillers (ibuprofen, diclofenac) which stress the kidneys.',
      'Reduce protein supplements and high-salt food until reviewed.',
      'Repeat renal function tests as advised before the consultation.',
    ],
    urgency: 'high',
  },
  {
    specialty: 'Pulmonologist',
    keywords: ['x-ray chest', 'cbct', 'spirometry', 'fev1', 'fvc', 'oxygen saturation', 'spo2', 'chest xray', 'tb', 'asthma', 'copd', 'lung'],
    summary: 'This is a respiratory or chest imaging report that should be interpreted by a pulmonologist.',
    precautions: [
      'Avoid smoking, incense, dust and strong chemical fumes.',
      'Rest and avoid heavy physical activity until reviewed.',
      'Seek urgent care immediately if breathlessness worsens or SpO2 drops below 92%.',
      'Keep the original imaging films or DICOM files for the specialist.',
    ],
    urgency: 'high',
  },
  {
    specialty: 'Gastroenterologist',
    keywords: ['liver', 'sgpt', 'alt', 'sgot', 'ast', 'bilirubin', 'alkaline phosphatase', 'ggt', 'helicobacter', 'endoscopy', 'colonoscopy', 'stool'],
    summary: 'Liver, gastrointestinal or endoscopy findings are present and require a gastroenterology review.',
    precautions: [
      'Avoid alcohol completely until the report is reviewed.',
      'Avoid raw or street food and unboiled water.',
      'Do not take painkillers on an empty stomach.',
      'Eat light, home-cooked meals and note any trigger foods.',
    ],
    urgency: 'moderate',
  },
  {
    specialty: 'Haematologist',
    keywords: ['hemoglobin', 'haemoglobin', 'hgb', 'cbc', 'complete blood count', 'platelet', 'wbc', 'tc', 'differential', 'esr', 'anemia', 'iron', 'ferritin', 'b12', 'vitamin d'],
    summary: 'A blood count or nutritional panel is present and should be reviewed by a haematologist or general physician.',
    precautions: [
      'Include iron-rich food (greens, dates, jaggery) and vitamin C for absorption.',
      'Do not start iron or B12 supplements without a confirmed deficiency.',
      'Report any unusual bruising, bleeding gums or extreme fatigue promptly.',
      'Repeat the panel after 4-6 weeks if advised.',
    ],
    urgency: 'moderate',
  },
  {
    specialty: 'Orthopedic Surgeon',
    keywords: ['xray knee', 'xray spine', 'mri knee', 'mri spine', 'fracture', 'disc', 'vertebra', 'osteoarthritis', 'bone density', 'dxa', 'calcium', 'vitamin d3'],
    summary: 'Musculoskeletal imaging or bone density values are present and need an orthopedic review.',
    precautions: [
      'Avoid heavy lifting, squatting or sudden twisting movements.',
      'Apply ice for 15 minutes if there is swelling or acute pain.',
      'Maintain ergonomic posture and use a firm chair with back support.',
      'Do not self-prescribe steroids or painkillers.',
    ],
    urgency: 'moderate',
  },
  {
    specialty: 'Oncologist',
    keywords: ['biopsy', 'histopathology', 'tumor', 'tumour', 'carcinoma', 'malignant', 'lesion', 'mass', 'nodule', 'ca 125', 'psa', 'afp', 'pet ct'],
    summary: 'This report contains tumour markers, biopsy or lesion findings that require prompt oncology review.',
    precautions: [
      'Arrange the oncology consultation as early as possible - do not delay.',
      'Carry all prior scans, biopsy blocks and slides to the appointment.',
      'Do not massage or press any detected lump or swelling.',
      'Avoid unverified alternative treatments in place of clinical care.',
    ],
    urgency: 'high',
  },
];

function localReportTriage(text) {
  const normalized = (text || '').toLowerCase();

  for (const entry of REPORT_KEYWORDS) {
    const hits = entry.keywords.filter((k) => normalized.includes(k));
    if (hits.length >= 2 || (hits.length === 1 && entry.keywords.length <= 3)) {
      return {
        summary: entry.summary,
        findings: hits.map((h) => `Report mentions "${h}" — clinical interpretation required.`),
        precautions: entry.precautions,
        advice: `Consult a ${entry.specialty}. Bring the original report and any previous reports of the same test for comparison.`,
        recommendedSpecialty: entry.specialty,
        urgency: entry.urgency,
        abnormalMarkers: [],
      };
    }
  }

  return {
    summary: 'The report was stored successfully. Automatic keyword analysis could not identify a specific test panel, so a physician should read the values directly.',
    findings: ['No recognised test panel keywords were detected in the uploaded file.'],
    precautions: [
      'Keep the original report and all previous reports together.',
      'Note any symptoms you currently have and when they started.',
      'Avoid starting any new medication based only on this report.',
      'Seek emergency care immediately for severe pain, breathlessness, bleeding or fainting.',
    ],
    advice: 'Book a General Physician consultation. The physician will read the values and refer you to the correct super-specialist.',
    recommendedSpecialty: 'General Physician',
    urgency: 'moderate',
    abnormalMarkers: [],
  };
}

// ---------------------------------------------------------------------------
// AI report analysis (Gemini first — it is the only tier that reads images/PDFs)
// ---------------------------------------------------------------------------

const REPORT_PROMPT = `You are a senior medical consultant analysing a patient's uploaded medical report for the CareFlow healthcare platform.

Read the report in the attached file and respond ONLY with valid JSON (no markdown fences) using exactly these keys:
{
  "summary": "3-4 sentence plain-language explanation of what this report shows",
  "findings": ["each important finding, one per string"],
  "abnormalMarkers": [{"marker":"HbA1c","value":"8.2%","normalRange":"< 5.7%","status":"abnormal"}],
  "precautions": ["practical precaution 1","precaution 2","precaution 3","precaution 4"],
  "advice": "Clear next steps, red-flag symptoms to watch for, and whether this needs urgent attention",
  "recommendedSpecialty": "Exact specialist the patient should consult (Cardiologist, Endocrinologist / Diabetologist, Nephrologist, Pulmonologist, Gastroenterologist, Haematologist, Orthopedic Surgeon, Oncologist, Neurologist, Dermatologist, ENT Specialist, General Physician)",
  "urgency": "low" | "moderate" | "high" | "emergency"
}
If the file is unreadable or contains no clinical data, return summary explaining that and set recommendedSpecialty to "General Physician".`;

async function analyzeWithGemini({ base64, mimetype, notes }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey.startsWith('your_')) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.AI_ANALYSIS_TIMEOUT_MS || 30000));

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    const parts = [{ text: REPORT_PROMPT }];

    if (notes?.trim()) {
      parts.push({ text: `Patient's own note about this report: ${notes.trim().slice(0, 800)}` });
    }

    if (base64) {
      parts.push({ inlineData: { mimeType: mimetype || 'application/pdf', data: base64 } });
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      console.warn(`Gemini report analysis (${model}) returned status ${response.status}${errBody ? `: ${errBody.slice(0, 200)}` : ''}`);
      return null;
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;

    let cleaned = text.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    }

    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed.summary !== 'string' || !parsed.recommendedSpecialty) return null;

    return {
      ...parsed,
      precautions: Array.isArray(parsed.precautions) ? parsed.precautions.slice(0, 8) : [],
      findings: Array.isArray(parsed.findings) ? parsed.findings.slice(0, 12) : [],
      abnormalMarkers: Array.isArray(parsed.abnormalMarkers)
        ? parsed.abnormalMarkers.slice(0, 20).map((m) => ({
          marker: String(m?.marker || '').slice(0, 80),
          value: String(m?.value || '').slice(0, 80),
          normalRange: String(m?.normalRange || '').slice(0, 80),
          status: ['normal', 'borderline', 'abnormal', 'critical', ''].includes(m?.status) ? m.status : '',
        }))
        : [],
      urgency: ['low', 'moderate', 'high', 'emergency'].includes(parsed.urgency) ? parsed.urgency : 'moderate',
    };
  } catch (err) {
    console.error('Gemini report analysis error:', err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export { analyzeWithGemini, localReportTriage };

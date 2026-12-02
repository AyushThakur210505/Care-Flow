import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';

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
    buffer,
    base64: buffer.toString('base64'),
  };
};

// ---------------------------------------------------------------------------
// Lightweight PDF text extraction (for digital PDFs when AI vision is offline)
// ---------------------------------------------------------------------------

export function extractReadableTextFromBuffer(buffer, mimetype = '') {
  if (!buffer || !Buffer.isBuffer(buffer)) return '';
  if (!String(mimetype).includes('pdf') && !String(mimetype).startsWith('text/')) {
    return '';
  }
  if (String(mimetype).startsWith('text/')) {
    return buffer.toString('utf8').slice(0, 6000);
  }

  const raw = buffer.toString('latin1');
  const chunks = [];

  const collectTextOperators = (source) => {
    // Match PDF literal strings inside (...) before Tj / TJ / '
    const matches = source.matchAll(/\(([^()\\]{2,200})\)/g);
    for (const m of matches) {
      const cleaned = m[1].replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
      if (cleaned.length >= 2 && /[a-zA-Z0-9]/.test(cleaned)) {
        chunks.push(cleaned);
      }
    }
  };

  collectTextOperators(raw);

  // Decompress FlateDecode PDF streams
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(raw)) !== null && chunks.join(' ').length < 6000) {
    try {
      const compressed = Buffer.from(match[1], 'latin1');
      const inflated = zlib.inflateSync(compressed).toString('latin1');
      collectTextOperators(inflated);
    } catch {
      /* non-flate or partial stream */
    }
  }

  return chunks.join(' ').replace(/\s+/g, ' ').trim().slice(0, 6000);
}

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

const REPORT_TYPE_FALLBACKS = {
  'blood-test': {
    label: 'Blood Test / Laboratory Panel',
    specialty: 'General Physician',
    summaryPrefix: 'This uploaded Blood Test / Laboratory Panel summarizes your blood markers and clinical values.',
    precautions: [
      'Carry this lab report alongside previous blood test results for trend comparison.',
      'Stay well-hydrated and follow any fasting instructions before repeat testing.',
      'Do not start supplements or medications without a doctor reviewing the exact values.',
      'Seek prompt medical attention if you feel severe dizziness, weakness, or fever.',
    ],
  },
  'x-ray': {
    label: 'X-Ray Imaging Report',
    specialty: 'Orthopedic Surgeon',
    summaryPrefix: 'This uploaded X-Ray Imaging Report captures radiographic findings for bone, joint, or chest evaluation.',
    precautions: [
      'Keep the original X-ray film or digital DICOM copy ready for the specialist.',
      'Avoid putting weight or strain on any injured or painful area until reviewed.',
      'Seek urgent care if pain worsens suddenly or breathing becomes difficult.',
      'Do not self-medicate with strong painkillers without medical advice.',
    ],
  },
  'mri-ct-scan': {
    label: 'MRI / CT Scan Report',
    specialty: 'Neurologist',
    summaryPrefix: 'This uploaded MRI / CT Scan Report provides detailed cross-sectional imaging findings for specialist review.',
    precautions: [
      'Bring the original scan CD/images along with the written radiologist impression.',
      'Avoid strenuous physical activity until your specialist reviews the scan impressions.',
      'Seek urgent care immediately for sudden severe headache, weakness, or numbness.',
      'Share prior scan reports so the doctor can compare changes over time.',
    ],
  },
  'ecg-ekg': {
    label: 'ECG / EKG Cardiac Report',
    specialty: 'Cardiologist',
    summaryPrefix: 'This uploaded ECG / EKG Report records your heart electrical rhythm and rate pattern.',
    precautions: [
      'Rest and avoid heavy physical exertion until a physician reviews the ECG tracing.',
      'Seek emergency care immediately if you experience chest pain, sweating, or breathlessness.',
      'Monitor blood pressure and pulse and keep a written log for your doctor.',
      'Do not stop any prescribed heart or blood pressure medicines on your own.',
    ],
  },
  ultrasound: {
    label: 'Ultrasound Report',
    specialty: 'Gastroenterologist',
    summaryPrefix: 'This uploaded Ultrasound Report evaluates internal organ structure and sonographic impressions.',
    precautions: [
      'Eat light, easily digestible meals and avoid alcohol until the doctor reviews the scan.',
      'Keep previous ultrasound or blood reports available for comparison.',
      'Seek urgent medical care if you develop severe abdominal pain, persistent vomiting, or fever.',
      'Follow any hydration or fasting guidance if a repeat scan is scheduled.',
    ],
  },
  'prescription-photo': {
    label: 'Prescription Document',
    specialty: 'General Physician',
    summaryPrefix: 'This uploaded Prescription Document records prescribed medicines, dosages, and treatment instructions.',
    precautions: [
      'Follow the exact dosage timing and duration written on the prescription.',
      'Complete prescribed antibiotic or treatment courses unless advised otherwise by a doctor.',
      'Inform your doctor of any drug allergies or side effects immediately.',
      'Avoid combining with over-the-counter medicines without checking interactions.',
    ],
  },
  'discharge-summary': {
    label: 'Hospital Discharge Summary',
    specialty: 'General Physician',
    summaryPrefix: 'This uploaded Hospital Discharge Summary outlines your inpatient diagnosis, procedures, and follow-up plan.',
    precautions: [
      'Follow all post-discharge medications, wound care, and dietary instructions strictly.',
      'Attend your scheduled follow-up visit and bring this discharge summary.',
      'Watch for warning signs listed in the discharge notes such as fever or worsening pain.',
      'Keep emergency contact numbers handy during the recovery period.',
    ],
  },
  'vaccination-record': {
    label: 'Vaccination Record',
    specialty: 'General Physician',
    summaryPrefix: 'This uploaded Vaccination Record documents your administered immunizations and booster dates.',
    precautions: [
      'Keep this vaccination record stored safely for future booster tracking.',
      'Verify upcoming due dates for follow-up doses with your physician.',
      'Report any persistent post-vaccination fever or swelling to a doctor.',
      'Share this record before new clinical visits or travel clearances.',
    ],
  },
};

function extractLabMarkersFromText(text) {
  if (!text) return [];

  const patterns = [
    {
      name: 'Total Cholesterol',
      regex: /(?:total\s*)?choles?terol(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,3}(?:\.[0-9]+)?)/i,
      normal: '< 200 mg/dL',
      assess: (v) =>
        v >= 240
          ? { status: 'abnormal', issue: `high total cholesterol (${v} mg/dL)` }
          : v >= 200
            ? { status: 'borderline', issue: `borderline high total cholesterol (${v} mg/dL)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'LDL Cholesterol',
      regex: /\bldl(?:\s*choles?terol)?(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,3}(?:\.[0-9]+)?)/i,
      normal: '< 100 mg/dL',
      assess: (v) =>
        v >= 160
          ? { status: 'abnormal', issue: `high LDL bad cholesterol (${v} mg/dL)` }
          : v >= 130
            ? { status: 'borderline', issue: `borderline high LDL cholesterol (${v} mg/dL)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'HDL Cholesterol',
      regex: /\bhdl(?:\s*choles?terol)?(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,3}(?:\.[0-9]+)?)/i,
      normal: '> 40 mg/dL',
      assess: (v) =>
        v < 40
          ? { status: 'abnormal', issue: `low HDL good cholesterol (${v} mg/dL)` }
          : { status: 'normal', issue: '' },
    },
    {
      name: 'Triglycerides',
      regex: /triglycerides?(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,4}(?:\.[0-9]+)?)/i,
      normal: '< 150 mg/dL',
      assess: (v) =>
        v >= 200
          ? { status: 'abnormal', issue: `high triglycerides (${v} mg/dL)` }
          : v >= 150
            ? { status: 'borderline', issue: `borderline high triglycerides (${v} mg/dL)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'HbA1c',
      regex: /\bhb\s*a1c\b(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,2}(?:\.[0-9]+)?)\s*%?/i,
      normal: '< 5.7%',
      assess: (v) =>
        v >= 6.5
          ? { status: 'abnormal', issue: `high HbA1c / diabetes-range blood sugar (${v}%)` }
          : v >= 5.7
            ? { status: 'borderline', issue: `borderline high HbA1c / prediabetes range (${v}%)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'Fasting Blood Sugar',
      regex: /(?:fasting\s*(?:blood\s*)?(?:glucose|sugar)|fbs)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,3}(?:\.[0-9]+)?)/i,
      normal: '70 - 99 mg/dL',
      assess: (v) =>
        v >= 126
          ? { status: 'abnormal', issue: `high fasting blood sugar (${v} mg/dL)` }
          : v >= 100
            ? { status: 'borderline', issue: `borderline high fasting blood sugar (${v} mg/dL)` }
            : v < 70
              ? { status: 'abnormal', issue: `low fasting blood sugar (${v} mg/dL)` }
              : { status: 'normal', issue: '' },
    },
    {
      name: 'Postprandial Blood Sugar',
      regex: /(?:post\s*prandial\s*(?:blood\s*)?(?:glucose|sugar)|ppbs|pp\s*(?:blood\s*)?sugar)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,3}(?:\.[0-9]+)?)/i,
      normal: '< 140 mg/dL',
      assess: (v) =>
        v >= 200
          ? { status: 'abnormal', issue: `high post-meal blood sugar (${v} mg/dL)` }
          : v >= 140
            ? { status: 'borderline', issue: `elevated post-meal blood sugar (${v} mg/dL)` }
            : v < 70
              ? { status: 'abnormal', issue: `low post-meal blood sugar (${v} mg/dL)` }
              : { status: 'normal', issue: '' },
    },
    {
      name: 'Random Blood Sugar',
      regex: /(?:random\s*(?:blood\s*)?(?:glucose|sugar)|\brbs\b)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,3}(?:\.[0-9]+)?)/i,
      normal: '70 - 140 mg/dL',
      assess: (v) =>
        v >= 200
          ? { status: 'abnormal', issue: `high random blood sugar (${v} mg/dL)` }
          : v >= 140
            ? { status: 'borderline', issue: `elevated random blood sugar (${v} mg/dL)` }
            : v < 70
              ? { status: 'abnormal', issue: `low blood sugar (${v} mg/dL)` }
              : { status: 'normal', issue: '' },
    },
    {
      name: 'Blood Sugar / Glucose',
      skipIfSeen: ['Fasting Blood Sugar', 'Postprandial Blood Sugar', 'Random Blood Sugar'],
      regex: /(?:blood\s*sugar|blood\s*glucose|\bsugar\b|\bglucose\b)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,3}(?:\.[0-9]+)?)/i,
      normal: '70 - 140 mg/dL',
      assess: (v) =>
        v >= 200
          ? { status: 'abnormal', issue: `high blood sugar (${v} mg/dL)` }
          : v >= 140
            ? { status: 'borderline', issue: `elevated blood sugar (${v} mg/dL)` }
            : v < 70
              ? { status: 'abnormal', issue: `low blood sugar (${v} mg/dL)` }
              : { status: 'normal', issue: '' },
    },
    {
      name: 'Hemoglobin',
      regex: /(?:h(?:a)?emoglobin|\bhgb\b)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,2}(?:\.[0-9]+)?)/i,
      normal: '12.0 - 17.5 g/dL',
      assess: (v) =>
        v < 11.5
          ? { status: 'abnormal', issue: `low hemoglobin / anemia (${v} g/dL)` }
          : v > 18
            ? { status: 'abnormal', issue: `high hemoglobin (${v} g/dL)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'WBC',
      regex: /(?:wbc|total\s*leukocyte\s*count|tlc)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{3,6}(?:,[0-9]{3})?(?:\.[0-9]+)?)/i,
      normal: '4,000 - 11,000 /uL',
      assess: (v) =>
        v > 11000
          ? { status: 'abnormal', issue: `high WBC count (${v} /uL)` }
          : v < 4000
            ? { status: 'abnormal', issue: `low WBC count (${v} /uL)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'Platelets',
      regex: /platelets?(?:\s*count)?(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,3}(?:[.,][0-9]{1,3})+|[0-9]{5,6})/i,
      normal: '1.5 - 4.5 lakh / 150k - 450k',
      assess: (v) => {
        if (v >= 1000) {
          if (v < 150000) return { status: 'abnormal', issue: `low platelet count (${v})` };
          if (v > 450000) return { status: 'abnormal', issue: `high platelet count (${v})` };
          return { status: 'normal', issue: '' };
        }
        if (v > 0 && v < 1.5) return { status: 'abnormal', issue: `low platelet count (${v} lakh)` };
        if (v > 4.5 && v < 20) return { status: 'abnormal', issue: `high platelet count (${v} lakh)` };
        return { status: 'normal', issue: '' };
      },
    },
    {
      name: 'TSH',
      regex: /\btsh\b(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,3}(?:\.[0-9]+)?)/i,
      normal: '0.4 - 4.5 mIU/L',
      assess: (v) =>
        v > 4.5
          ? { status: 'abnormal', issue: `high TSH / underactive thyroid (${v} mIU/L)` }
          : v < 0.4
            ? { status: 'abnormal', issue: `low TSH / overactive thyroid (${v} mIU/L)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'Creatinine',
      regex: /(?:serum\s*)?creatinine(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,2}(?:\.[0-9]+)?)/i,
      normal: '0.6 - 1.3 mg/dL',
      assess: (v) =>
        v > 1.3
          ? { status: 'abnormal', issue: `high serum creatinine (${v} mg/dL)` }
          : { status: 'normal', issue: '' },
    },
    {
      name: 'Uric Acid',
      regex: /uric\s*acid(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,2}(?:\.[0-9]+)?)/i,
      normal: '3.5 - 7.2 mg/dL',
      assess: (v) =>
        v > 7.2
          ? { status: 'abnormal', issue: `high uric acid (${v} mg/dL)` }
          : { status: 'normal', issue: '' },
    },
    {
      name: 'SGPT / ALT',
      regex: /(?:sgpt|\balt\b)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,4}(?:\.[0-9]+)?)/i,
      normal: '7 - 45 U/L',
      assess: (v) =>
        v > 45
          ? { status: 'abnormal', issue: `high SGPT/ALT liver enzyme (${v} U/L)` }
          : { status: 'normal', issue: '' },
    },
    {
      name: 'SGOT / AST',
      regex: /(?:sgot|\bast\b)(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,4}(?:\.[0-9]+)?)/i,
      normal: '8 - 40 U/L',
      assess: (v) =>
        v > 40
          ? { status: 'abnormal', issue: `high SGOT/AST liver enzyme (${v} U/L)` }
          : { status: 'normal', issue: '' },
    },
    {
      name: 'Total Bilirubin',
      regex: /(?:total\s*)?bilirubin(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,2}(?:\.[0-9]+)?)/i,
      normal: '0.2 - 1.2 mg/dL',
      assess: (v) =>
        v > 1.2
          ? { status: 'abnormal', issue: `high bilirubin (${v} mg/dL)` }
          : { status: 'normal', issue: '' },
    },
    {
      name: 'Vitamin D',
      regex: /vitamin\s*d(?:3|25-oh)?(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{1,3}(?:\.[0-9]+)?)/i,
      normal: '30 - 100 ng/mL',
      assess: (v) =>
        v < 20
          ? { status: 'abnormal', issue: `low Vitamin D deficiency (${v} ng/mL)` }
          : v < 30
            ? { status: 'borderline', issue: `insufficient Vitamin D (${v} ng/mL)` }
            : { status: 'normal', issue: '' },
    },
    {
      name: 'Vitamin B12',
      regex: /vitamin\s*b\s*12(?:\s*\([^)]*\))?[\s:=\-–]*([0-9]{2,4}(?:\.[0-9]+)?)/i,
      normal: '200 - 900 pg/mL',
      assess: (v) =>
        v < 200
          ? { status: 'abnormal', issue: `low Vitamin B12 (${v} pg/mL)` }
          : { status: 'normal', issue: '' },
    },
  ];

  const found = [];
  const seen = new Set();

  // Extract Blood Pressure separately (systolic/diastolic)
  const bpMatch = text.match(/(?:blood\s*pressure|\bbp\b)[\s:=\-–]*([0-9]{2,3})\s*\/\s*([0-9]{2,3})/i);
  if (bpMatch) {
    const sys = parseInt(bpMatch[1], 10);
    const dia = parseInt(bpMatch[2], 10);
    let status = 'normal';
    let issue = '';
    if (sys >= 140 || dia >= 90) {
      status = 'abnormal';
      issue = `high blood pressure (${sys}/${dia} mmHg)`;
    } else if (sys >= 130 || dia >= 80) {
      status = 'borderline';
      issue = `elevated blood pressure (${sys}/${dia} mmHg)`;
    } else if (sys < 90 || dia < 60) {
      status = 'abnormal';
      issue = `low blood pressure (${sys}/${dia} mmHg)`;
    }
    seen.add('Blood Pressure');
    found.push({
      marker: 'Blood Pressure',
      value: `${sys}/${dia} mmHg`,
      normalRange: '< 120/80 mmHg',
      status,
      issue,
    });
  }

  for (const p of patterns) {
    if (p.skipIfSeen?.some((k) => seen.has(k))) continue;
    const match = text.match(p.regex);
    if (match?.[1] && !seen.has(p.name)) {
      const numeric = parseFloat(match[1].replace(/,/g, ''));
      const assessment = Number.isFinite(numeric) ? p.assess(numeric) : { status: '', issue: '' };
      seen.add(p.name);
      found.push({
        marker: p.name,
        value: match[1],
        normalRange: p.normal,
        status: assessment.status,
        issue: assessment.issue,
      });
    }
  }
  return found;
}

const CLINICAL_TOPIC_HINTS = [
  {
    label: 'cholesterol / lipid levels',
    specialty: 'Cardiologist',
    regex: /\b(choles?terol|cholestrol|castrol|lipid\s*profile|triglycerides?|ldl|hdl|dyslipid(?:a)?emia|hyperlipid(?:a)?emia)\b/i,
  },
  {
    label: 'blood sugar / diabetes levels',
    specialty: 'Endocrinologist / Diabetologist',
    regex: /\b(blood\s*sugar|sugar|dugar|suger|glucose|hba1c|diabet(?:es|ic)|hyperglyc(?:a)?emia|fbs|ppbs)\b/i,
  },
  {
    label: 'blood pressure',
    specialty: 'Cardiologist',
    regex: /\b(blood\s*pressure|high\s*bp|hypertension|hypotension)\b/i,
  },
  {
    label: 'thyroid hormone levels',
    specialty: 'Endocrinologist / Diabetologist',
    regex: /\b(thyroid|tsh|hypothyroid|hyperthyroid|t3|t4)\b/i,
  },
  {
    label: 'hemoglobin / blood count',
    specialty: 'Haematologist',
    regex: /\b(h(?:a)?emoglobin|\bhgb\b|anemia|anaemia|cbc|platelet|wbc)\b/i,
  },
  {
    label: 'liver function',
    specialty: 'Gastroenterologist',
    regex: /\b(fatty\s*liver|liver|sgpt|sgot|alt|ast|bilirubin|lft)\b/i,
  },
  {
    label: 'kidney / uric acid levels',
    specialty: 'Nephrologist',
    regex: /\b(kidney|renal|creatinine|uric\s*acid|urea|kft)\b/i,
  },
];

function localReportTriage(text, meta = {}) {
  const fullText = text || '';
  const normalized = fullText.toLowerCase();
  const titleLabel = meta.title ? `"${meta.title}"` : 'this medical report';
  const datePart = meta.reportDate ? ` dated ${meta.reportDate}` : '';
  const labPart = meta.labName ? ` from ${meta.labName}` : '';
  const notesPart = meta.notes ? ` Patient note states: "${meta.notes}".` : '';

  const rawMarkers = extractLabMarkersFromText(fullText);
  const markers = rawMarkers.map(({ marker, value, normalRange, status }) => ({
    marker,
    value,
    normalRange,
    status,
  }));

  const detectedProblems = rawMarkers.filter((m) => m.issue).map((m) => m.issue);
  const normalMarkers = rawMarkers.filter((m) => m.status === 'normal').map((m) => `${m.marker} (${m.value})`);

  const matchedEntries = REPORT_KEYWORDS
    .map((entry) => ({
      entry,
      hits: entry.keywords.filter((k) => normalized.includes(k)),
    }))
    .filter((x) => x.hits.length > 0)
    .sort((a, b) => b.hits.length - a.hits.length);

  const topicHints = CLINICAL_TOPIC_HINTS.filter((h) => h.regex.test(fullText));
  const primarySpecialty =
    matchedEntries[0]?.entry.specialty ||
    topicHints[0]?.specialty ||
    REPORT_TYPE_FALLBACKS[meta.reportType]?.specialty ||
    'General Physician';

  const typeInfo = REPORT_TYPE_FALLBACKS[meta.reportType];

  // Build plain-language problem-first summary sentence
  let problemLead = '';
  if (detectedProblems.length > 0) {
    problemLead = `Main problems detected: ${detectedProblems.join(', ')}.`;
  } else if (normalMarkers.length > 0) {
    problemLead = `Measured markers appear within normal reference range (${normalMarkers.join(', ')}).`;
  } else if (topicHints.length > 0) {
    problemLead = `This report relates to ${topicHints.map((t) => t.label).join(' and ')} and should be checked to confirm whether those levels are elevated or abnormal.`;
  } else if (typeInfo) {
    problemLead = typeInfo.summaryPrefix;
  } else {
    problemLead = 'Your medical document has been stored, though exact numeric values could not be extracted automatically from this file format.';
  }

  const normalSummary =
    detectedProblems.length > 0 && normalMarkers.length > 0
      ? ` Other markers within normal limits: ${normalMarkers.join(', ')}.`
      : '';

  const allHits = matchedEntries.flatMap((m) => m.hits);
  const precautions =
    matchedEntries[0]?.entry.precautions ||
    typeInfo?.precautions || [
      'Keep the original report and all previous reports together.',
      'Note any symptoms you currently have and when they started.',
      'Avoid starting any new medication based only on this report.',
      'Seek emergency care immediately for severe pain, breathlessness, bleeding or fainting.',
    ];

  const findings = [
    ...detectedProblems.map((issue) => `Detected issue: ${issue}.`),
    ...markers.map(
      (m) => `${m.marker} measured at ${m.value} (reference: ${m.normalRange})${m.status ? ` — ${m.status}` : ''}.`
    ),
    ...(markers.length === 0 && topicHints.length > 0
      ? topicHints.map((t) => `Document references ${t.label} (needs ${t.specialty} review).`)
      : []),
    ...(markers.length === 0 && topicHints.length === 0
      ? allHits.slice(0, 5).map((h) => `Document references "${h}".`)
      : []),
  ];

  if (findings.length === 0) {
    findings.push(`Stored document "${meta.title || meta.originalName || 'Medical Report'}" for physician review.`);
  }

  const hasAbnormal = markers.some((m) => m.status === 'abnormal');
  const urgency = hasAbnormal
    ? 'high'
    : markers.some((m) => m.status === 'borderline')
      ? 'moderate'
      : matchedEntries[0]?.entry.urgency || 'moderate';

  const summary = `Report Summary for ${titleLabel}${datePart}${labPart}: ${problemLead}${normalSummary}${notesPart}`.trim();

  return {
    summary,
    findings,
    precautions,
    advice:
      detectedProblems.length > 0
        ? `Consult a ${primarySpecialty} regarding ${detectedProblems.slice(0, 3).join(', ')}. Bring ${titleLabel} and previous reports for comparison.`
        : `Consult a ${primarySpecialty} to review ${titleLabel} and any previous reports of the same test.`,
    recommendedSpecialty: primarySpecialty,
    urgency,
    abnormalMarkers: markers,
  };
}

// ---------------------------------------------------------------------------
// AI report analysis (Gemini first — it is the only tier that reads images/PDFs)
// ---------------------------------------------------------------------------

const REPORT_PROMPT = `You are a senior medical consultant analysing a patient's uploaded medical report for the CareFlow healthcare platform.

Read every visible line, test name, measured value, reference range, and impression in the attached report and respond ONLY with valid JSON (no markdown fences) using exactly these keys:
{
  "summary": "Start immediately by naming the patient's specific health problems in plain everyday language (for example: 'Your report shows high total cholesterol (252 mg/dL), high triglycerides (230 mg/dL), and high blood sugar (HbA1c 7.6%)...' or 'All tested values are within normal limits'). Give 3-5 clear sentences covering what is high, low, or normal and the clinical meaning (do NOT just list precautions here).",
  "findings": ["each specific finding or abnormal/normal test value from the report, one per string"],
  "abnormalMarkers": [{"marker":"Total Cholesterol","value":"252 mg/dL","normalRange":"< 200 mg/dL","status":"abnormal"}],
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

import Doctor from '../models/Doctor.js';

// Predefined medical knowledge base for reliable fallback or enrichment
const SPECIALTY_KNOWLEDGE = {
  gastroenterologist: {
    specialty: 'Gastroenterologist',
    aliases: ['gastro', 'stomach', 'digestive', 'gastritis', 'acidity', 'reflux', 'abdominal', 'liver', 'bowel', 'constipation', 'diarrhea', 'ulcer'],
    summary: 'Your symptoms suggest an issue with the digestive system or gastrointestinal tract.',
    precautions: [
      'Avoid spicy, oily, deeply fried, and acidic foods.',
      'Eat smaller, frequent meals and avoid lying down within 2 hours of eating.',
      'Drink plenty of fluids (water, ORS, coconut water) to prevent dehydration.',
      'Avoid self-medicating with NSAID painkillers (like ibuprofen) which can irritate stomach lining.'
    ],
    advice: 'Consult a Gastroenterologist for an endoscopic assessment or ultrasound if symptoms persist over 48 hours or worsen.',
    urgency: 'moderate',
  },
  oncologist: {
    specialty: 'Oncologist',
    aliases: ['tumor', 'lump', 'cancer', 'unexplained weight loss', 'oncology', 'biopsy', 'carcinoma', 'malignancy'],
    summary: 'Symptoms such as abnormal persistent lumps, unexplained rapid weight loss, or persistent abnormal bleeding warrant specialized oncology review.',
    precautions: [
      'Schedule a formal diagnostic consultation as early as possible.',
      'Do not massage or squeeze any unexplained swelling or lumps.',
      'Collect all previous blood test reports, scans (CT/MRI/Ultrasound), and biopsy slides.',
      'Maintain adequate nutrition and avoid unverified alternative remedies without clinical consultation.'
    ],
    advice: 'Immediate consultation with an Oncologist or Surgical Oncologist is advised for accurate staging and diagnostic workup.',
    urgency: 'high',
  },
  cardiologist: {
    specialty: 'Cardiologist',
    aliases: ['chest pain', 'heart', 'palpitation', 'shortness of breath', 'breathlessness', 'hypertension', 'high bp', 'pulse'],
    summary: 'Chest tightness, palpitations, and breathlessness indicate cardiovascular strain that requires prompt medical evaluation.',
    precautions: [
      'Rest immediately in a comfortable seated position; avoid physical exertion.',
      'Loosen tight clothing to facilitate easy breathing.',
      'If experiencing radiating chest pain to arm/jaw, severe dizziness, or cold sweating, seek EMERGENCY medical care immediately.',
      'Keep a record of your blood pressure and heart rate if home monitors are available.'
    ],
    advice: 'A Cardiologist can perform ECG, Echocardiogram, and cardiac enzyme tests to evaluate heart function.',
    urgency: 'high',
  },
  dermatologist: {
    specialty: 'Dermatologist',
    aliases: ['skin', 'rash', 'acne', 'itching', 'eczema', 'psoriasis', 'hives', 'hair loss', 'allergy on skin'],
    summary: 'Your symptoms indicate a dermatological condition affecting the skin, hair, or scalp barrier.',
    precautions: [
      'Avoid scratching or picking at the affected skin to prevent secondary bacterial infection.',
      'Use gentle, fragrance-free cleansers and moisturizers.',
      'Avoid applying unverified steroid creams or harsh chemicals.',
      'Protect sensitive areas from direct sun exposure.'
    ],
    advice: 'A Dermatologist can visually evaluate the rash, identify triggers, and prescribe targeted topical or systemic treatments.',
    urgency: 'low',
  },
  neurologist: {
    specialty: 'Neurologist',
    aliases: ['headache', 'migraine', 'dizziness', 'seizure', 'numbness', 'tingling', 'nerve', 'tremor', 'vertigo'],
    summary: 'Symptoms like severe recurring headaches, dizziness, or numbness point towards neurological involvement.',
    precautions: [
      'Rest in a quiet, dark room to alleviate headache sensitivity.',
      'Stay well-hydrated and maintain regular sleep patterns.',
      'Avoid bright screens and loud auditory stimuli.',
      'Seek urgent care if headache is sudden and explosive (thunderclap) or accompanied by vision loss or weakness.'
    ],
    advice: 'Consult a Neurologist for clinical nerve function tests and possible neuro-imaging (MRI/CT).',
    urgency: 'moderate',
  },
  orthopedic: {
    specialty: 'Orthopedic Surgeon',
    aliases: ['bone', 'joint', 'knee', 'back pain', 'spine', 'fracture', 'sprain', 'arthritis', 'shoulder pain'],
    summary: 'Musculoskeletal discomfort, joint pain, or spinal stiffness requires orthopedic assessment.',
    precautions: [
      'Apply R.I.C.E. protocol (Rest, Ice, Compression, Elevation) for acute sprains or joint swelling.',
      'Avoid heavy lifting or sudden twisting movements of the affected joint/back.',
      'Maintain an ergonomic posture while sitting and resting.',
      'Do not force movement if intense sharp pain occurs.'
    ],
    advice: 'An Orthopedic specialist can assess bone alignment, joint cartilage, and recommend X-ray/MRI imaging or physiotherapy.',
    urgency: 'moderate',
  },
  general_physician: {
    specialty: 'General Physician',
    aliases: ['fever', 'cold', 'cough', 'flu', 'weakness', 'fatigue', 'infection', 'body ache'],
    summary: 'General systemic symptoms like fever, body aches, and fatigue are best diagnosed initially by a General Physician.',
    precautions: [
      'Ensure adequate bed rest and high fluid intake.',
      'Monitor body temperature every 4-6 hours using a digital thermometer.',
      'Eat light, easily digestible home-cooked meals.',
      'Isolate if viral infection is suspected to prevent spreading to family members.'
    ],
    advice: 'A General Physician can evaluate vital signs, order routine blood counts (CBC), and guide further specialist referral if needed.',
    urgency: 'low',
  }
};

/**
 * Common Hindi / Hinglish symptom phrasings mapped to the English keyword
 * space, so the offline rule engine still triages correctly when the patient
 * writes in their own language.
 */
const TRANSLITERATION_MAP = [
  // Cardiovascular
  ['seen me dard', 'chaati me dard', 'heart attack jaisa', 'saans nahi aa rahi', 'saans lene me taklif', 'bp badh gaya', 'dil'],
  ['chest pain', 'heart', 'shortness of breath', 'breathlessness', 'high bp', 'hypertension'],

  // Respiratory
  ['khansi', 'khasi', 'safas', 'asthma', 'bhasan'],
  ['cough', 'flu', 'asthma'],

  // Gastro
  ['pet dard', 'pet me dard', 'ulti', 'jeeb mein jalan', 'khaava', 'dast', 'pet kharab', 'bhook nahi'],
  ['abdominal', 'vomiting', 'acidity', 'reflux', 'diarrhea', 'nausea'],

  // Fever / general
  ['bukhar', 'burhani', 'jwar', 'garmi lagana', 'kamzori', 'thakan', 'badan dard'],
  ['fever', 'weakness', 'fatigue', 'body ache'],

  // Neuro
  ['sar dard', 'sir dard', 'migraine', 'chakkar', 'bhedan', 'sun ho jana'],
  ['headache', 'migraine', 'dizziness', 'vertigo', 'numbness'],

  // Ortho
  ['ghutne dard', 'kamar dard', 'peeth dard', 'haath dard', 'jod dard'],
  ['knee', 'back pain', 'joint pain', 'shoulder pain'],

  // Skin
  ['twacha', 'kharish', 'daana', 'chhil', 'khujli'],
  ['skin', 'rash', 'itching', 'acne'],

  // Urgency markers
  ['bahut jyada', 'bohot', 'abhi', 'foran', 'abhi ke abhi', 'sakht'],
  ['severe', 'acute', 'urgent'],
];

function normalizeSymptomText(queryText) {
  let text = (queryText || '').toLowerCase();

  for (let i = 0; i < TRANSLITERATION_MAP.length; i += 2) {
    const sourcePhrases = TRANSLITERATION_MAP[i];
    const targetPhrases = TRANSLITERATION_MAP[i + 1];

    if (sourcePhrases.some((phrase) => text.includes(phrase))) {
      text = `${text} ${targetPhrases.join(' ')}`;
    }
  }

  return text;
}

/**
 * Intelligent symptom matching when Gemini API key is missing or offline
 */
function localClinicalTriage(queryText) {
  const text = normalizeSymptomText(queryText);

  for (const key of Object.keys(SPECIALTY_KNOWLEDGE)) {
    const item = SPECIALTY_KNOWLEDGE[key];
    const matched = item.aliases.some(alias => text.includes(alias));
    if (matched) {
      return item;
    }
  }

  // Default fallback
  return {
    specialty: 'General Physician',
    summary: 'Based on the symptoms described, a comprehensive general medical examination is recommended.',
    precautions: [
      'Get ample rest and stay well-hydrated.',
      'Note down when the symptoms started and any factors that trigger or relieve them.',
      'Avoid taking over-the-counter antibiotics without a doctor’s prescription.',
      'Seek emergency assistance immediately if you experience severe shortness of breath or sudden confusion.'
    ],
    advice: 'A General Physician will perform initial diagnostics and, if necessary, refer you to the appropriate super-specialist.',
    urgency: 'moderate',
  };
}

// Abort LLM calls that hang (e.g. a local proxy that isn't running)
const LLM_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 8000);

function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  return fetch(url, { ...options, signal: controller.signal }).finally(() =>
    clearTimeout(timer)
  );
}

// Pull the JSON object out of a response that may contain stray text/fences
function extractJson(text) {
  if (!text) return null;
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

// Validate the triage shape returned by any LLM provider
function isValidTriage(obj) {
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.summary === 'string' &&
    Array.isArray(obj.precautions) &&
    typeof obj.advice === 'string' &&
    typeof obj.recommendedSpecialty === 'string'
  );
}

const triagePromptFor = (userQuery) => `You are an expert medical triage AI assistant for the CareFlow healthcare platform.
Analyze the following patient query or symptoms: "${userQuery}".

The patient may write in English, Hindi, Hinglish, or any regional Indian language. Always respond in the SAME language the patient used (if the language is unclear, reply in simple English with key medical terms in brackets).

Provide medical precautions, initial clinical advice, and recommend the exact specialty of doctor the patient should consult (e.g., Oncologist, Gastroenterologist, Cardiologist, Dermatologist, Neurologist, Orthopedic Surgeon, General Physician, Pulmonologist, Nephrologist, ENT Specialist, Psychiatrist).

You MUST respond strictly in valid JSON format with the following exact keys:
{
  "summary": "1-2 sentence assessment of the symptoms",
  "precautions": ["precaution 1", "precaution 2", "precaution 3", "precaution 4"],
  "advice": "Clear recommendation on next medical steps and red flags to watch for",
  "recommendedSpecialty": "Exact medical specialist name in English (e.g. Oncologist, Gastroenterologist, Cardiologist)",
  "urgency": "low" | "moderate" | "high" | "emergency"
}
Do not wrap in markdown quotes or extra text. Output ONLY the JSON string.`;

/**
 * Call FreeLLM API (OpenAI compatible endpoint routed through local gateway or cloud proxy)
 */
export async function callFreeLlmApi(userQuery) {
  const apiKey = process.env.FREELLM_API_KEY;
  const baseUrl = process.env.FREELLM_BASE_URL || 'http://127.0.0.1:31415/v1';

  if (!apiKey || apiKey.trim() === '') {
    return null;
  }

  // Local desktop FreeLLM proxy (127.0.0.1 / localhost) is unreachable on cloud hosts like Render/Vercel
  const isLocalProxy = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(baseUrl.trim());
  if (isLocalProxy && (process.env.RENDER || process.env.VERCEL || process.env.NODE_ENV === 'production')) {
    return null;
  }

  const prompt = triagePromptFor(userQuery);

  try {
    const response = await fetchWithTimeout(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey.trim()}`
      },
      body: JSON.stringify({
        model: 'auto',
        messages: [
          { role: 'system', content: 'You are an intelligent medical triage assistant. Return valid JSON only, without markdown fences.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.2
      })
    });

    if (!response.ok) {
      console.warn(`FreeLLM API returned status ${response.status}`);
      return null;
    }

    const data = await response.json();
    const candidateContent = data?.choices?.[0]?.message?.content;
    const parsed = extractJson(candidateContent);
    return isValidTriage(parsed) ? parsed : null;
  } catch (err) {
    console.error('Error invoking FreeLLM API:', err.message);
    return null;
  }
}

/**
 * Call Gemini API using native fetch
 */
export async function callGeminiApi(userQuery) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey.startsWith('your_')) {
    return null;
  }

  const prompt = triagePromptFor(userQuery);

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;
    const response = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      console.warn(`Gemini API (${model}) returned status ${response.status}${errBody ? `: ${errBody.slice(0, 200)}` : ''}`);
      return null;
    }

    const data = await response.json();
    const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = extractJson(candidateText);
    return isValidTriage(parsed) ? parsed : null;
  } catch (err) {
    console.error('Error invoking Gemini API:', err.message);
    return null;
  }
}

/**
 * Controller: AI Triage & Doctor/Hospital Discovery
 * POST /api/ai/triage
 */
export const consultAi = async (req, res) => {
  try {
    const { query, userLocation } = req.body;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ message: 'Please provide a symptom description or health query.' });
    }

    // 1. Get AI triage analysis (Prioritize FreeLLM API, then Gemini, then local rule engine)
    let triageResult = await callFreeLlmApi(query);
    let triageSource = 'freellm';

    if (!triageResult) {
      triageResult = await callGeminiApi(query);
      triageSource = 'gemini';
    }

    // Fallback to local rule engine if both APIs are unavailable or fail
    if (!triageResult) {
      triageSource = 'rule-engine';
      const fallback = localClinicalTriage(query);
      triageResult = {
        summary: fallback.summary,
        precautions: fallback.precautions,
        advice: fallback.advice,
        recommendedSpecialty: fallback.specialty,
        urgency: fallback.urgency,
      };
    }

    const specialty = triageResult.recommendedSpecialty || 'General Physician';

    // 2. Query CareFlow Database for enrolled & verified doctors matching specialty
    const specialtyRegex = new RegExp(specialty.split(' ')[0], 'i');
    const matchedDoctors = await Doctor.find({
      verificationStatus: 'approved',
      verified: true,
      specialization: specialtyRegex,
    })
      .populate('userId', 'name email phone address profilePhoto')
      .lean();

    // If no exact match, also fetch general physicians as a fallback option
    let fallbackDoctors = [];
    if (matchedDoctors.length === 0) {
      fallbackDoctors = await Doctor.find({
        verificationStatus: 'approved',
        verified: true,
        specialization: /general/i,
      })
        .populate('userId', 'name email phone address profilePhoto')
        .limit(2)
        .lean();
    }

    // Format enrolled doctors for clean frontend presentation
    const enrolledDoctors = (matchedDoctors.length > 0 ? matchedDoctors : fallbackDoctors).map(doc => ({
      _id: doc._id,
      name: `Dr. ${doc.userId?.name || 'CareFlow Specialist'}`,
      specialization: doc.specialization,
      experience: doc.experience,
      consultationFee: doc.consultationFee,
      availableDays: doc.availableDays,
      availableTiming: doc.availableTiming,
      hospitalAffiliation: doc.hospitalAffiliation || 'CareFlow Associated Hospital',
      profilePhoto: doc.userId?.profilePhoto || '',
      address: doc.userId?.address || 'Medical Plaza',
      isExactMatch: matchedDoctors.length > 0,
    }));

    // 3. Prepare Google Maps Deep-link and Query Info
    const locationString = userLocation?.city
      ? userLocation.city
      : (userLocation?.lat && userLocation?.lng)
        ? `${userLocation.lat},${userLocation.lng}`
        : 'near me';

    const mapsSearchQuery = `${specialty} hospital clinic ${locationString}`;
    const mapsDeepLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsSearchQuery)}`;

    return res.status(200).json({
      success: true,
      triage: {
        ...triageResult,
        disclaimer: 'This AI triage provides preliminary health guidance only and does not substitute professional medical diagnosis. In case of emergency, contact local emergency services immediately.'
      },
      enrolledDoctors,
      googleMaps: {
        searchQuery: mapsSearchQuery,
        deepLink: mapsDeepLink,
        specialty,
      }
    });

  } catch (error) {
    console.error('AI Triage Controller Error:', error);
    return res.status(500).json({
      message: 'Failed to process AI triage.',
      error: error.message
    });
  }
};

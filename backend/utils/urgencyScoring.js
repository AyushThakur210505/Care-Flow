/**
 * Emergency urgency scoring used for the emergency call queue.
 *
 * The queue is ordered by priorityScore (highest first) so that a patient
 * describing chest pain is connected before one describing a mild rash, even
 * if the rash patient requested help first.
 *
 * Scoring is deterministic (no AI required) so the queue always works, and is
 * upgraded with the AI's urgency verdict when an LLM tier is available.
 */

// Red-flag phrases that must jump the queue regardless of anything else
const CRITICAL_PHRASES = [
  'chest pain', 'chest tightness', 'heart attack', 'not breathing', 'can not breathe',
  "can't breathe", 'stopped breathing', 'unconscious', 'fainted', 'fainting', 'seizure',
  'convulsion', 'stroke', 'slurred speech', 'face droop', 'heavy bleeding', 'bleeding heavily',
  'blood pouring', 'gunshot', 'road accident', 'road traffic accident', 'serious accident',
  'poison', 'poisoned', 'suicide', 'overdose', 'severe burn', 'bad burn', 'electric shock',
  'snapped bone', 'bone sticking out', 'fracture', 'blue lips', 'no pulse', 'cardiac arrest',
  'trouble breathing', 'difficulty breathing', 'severe allergy', 'anaphylaxis', 'swollen throat',
];

const HIGH_PHRASES = [
  'high fever', 'fever for', 'persistent fever', 'vomiting blood', 'blood in vomit',
  'blood in stool', 'black stool', 'severe pain', 'unbearable pain', 'fits', 'giddiness',
  'vertigo', 'migraine badly', 'very dizzy', 'fainting spell', 'rapid heartbeat',
  'palpitation', 'sudden weakness', 'numbness', 'confusion', 'delirium', 'very high bp',
  'bp is high', 'diabetic emergency', 'uncontrolled diabetes', 'pregnancy bleeding',
  'labour pain', 'contraction', 'snake bite', 'dog bite', 'insect bite', 'allergic reaction',
];

const MODERATE_PHRASES = [
  'fever', 'cough', 'cold', 'flu', 'stomach pain', 'abdominal pain', 'diarrhea', 'loose motion',
  'vomiting', 'nausea', 'headache', 'dizziness', 'back pain', 'joint pain', 'rattle',
  'breathless', 'infection', 'wound', 'injury', 'swelling', 'rash', 'inflammation',
];

const URGENT_WORDS = ['urgent', 'emergency', 'immediately', 'right now', 'critical', 'severe', 'acute'];

export const URGENCY_SCORES = {
  emergency: 100,
  high: 75,
  moderate: 50,
  low: 25,
};

/**
 * Deterministic keyword triage. Returns { urgency, score, redFlags[] }.
 */
export function scoreSymptomText(text) {
  const normalized = (text || '').toLowerCase();
  const redFlags = CRITICAL_PHRASES.filter((phrase) => normalized.includes(phrase));

  if (redFlags.length > 0) {
    return { urgency: 'emergency', score: URGENCY_SCORES.emergency, redFlags };
  }

  const hitsHigh = HIGH_PHRASES.some((p) => normalized.includes(p));
  const hitsModerate = MODERATE_PHRASES.some((p) => normalized.includes(p));
  const usedUrgentWord = URGENT_WORDS.some((w) => normalized.includes(w));

  if (hitsHigh) {
    return { urgency: 'high', score: usedUrgentWord ? 85 : URGENCY_SCORES.high, redFlags: [] };
  }
  if (hitsModerate) {
    return { urgency: usedUrgentWord ? 'high' : 'moderate', score: usedUrgentWord ? 65 : URGENCY_SCORES.moderate, redFlags: [] };
  }

  // Nothing recognisable: treat as moderate so nobody is starved, but rank
  // explicit urgency language above a blank request.
  return {
    urgency: usedUrgentWord ? 'high' : 'moderate',
    score: usedUrgentWord ? 60 : URGENCY_SCORES.moderate,
    redFlags: [],
  };
}

/**
 * Combine the deterministic score with the AI's urgency verdict, taking the
 * more urgent of the two (never downgrade a red-flag case).
 */
export function combineWithAiUrgency(text, aiUrgency) {
  const base = scoreSymptomText(text);
  const aiScore = URGENCY_SCORES[aiUrgency];

  if (typeof aiScore === 'number' && aiScore > base.score) {
    return { urgency: aiUrgency, score: aiScore, redFlags: base.redFlags };
  }
  return base;
}

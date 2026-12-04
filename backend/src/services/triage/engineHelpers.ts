import { Category, CATEGORY_REASON, CATEGORY_SPECIALTY_SCORES, hasWord, normalizeText } from './lexicon.js';
import { SPECIALTY_BY_CODE } from '../../constants/specialties.js';
import { PatientContext, TriageResult } from './engineTypes.js';

function wordList(texts: string[]): string {
  return ' ' + normalizeText(texts.join(' ')) + ' ';
}

export interface RiskAssessment {
  /** Signs that need emergency care now. */
  emergency: string[];
  /** Signs that need a same-day or next-day medical review. */
  urgent: string[];
}

function addUnique(list: string[], text: string): void {
  if (!list.includes(text)) list.push(text);
}

/**
 * Split warning signs into emergency (red) and urgent (orange) groups so a
 * routine symptom does not get treated like a heart attack, and a true red
 * flag is never downgraded.
 */
export function computeRisk(
  cats: Category[],
  assoc: Set<string>,
  texts: string[],
  sevIn: string | undefined,
): RiskAssessment {
  const t = wordList(texts);
  const emergency: string[] = [];
  const urgent: string[] = [];

  /* ---------------- chest / heart ---------------- */
  if (cats.includes('chest') && (assoc.has('sweating') || assoc.has('arm_jaw') || assoc.has('breathing'))) {
    addUnique(
      emergency,
      'Chest pain together with sweating, pain in the arm or jaw, or trouble breathing may point to a heart problem.',
    );
  }
  if (cats.includes('chest') && (hasWord(t, 'sweating') || hasWord(t, 'sweat'))) {
    addUnique(emergency, 'Chest pain together with sweating may point to a heart problem.');
  }
  if (
    cats.includes('chest') &&
    (hasWord(t, 'crushing') || hasWord(t, 'pressure') || hasWord(t, 'tightness')) &&
    (sevIn === 'severe' || assoc.has('sweating') || assoc.has('arm_jaw'))
  ) {
    addUnique(emergency, 'Crushing or pressure-like chest pain with severe symptoms needs emergency assessment.');
  }

  /* ---------------- breathing ---------------- */
  if (cats.includes('breathing') && (assoc.has('rest') || assoc.has('sleep'))) {
    addUnique(emergency, 'Breathing difficulty while at rest or while sleeping needs immediate attention.');
  }
  if (cats.includes('breathing') && hasWord(t, 'blue') && hasWord(t, 'lips')) {
    addUnique(emergency, 'Blue lips or bluish skin with breathing trouble is an emergency.');
  }
  if (cats.includes('breathing') && assoc.has('yes')) {
    addUnique(emergency, 'Blue lips, confusion or fainting with breathing trouble is an emergency.');
  }
  if (cats.includes('breathing') && hasWord(t, 'cannot') && hasWord(t, 'breath')) {
    addUnique(emergency, 'Being unable to breathe needs emergency care now.');
  }

  /* ---------------- head / nerves ---------------- */
  if (cats.includes('head') && (assoc.has('vision') || assoc.has('weak'))) {
    addUnique(emergency, 'Sudden vision change or weakness/numbness on one side may be a sign of stroke.');
  }
  if (
    cats.includes('head') &&
    (hasWord(t, 'slurred') || hasWord(t, 'slurring') || hasWord(t, 'droop') || hasWord(t, 'drooping') || hasWord(t, 'one side'))
  ) {
    addUnique(emergency, 'Slurred speech, a drooping face, or one-sided weakness may be a sign of stroke.');
  }
  if (cats.includes('head') && hasWord(t, 'headache') && (hasWord(t, 'sudden') || hasWord(t, 'worst'))) {
    addUnique(emergency, 'A sudden or worst-ever headache needs urgent medical assessment.');
  }

  /* ---------------- fever / infection ---------------- */
  if ((cats.includes('fever') || cats.includes('head')) && hasWord(t, 'stiff') && hasWord(t, 'neck')) {
    addUnique(emergency, 'Fever with a stiff neck can be a sign of a serious infection and needs urgent care.');
  }
  if (cats.includes('fever') && (hasWord(t, 'confused') || hasWord(t, 'confusion') || hasWord(t, 'disoriented'))) {
    addUnique(emergency, 'Fever with confusion or drowsiness needs urgent medical assessment.');
  }
  if (cats.includes('fever') && (assoc.has('rash') || hasWord(t, 'rash') || hasWord(t, 'rashes'))) {
    addUnique(urgent, 'Fever with a rash needs prompt medical assessment.');
  }

  /* ---------------- general emergencies ---------------- */
  if (hasWord(t, 'seizure') || hasWord(t, 'convulsion') || hasWord(t, 'fainted') || hasWord(t, 'unconscious')) {
    addUnique(emergency, 'Seizure, fainting or loss of consciousness requires urgent care.');
  }
  if (
    (hasWord(t, 'face') || hasWord(t, 'lips') || hasWord(t, 'tongue') || hasWord(t, 'throat')) &&
    (hasWord(t, 'swelling') || hasWord(t, 'swollen'))
  ) {
    addUnique(emergency, 'Swelling of the face, lips, tongue or throat can be a severe allergic reaction and needs emergency care.');
  }
  if (hasWord(t, 'bleeding') && sevIn === 'severe') {
    addUnique(emergency, 'Bleeding that is not stopping needs urgent care.');
  }
  if (
    (hasWord(t, 'blood') && (hasWord(t, 'vomit') || hasWord(t, 'stool') || hasWord(t, 'cough'))) ||
    (cats.includes('stomach') && assoc.has('blood'))
  ) {
    addUnique(emergency, 'Blood in vomit, stool or cough needs urgent medical assessment.');
  }

  /* ---------------- bone / injury ---------------- */
  if (cats.includes('bone') && assoc.has('fall') && sevIn === 'severe') {
    addUnique(urgent, 'An injury with severe pain may need urgent examination.');
  }
  if (cats.includes('bone') && (assoc.has('deformity') || assoc.has('cannot_move'))) {
    addUnique(urgent, 'A bent limb or a limb you cannot move needs urgent medical assessment.');
  }

  /* ---------------- women ---------------- */
  if (cats.includes('women') && hasWord(t, 'bleeding') && (hasWord(t, 'pregnant') || hasWord(t, 'pregnancy'))) {
    addUnique(emergency, 'Bleeding during pregnancy needs urgent medical assessment.');
  }
  if (cats.includes('women') && assoc.has('pregnant') && assoc.has('bleeding')) {
    addUnique(emergency, 'Bleeding during pregnancy needs urgent medical assessment.');
  }
  if (cats.includes('women') && assoc.has('bleeding') && assoc.has('severe_pain')) {
    addUnique(urgent, 'Severe pelvic pain with bleeding needs prompt medical assessment.');
  }

  /* ---------------- urinary ---------------- */
  if (cats.includes('urinary') && (assoc.has('blood') || hasWord(t, 'blood in urine'))) {
    addUnique(urgent, 'Blood in urine needs medical assessment, especially with fever or back pain.');
  }
  if (cats.includes('urinary') && assoc.has('no_urine')) {
    addUnique(emergency, 'Being unable to pass urine needs urgent medical care.');
  }
  if (cats.includes('urinary') && assoc.has('flank') && sevIn === 'severe') {
    addUnique(urgent, 'Severe back or side pain with urine symptoms may be a kidney stone and needs prompt review.');
  }

  /* ---------------- mental health ---------------- */
  if (cats.includes('mental') && assoc.has('self_harm')) {
    addUnique(emergency, 'Thoughts of self-harm need immediate support. Please contact a crisis line or emergency service now.');
  }
  if (
    hasWord(t, 'suicidal') ||
    hasWord(t, 'suicide') ||
    hasWord(t, 'self harm') ||
    hasWord(t, 'kill myself')
  ) {
    addUnique(emergency, 'Thoughts of self-harm need immediate support. Please contact a crisis line or emergency service now.');
  }

  /* ---------------- eye ---------------- */
  if (cats.includes('eye') && assoc.has('vision_loss')) {
    addUnique(emergency, 'Sudden loss of vision needs emergency eye assessment.');
  }
  if (cats.includes('eye') && assoc.has('injury') && sevIn === 'severe') {
    addUnique(urgent, 'An eye injury with severe pain or vision change needs urgent review.');
  }
  if (cats.includes('eye') && hasWord(t, 'chemical') && hasWord(t, 'eye')) {
    addUnique(emergency, 'A chemical injury to the eye needs immediate irrigation and emergency care.');
  }

  /* ---------------- dental / mouth ---------------- */
  if (cats.includes('dental') && assoc.has('swelling')) {
    addUnique(urgent, 'Facial or gum swelling with a tooth problem needs prompt dental review.');
  }
  if (
    cats.includes('dental') &&
    (hasWord(t, 'trouble swallowing') || hasWord(t, 'breathing') || hasWord(t, 'swallowing'))
  ) {
    addUnique(emergency, 'A tooth infection with trouble swallowing or breathing needs emergency care.');
  }
  if (cats.includes('dental') && assoc.has('fever') && assoc.has('swelling')) {
    addUnique(urgent, 'Tooth pain with swelling and fever may be a spreading infection and needs prompt care.');
  }

  /* ---------------- ear / nose / throat ---------------- */
  if (cats.includes('ent') && assoc.has('swallowing')) {
    addUnique(urgent, 'Trouble swallowing with a throat problem needs prompt medical review.');
  }
  if (cats.includes('ent') && assoc.has('breathing')) {
    addUnique(emergency, 'A throat or neck problem with trouble breathing needs emergency care.');
  }

  /* ---------------- skin ---------------- */
  if (cats.includes('skin') && assoc.has('spreading') && assoc.has('fever')) {
    addUnique(urgent, 'A rapidly spreading rash with fever needs prompt medical assessment.');
  }
  if (cats.includes('skin') && assoc.has('pus') && assoc.has('fever')) {
    addUnique(urgent, 'A skin infection with pus and fever needs prompt medical review.');
  }

  /* ---------------- child ---------------- */
  if (cats.includes('child') && (assoc.has('drowsy') || assoc.has('feeding') || assoc.has('breathing'))) {
    addUnique(emergency, 'A child who is very sleepy, not feeding, or struggling to breathe needs emergency care.');
  }

  return { emergency, urgent };
}

export function computeSpecialties(
  cats: Category[],
  patient: PatientContext | null | undefined,
): TriageResult['recommended_specialties'] {
  const scores: Record<string, number> = {};
  const bestCategory = new Map<string, { score: number; cat: Category }>();
  for (const cat of cats) {
    const row = CATEGORY_SPECIALTY_SCORES[cat] ?? {};
    for (const [code, score] of Object.entries(row)) {
      scores[code] = (scores[code] ?? 0) + score;
      const prev = bestCategory.get(code);
      if (!prev || score > prev.score) bestCategory.set(code, { score, cat });
    }
  }

  const reasons = new Map<string, string>();
  for (const [code, best] of bestCategory) reasons.set(code, CATEGORY_REASON[best.cat]);

  const age = patient?.age;
  const gender = (patient?.gender ?? '').trim().toLowerCase();
  const conditions = (patient?.existing_conditions ?? []).map((c) => c.toLowerCase());
  const askingForChild = cats.includes('child');
  const askingForWoman = cats.includes('women');

  if (age !== undefined && age !== null) {
    if (age < 18 || askingForChild) {
      scores.D007 = (scores.D007 ?? 0) + 6;
      reasons.set('D007', 'Child health symptoms');
    } else {
      // An adult's own fever or stomach problem should not surface a pediatrician.
      delete scores.D007;
      reasons.delete('D007');
    }
    if (age >= 60) {
      scores.D001 = (scores.D001 ?? 0) + 3;
      reasons.set('D001', 'General physician familiar with older-adult care');
    }
  }
  if (gender === 'male' && !askingForWoman) {
    delete scores.D004;
    reasons.delete('D004');
  }
  for (const c of conditions) {
    if (c.includes('heart') || c.includes('hypertension') || c.includes('blood pressure') || c.includes('bp')) {
      scores.D002 = (scores.D002 ?? 0) + 4;
      scores.D001 = (scores.D001 ?? 0) + 2;
      reasons.set('D002', 'Also considers your heart or blood pressure history');
    }
    if (c.includes('diabet')) {
      scores.D010 = (scores.D010 ?? 0) + 4;
      scores.D001 = (scores.D001 ?? 0) + 2;
      reasons.set('D010', 'Also considers your diabetes history');
    }
    if (c.includes('asthma') || c.includes('lung')) {
      scores.D009 = (scores.D009 ?? 0) + 4;
      reasons.set('D009', 'Also considers your asthma or lung history');
    }
  }

  if (cats.length === 0) {
    scores.D001 = (scores.D001 ?? 0) + 8;
    reasons.set('D001', 'General assessment');
  }

  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const maxScore = sorted.length ? sorted[0][1] : 1;
  return sorted.map(([code, sc]) => ({
    code,
    specialty: SPECIALTY_BY_CODE[code]?.name ?? code,
    department: SPECIALTY_BY_CODE[code]?.department ?? '',
    relevance: Math.round((sc / maxScore) * 100) / 100,
    reason: reasons.get(code) ?? 'General assessment',
  }));
}

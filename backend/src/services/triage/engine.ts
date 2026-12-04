import {
  Category,
  CATEGORIES,
  CATEGORY_EMOJI,
  CATEGORY_LABEL,
  detectCategories,
  findKeyword,
  hasWord,
  normalizeText,
  QUESTIONS,
  TriageQuestion,
} from './lexicon.js';
import { SPECIALTY_BY_CODE } from '../../constants/specialties.js';
import { computeRisk, computeSpecialties } from './engineHelpers.js';
import {
  AnswerInput,
  ChatTurn,
  PatientContext,
  TriageChatInput,
  TriageQuestionOut,
  TriageResult,
  UrgencyLevel,
} from './engineTypes.js';

const URGENCY_LABEL: Record<UrgencyLevel, string> = {
  green: 'Routine',
  yellow: 'Soon',
  orange: 'Urgent',
  red: 'Emergency',
};

const DISCLAIMER =
  'This is AI-assisted guidance, not a medical diagnosis. Always consult a qualified healthcare professional.';

/* ------------------------- helpers ------------------------- */

function patientTexts(messages: { role: string; text: string }[]): string[] {
  return messages.filter((m) => (m.role === 'patient' || m.role === 'user') && m.text).map((m) => m.text);
}

function wordList(texts: string[]): string {
  return ' ' + normalizeText(texts.join(' ')) + ' ';
}

function answerValue(answers: AnswerInput[], key: string): string | undefined {
  const a = findAnswer(answers, key);
  return a && a.answer !== 'not_sure' ? a.answer : undefined;
}

function findAnswer(answers: AnswerInput[], key: string): AnswerInput | undefined {
  return answers.find((a) => a.key === key || a.key.startsWith(key + '.'));
}

function answerSev(answers: AnswerInput[]): string | undefined {
  return (
    answerValue(answers, 'Q_fever_severity') ??
    answerValue(answers, 'Q_stomach_sev') ??
    answerValue(answers, 'Q_chest_sev') ??
    answerValue(answers, 'Q_breath_sev') ??
    answerValue(answers, 'Q_head_sev') ??
    answerValue(answers, 'Q_bone_sev') ??
    answerValue(answers, 'Q_skin_sev') ??
    answerValue(answers, 'Q_ent_sev') ??
    answerValue(answers, 'Q_women_sev') ??
    answerValue(answers, 'Q_child_sev') ??
    answerValue(answers, 'Q_urinary_sev') ??
    answerValue(answers, 'Q_mental_sev') ??
    answerValue(answers, 'Q_eye_sev') ??
    answerValue(answers, 'Q_dental_sev')
  );
}

function answerOnset(answers: AnswerInput[]): { label: string; days?: number } {
  const v =
    answerValue(answers, 'Q_fever_onset') ??
    answerValue(answers, 'Q_stomach_onset') ??
    answerValue(answers, 'Q_chest_onset') ??
    answerValue(answers, 'Q_head_onset') ??
    answerValue(answers, 'Q_bone_onset') ??
    answerValue(answers, 'Q_skin_onset') ??
    answerValue(answers, 'Q_ent_onset') ??
    answerValue(answers, 'Q_women_onset') ??
    answerValue(answers, 'Q_child_onset') ??
    answerValue(answers, 'Q_urinary_onset') ??
    answerValue(answers, 'Q_mental_onset') ??
    answerValue(answers, 'Q_eye_onset') ??
    answerValue(answers, 'Q_dental_onset');
  if (v === 'today') return { label: 'Started today', days: 0 };
  if (v === 'days_1') return { label: 'Started yesterday', days: 1 };
  if (v === 'days_2_3') return { label: 'Started 2-3 days ago', days: 2 };
  if (v === 'week_more') return { label: 'Been there for more than a week', days: 8 };
  return { label: 'Duration not clear yet' };
}

function collectAssoc(answers: AnswerInput[]): Set<string> {
  const keys = [
    'Q_fever_assoc',
    'Q_chest_assoc',
    'Q_chest_quality',
    'Q_head_assoc',
    'Q_breath_when',
    'Q_breath_fever',
    'Q_breath_blue',
    'Q_bone_cause',
    'Q_bone_assoc',
    'Q_skin_type',
    'Q_skin_assoc',
    'Q_stomach_assoc',
    'Q_ent_assoc',
    'Q_women_assoc',
    'Q_child_fever',
    'Q_child_assoc',
    'Q_urinary_assoc',
    'Q_mental_assoc',
    'Q_eye_assoc',
    'Q_dental_assoc',
  ];
  const out = new Set<string>();
  for (const k of keys) {
    const v = answerValue(answers, k);
    if (v) out.add(v);
  }
  return out;
}

const SIMPLE_NOT_SURE_TEXT = 'I don\'t know';

const CATEGORY_FALLBACK_MAP: Record<string, Category> = {
  fever: 'fever',
  cough: 'breathing',
  stomach_pain: 'stomach',
  body_pain: 'bone',
  skin_problem: 'skin',
  urinary: 'urinary',
  mental: 'mental',
  eye: 'eye',
  dental: 'dental',
};

/* ------------------- free-text answer extraction ------------------- */
/* If the user already told us the answer in their own words, do not
   ask the question again. Answers extracted from text never override
   explicit answers sent by the client. */

function anyWord(text: string, words: string[]): boolean {
  return words.some((w) => findKeyword(text, w) !== -1);
}

const SEVERITY_WORDS: [string[], string][] = [
  [['very bad', 'severe', 'unbearable', 'too much', 'worst', '10 out of 10', '10/10', 'can barely', 'screaming', 'extremely bad', 'excruciating', 'agony', '8 out of 10', '9 out of 10', '8/10', '9/10', 'cannot move', "can't move"], 'severe'],
  [['moderate', 'medium', 'somewhat', 'manageable', '6 out of 10', '7 out of 10', '6/10', '7/10'], 'medium'],
  [['a little', 'slight', 'mild', 'not much', 'very mild', '1 out of 10', '2 out of 10', '3 out of 10', '1/10', '2/10', '3/10'], 'little'],
];

const ONSET_WORDS: [string[], string][] = [
  [['just now', 'right now', 'today', 'just started', 'since morning', 'this morning', 'since last night'], 'today'],
  [['yesterday', 'since yesterday', 'one day', '1 day'], 'days_1'],
  [['couple of days', 'two days', '2 days', 'three days', '3 days', 'four days', '4 days', 'five days', '5 days', 'few days', 'several days', 'many days'], 'days_2_3'],
  [['week', 'weeks', 'month', 'months', 'long time', 'years'], 'week_more'],
];

const ASSOC_WORDS: Record<string, string[]> = {
  sweating: ['sweating', 'sweat', 'sweaty', 'paseena'],
  arm_jaw: ['arm pain', 'jaw pain', 'arm', 'jaw', 'shoulder'],
  breathing: ['breathless', 'breathing', 'breath', 'saans', 'dikkubadi'],
  chills: ['chills', 'shivering', 'shiver', 'thanda'],
  body_ache: ['body ache', 'body pain', 'bodyache'],
  vision: ['blurred vision', 'double vision', 'vision', 'blurred'],
  vision_loss: ['vision loss', 'lost vision', 'cannot see', 'blind'],
  weak: ['weak', 'weakness', 'numb', 'numbness', 'kamjori'],
  vomit: ['vomit', 'vomiting', 'throwing up', 'ulti', 'kakkulu', 'vantulu'],
  diarrhoea: ['diarrhoea', 'diarrhea', 'loose motion', 'loose stool', 'dast'],
  fall: ['fell', 'fall', 'injury', 'injured', 'chot', 'gir', 'padipoya'],
  rash: ['rash', 'rashes', 'dappulu'],
  allergy: ['allergy', 'itching', 'itch', 'durada', 'kharish'],
  wound: ['wound', 'cut', 'ghav', 'gayam'],
  burn: ['burn', 'burned', 'burning', 'jala'],
  rest: ['rest', 'resting'],
  sleep: ['sleep', 'sleeping', 'cannot sleep', 'insomnia', 'not sleeping'],
  activity: ['walking', 'working', 'walk'],
  fever_cough: ['fever', 'cough', 'khansi', 'jwaram', 'gummam', 'cold'],
  no_fever: ['no fever', 'no cough'],
  fever: ['fever', 'temperature', 'bukhar', 'jwaram'],
  upper: ['upper', 'upper stomach'],
  lower: ['lower', 'lower stomach'],
  whole: ['whole', 'full stomach'],
  blood: ['blood', 'bleeding'],
  blood_urine: ['blood in urine', 'blood while urinating', 'blood in pee'],
  burning: ['burning urine', 'burning when passing urine', 'burning while peeing', 'painful urination'],
  flank: ['flank', 'side pain', 'back pain', 'kidney pain'],
  no_urine: ['no urine', 'cannot pass urine', 'not passing urine'],
  low_mood: ['low mood', 'depressed', 'depression', 'sad', 'hopeless', 'loss of interest'],
  anxiety: ['anxiety', 'anxious', 'panic', 'panic attack', 'stress'],
  self_harm: ['suicidal', 'suicide', 'self harm', 'self-harm', 'kill myself', 'end my life'],
  spreading: ['spreading', 'spread', 'getting bigger'],
  pus: ['pus', 'discharge', 'oozing'],
  painful: ['very painful', 'painful', 'hurts a lot'],
  swelling: ['swelling', 'swollen', 'sujan'],
  deformity: ['deformed', 'bent', 'deformity', 'looks bent'],
  cannot_move: ['cannot move', "can't move", 'unable to move'],
  numbness: ['numb', 'numbness', 'tingling'],
  tooth_pain: ['tooth pain', 'toothache', 'dant dard', 'pallu noppi'],
  bleeding_gums: ['bleeding gums', 'gum bleeding', 'gums bleed'],
  swallowing: ['trouble swallowing', 'difficulty swallowing', 'cannot swallow', 'painful swallowing'],
  ear_discharge: ['ear discharge', 'fluid from ear', 'pus from ear'],
  pregnant: ['pregnant', 'pregnancy', 'garbh', 'garabham'],
  bleeding: ['bleeding', 'blood'],
  discharge: ['discharge', 'white discharge'],
  severe_pain: ['severe pain', 'very severe pain', 'unbearable pain'],
  drowsy: ['drowsy', 'very sleepy', 'hard to wake', 'unconscious', 'lethargic'],
  feeding: ['not feeding', 'not eating', 'refusing food', 'refusing feed', 'poor feeding'],
  eye_pain: ['eye pain', 'pain in eye', 'painful eye'],
  redness: ['red eye', 'redness', 'red eyes'],
  injury: ['injury', 'hurt', 'something in eye', 'chemical in eye'],
  tooth_swelling: ['swollen gum', 'gum swelling', 'face swelling', 'facial swelling'],
  pressure: ['pressure', 'tightness', 'heaviness', 'heavy'],
  sharp_breath: ['sharp', 'worse when breathing', 'worse on breathing', 'pleuritic'],
  constant: ['constant', 'always there', 'continuous'],
};

const SEV_KEY_BY_CAT: Record<Category, string> = {
  fever: 'Q_fever_severity',
  stomach: 'Q_stomach_sev',
  chest: 'Q_chest_sev',
  breathing: 'Q_breath_sev',
  head: 'Q_head_sev',
  bone: 'Q_bone_sev',
  skin: 'Q_skin_sev',
  ent: 'Q_ent_sev',
  women: 'Q_women_sev',
  child: 'Q_child_sev',
  urinary: 'Q_urinary_sev',
  mental: 'Q_mental_sev',
  eye: 'Q_eye_sev',
  dental: 'Q_dental_sev',
};

const ONSET_KEY_BY_CAT: Partial<Record<Category, string>> = {
  fever: 'Q_fever_onset',
  stomach: 'Q_stomach_onset',
  chest: 'Q_chest_onset',
  head: 'Q_head_onset',
  bone: 'Q_bone_onset',
  skin: 'Q_skin_onset',
  ent: 'Q_ent_onset',
  women: 'Q_women_onset',
  child: 'Q_child_onset',
  urinary: 'Q_urinary_onset',
  mental: 'Q_mental_onset',
  eye: 'Q_eye_onset',
  dental: 'Q_dental_onset',
};

const ASSOC_KEYS_BY_CAT: Partial<Record<Category, Record<string, string[]>>> = {
  fever: { Q_fever_assoc: ['chills', 'body_ache', 'breathing'] },
  chest: { Q_chest_assoc: ['sweating', 'arm_jaw', 'breathing'], Q_chest_quality: ['pressure', 'sharp_breath', 'burning', 'constant'] },
  breathing: {
    Q_breath_when: ['rest', 'activity', 'sleep'],
    Q_breath_fever: ['no_fever', 'fever_cough'],
    Q_breath_blue: ['yes', 'no'],
  },
  head: { Q_head_assoc: ['vision', 'weak', 'vomit'] },
  bone: { Q_bone_cause: ['fall'], Q_bone_assoc: ['swelling', 'deformity', 'numbness', 'cannot_move'] },
  skin: { Q_skin_type: ['rash', 'allergy', 'wound', 'burn'], Q_skin_assoc: ['spreading', 'fever', 'painful', 'pus'] },
  stomach: { Q_stomach_loc: ['upper', 'lower', 'whole'], Q_stomach_assoc: ['vomiting', 'diarrhoea', 'blood', 'fever'] },
  ent: { Q_ent_assoc: ['fever', 'swallowing', 'ear_discharge', 'breathing'] },
  women: { Q_women_assoc: ['pregnant', 'bleeding', 'discharge', 'severe_pain'] },
  child: { Q_child_fever: ['no_fever', 'fever'], Q_child_assoc: ['drowsy', 'feeding', 'rash', 'breathing'] },
  urinary: { Q_urinary_assoc: ['burning', 'blood', 'flank', 'no_urine'] },
  mental: { Q_mental_assoc: ['low_mood', 'anxiety', 'sleep', 'self_harm'] },
  eye: { Q_eye_assoc: ['vision_loss', 'eye_pain', 'redness', 'injury'] },
  dental: { Q_dental_assoc: ['tooth_pain', 'swelling', 'bleeding_gums', 'fever'] },
};

function extractAnswers(texts: string[], cats: Category[]): AnswerInput[] {
  if (texts.length === 0) return [];
  const t = wordList(texts);
  const out: AnswerInput[] = [];
  const push = (key: string, answer: string) => out.push({ key, answer, rephrased: false, from_text: true });

  let sev: string | undefined;
  for (const [words, val] of SEVERITY_WORDS) {
    if (anyWord(t, words)) {
      sev = val;
      break;
    }
  }
  if (sev) for (const cat of cats) push(SEV_KEY_BY_CAT[cat], sev);

  let onset: string | undefined;
  for (const [words, val] of ONSET_WORDS) {
    if (anyWord(t, words)) {
      onset = val;
      break;
    }
  }
  if (onset) {
    for (const cat of cats) {
      const key = ONSET_KEY_BY_CAT[cat];
      if (key) push(key, onset);
    }
  }

  for (const cat of cats) {
    const assocMap = ASSOC_KEYS_BY_CAT[cat] ?? {};
    for (const [qkey, ids] of Object.entries(assocMap)) {
      for (const id of ids) {
        const words = ASSOC_WORDS[id];
        if (words && anyWord(t, words)) push(qkey, id);
      }
    }
  }
  return out;
}

function mergeAnswers(answers: AnswerInput[], extracted: AnswerInput[]): AnswerInput[] {
  const merged = [...answers];
  for (const e of extracted) {
    const exists = merged.some((a) => a.key === e.key || a.key.startsWith(e.key + '.'));
    if (!exists) merged.push(e);
  }
  return merged;
}

function answeredValuesFor(answers: AnswerInput[], key: string): Set<string> {
  const out = new Set<string>();
  for (const a of answers) {
    if (a.key === key || a.key.startsWith(key + '.')) {
      if (a.answer !== 'not_sure') out.add(a.answer);
    }
  }
  return out;
}

function buildCategoryFallbackQuestion(simple: boolean): TriageQuestionOut {
  const options = [
    { id: 'fever', emoji: 'fever', text: 'Fever' },
    { id: 'cough', emoji: 'lungs', text: 'Cough or cold' },
    { id: 'stomach_pain', emoji: 'stomach', text: 'Stomach pain' },
    { id: 'body_pain', emoji: 'bone', text: 'Body pain or injury' },
    { id: 'skin_problem', emoji: 'sun', text: 'Skin problem' },
    { id: 'urinary', emoji: 'water', text: 'Urine problem' },
    { id: 'mental', emoji: 'happy', text: 'Mental health' },
    { id: 'eye', emoji: 'eye', text: 'Eye problem' },
    { id: 'dental', emoji: 'tooth', text: 'Tooth problem' },
    { id: 'dk', emoji: 'question', text: simple ? SIMPLE_NOT_SURE_TEXT : 'I don\'t know' },
  ];
  return {
    id: 'category_fallback',
    key: 'category_fallback',
    text: simple
      ? 'Tap the picture that is closest to your problem. Or tap "I don\'t know".'
      : 'Can you tell us a little more? Which of these is closest to your problem?',
    rephrased: false,
    options: options.map((o) => ({ ...o, key: 'category_fallback.' + o.id })),
  };
}

/* ------------------------- symptom extraction ------------------------- */

const SYMPTOM_PHRASES: { cat: string; phrase: string }[] = [
  { cat: 'bone', phrase: 'knee pain' },
  { cat: 'bone', phrase: 'back pain' },
  { cat: 'bone', phrase: 'joint pain' },
  { cat: 'bone', phrase: 'leg pain' },
  { cat: 'bone', phrase: 'arm pain' },
  { cat: 'bone', phrase: 'fracture' },
  { cat: 'bone', phrase: 'injury' },
  { cat: 'chest', phrase: 'chest pain' },
  { cat: 'chest', phrase: 'palpitations' },
  { cat: 'head', phrase: 'headache' },
  { cat: 'head', phrase: 'dizziness' },
  { cat: 'head', phrase: 'blurred vision' },
  { cat: 'head', phrase: 'numbness' },
  { cat: 'head', phrase: 'weakness' },
  { cat: 'head', phrase: 'slurred speech' },
  { cat: 'breathing', phrase: 'cough' },
  { cat: 'breathing', phrase: 'difficulty breathing' },
  { cat: 'breathing', phrase: 'shortness of breath' },
  { cat: 'breathing', phrase: 'wheezing' },
  { cat: 'stomach', phrase: 'stomach pain' },
  { cat: 'stomach', phrase: 'nausea' },
  { cat: 'stomach', phrase: 'vomiting' },
  { cat: 'stomach', phrase: 'diarrhoea' },
  { cat: 'stomach', phrase: 'constipation' },
  { cat: 'stomach', phrase: 'heartburn' },
  { cat: 'fever', phrase: 'fever' },
  { cat: 'fever', phrase: 'chills' },
  { cat: 'fever', phrase: 'body ache' },
  { cat: 'skin', phrase: 'rash' },
  { cat: 'skin', phrase: 'itching' },
  { cat: 'skin', phrase: 'wound' },
  { cat: 'skin', phrase: 'burn' },
  { cat: 'ent', phrase: 'sore throat' },
  { cat: 'ent', phrase: 'ear pain' },
  { cat: 'ent', phrase: 'runny nose' },
  { cat: 'ent', phrase: 'hearing' },
  { cat: 'women', phrase: 'period pain' },
  { cat: 'women', phrase: 'vaginal bleeding' },
  { cat: 'urinary', phrase: 'burning urine' },
  { cat: 'urinary', phrase: 'blood in urine' },
  { cat: 'urinary', phrase: 'frequent urination' },
  { cat: 'urinary', phrase: 'flank pain' },
  { cat: 'urinary', phrase: 'kidney pain' },
  { cat: 'mental', phrase: 'anxiety' },
  { cat: 'mental', phrase: 'panic attack' },
  { cat: 'mental', phrase: 'low mood' },
  { cat: 'mental', phrase: 'insomnia' },
  { cat: 'mental', phrase: 'suicidal thoughts' },
  { cat: 'eye', phrase: 'eye pain' },
  { cat: 'eye', phrase: 'red eye' },
  { cat: 'eye', phrase: 'vision loss' },
  { cat: 'eye', phrase: 'blurred vision' },
  { cat: 'dental', phrase: 'tooth pain' },
  { cat: 'dental', phrase: 'gum pain' },
  { cat: 'dental', phrase: 'bleeding gums' },
  { cat: 'dental', phrase: 'tooth swelling' },
];

function extractSymptoms(texts: string[]): { name: string; category: string }[] {
  const t = wordList(texts);
  const out: { name: string; category: string }[] = [];
  for (const row of SYMPTOM_PHRASES) {
    if (findKeyword(t, row.phrase) !== -1) {
      out.push({ name: row.phrase, category: row.cat });
    }
  }
  return out;
}

/* ------------------------- public result helpers ------------------------- */

const SEVERITIES: Record<string, string> = { mild: 'Mild', moderate: 'Moderate', severe: 'Severe' };

function toOut(q: TriageQuestion, rephrased: boolean, simple: boolean, answeredValues?: Set<string>): TriageQuestionOut {
  const text = simple || rephrased ? q.simplePrompt : q.prompt;
  return {
    id: q.id,
    key: q.id,
    text,
    rephrased,
    options: q.options
      .filter((o) => !answeredValues?.has(o.id))
      .map((o) => ({
        id: o.id,
        key: q.id + '.' + o.id,
        text: o.id === 'not_sure' && simple ? SIMPLE_NOT_SURE_TEXT : o.text,
        emoji: o.emoji,
      })),
  };
}

export function buildCategoryQuestion(simple = false): TriageQuestionOut {
  const options: TriageQuestionOut['options'] = CATEGORIES.map((c) => ({
    id: c,
    key: 'category.' + c,
    text: CATEGORY_LABEL[c],
    emoji: CATEGORY_EMOJI[c],
  }));
  options.push({
    id: 'not_sure',
    key: 'category.not_sure',
    text: simple ? SIMPLE_NOT_SURE_TEXT : 'I am not sure',
    emoji: 'question',
  });
  return {
    id: 'category',
    key: 'category',
    text: simple
      ? 'Tap the picture that is closest to your problem. If none fits, tap "I don\'t know".'
      : 'What problem are you having?',
    rephrased: false,
    options,
  };
}

const SIMPLE_REASONS: Record<string, string> = {
  red: 'Go to a hospital right now. This is an emergency. Do not wait.',
  orange: 'See a doctor today. Do not wait long.',
  yellow: 'See a doctor in the next day or two.',
  green: 'No hurry. You can see a doctor when it is convenient for you.',
};

const SIMPLE_FALLBACK_REASON =
  'See a general doctor (family doctor). They will check you and tell you what to do.';

const HOME_STEPS: Record<string, string[]> = {
  fever: [
    'Rest and drink water often.',
    'Keep the room cool and wear light clothes.',
    'See a doctor if the fever lasts more than two days, gets very high, or comes with a stiff neck, rash, confusion, or trouble breathing.',
  ],
  stomach: [
    'Take small sips of water and eat plain food if you can.',
    'Rest until the pain settles.',
    'See a doctor if the pain is severe, you cannot keep fluids down, or there is blood.',
  ],
  chest: [
    'Stop strenuous activity and rest.',
    'Do not ignore chest pain that comes with sweating, arm or jaw pain, or breathlessness.',
    'Seek emergency care now if the pain is severe, crushing, or getting worse.',
  ],
  breathing: [
    'Sit upright and stay calm.',
    'Avoid smoke, dust and heavy activity.',
    'Seek emergency care if you cannot speak, your lips turn blue, or you feel faint.',
  ],
  head: [
    'Rest in a quiet room and drink water.',
    'See a doctor if the headache is sudden and severe, or comes with vision changes, weakness, or a stiff neck.',
  ],
  bone: [
    'Rest the injured area and avoid putting weight on it.',
    'Use a cold pack for 15-20 minutes at a time.',
    'See a doctor if you cannot move it, it looks bent, or the pain is severe.',
  ],
  skin: [
    'Keep the area clean and dry.',
    'Avoid scratching or applying unknown creams.',
    'See a doctor if it spreads quickly, becomes very painful, or comes with fever.',
  ],
  ent: [
    'Rest, drink water, and avoid smoke and dust.',
    'See a doctor if swallowing becomes hard, the pain is only on one side, or it is not better in a few days.',
  ],
  women: [
    'Rest and use a warm pack for cramps if that helps.',
    'Track the bleeding and pain.',
    'See a doctor if you are pregnant and bleeding, or the pain is severe.',
  ],
  child: [
    'Offer small amounts of fluids often.',
    'Keep the child comfortable and check on them regularly.',
    'Seek care if the child is very sleepy, not feeding, or breathing fast.',
  ],
  urinary: [
    'Drink plenty of water unless your doctor told you to limit fluids.',
    'Do not hold urine for long periods.',
    'See a doctor if there is blood, fever, or severe back or side pain.',
  ],
  mental: [
    'Take slow breaths and reach out to someone you trust.',
    'Keep a regular sleep and meal routine.',
    'If you ever have thoughts of harming yourself, contact a crisis line or emergency service right away.',
  ],
  eye: [
    'Do not rub the eye.',
    'Remove contact lenses and avoid eye makeup until it settles.',
    'Seek urgent care for sudden vision loss, severe pain, or a chemical injury.',
  ],
  dental: [
    'Rinse with warm salt water and keep the mouth clean.',
    'Avoid very hot, cold or sweet food on the painful tooth.',
    'See a dentist if there is swelling, fever, or the pain is severe.',
  ],
  general: [
    'Rest and drink water.',
    'See a doctor if it gets worse, spreads, or is not better in two days.',
  ],
};

const POSSIBLE_CAUSES: Record<string, { name: string; note: string }[]> = {
  fever: [
    { name: 'Viral infection', note: 'Common with fever, body ache and tiredness.' },
    { name: 'Bacterial infection', note: 'May need tests if the fever is high or lasts more than 2-3 days.' },
    { name: 'Heat exhaustion', note: 'Possible after heat exposure or not drinking enough fluids.' },
  ],
  stomach: [
    { name: 'Indigestion or acid reflux', note: 'Often causes burning or upper-stomach discomfort.' },
    { name: 'Gastroenteritis or food poisoning', note: 'Often comes with nausea, vomiting or loose motions.' },
    { name: 'Appendicitis or gallbladder problem', note: 'Considered when pain is severe or on the lower-right side.' },
  ],
  chest: [
    { name: 'Muscle strain or chest-wall pain', note: 'Often worse when pressing or moving the chest.' },
    { name: 'Acid reflux', note: 'Can cause burning chest pain, often after meals.' },
    { name: 'Heart or lung problem', note: 'Needs urgent assessment when pain comes with sweating, breathlessness or arm/jaw pain.' },
  ],
  breathing: [
    { name: 'Viral cold or chest infection', note: 'Common with cough, fever and congestion.' },
    { name: 'Asthma or allergy flare', note: 'Often causes wheezing or tightness.' },
    { name: 'Heart or lung problem', note: 'Needs urgent review if breathlessness happens at rest.' },
  ],
  head: [
    { name: 'Tension headache or migraine', note: 'Common with stress, screen time or poor sleep.' },
    { name: 'Dehydration or low sleep', note: 'Can cause dizziness and throbbing pain.' },
    { name: 'Stroke or nerve problem', note: 'Considered when there is weakness, numbness, slurred speech or vision change.' },
  ],
  bone: [
    { name: 'Sprain or muscle strain', note: 'Common after twisting or overuse.' },
    { name: 'Fracture', note: 'Possible after a fall, especially if you cannot move the limb.' },
    { name: 'Arthritis or joint problem', note: 'More likely with long-standing pain and stiffness.' },
  ],
  skin: [
    { name: 'Allergy or contact dermatitis', note: 'Often itchy and linked to a new product or food.' },
    { name: 'Eczema or psoriasis', note: 'Can cause dry, scaly or inflamed patches.' },
    { name: 'Fungal or bacterial infection', note: 'More likely if it spreads, oozes or comes with fever.' },
  ],
  ent: [
    { name: 'Common cold or sinus infection', note: 'Often causes a blocked nose and facial pressure.' },
    { name: 'Throat or tonsil infection', note: 'Common with sore throat and fever.' },
    { name: 'Ear infection', note: 'Can cause ear pain, discharge or reduced hearing.' },
  ],
  women: [
    { name: 'Menstrual cramps', note: 'Common around periods and usually settles.' },
    { name: 'Hormonal imbalance', note: 'Can cause irregular or heavy periods.' },
    { name: 'Pelvic infection or pregnancy problem', note: 'Needs review if there is bleeding, severe pain or fever.' },
  ],
  child: [
    { name: 'Viral fever', note: 'Common in children and usually improves in a few days.' },
    { name: 'Ear or throat infection', note: 'Often comes with fever, crying or poor feeding.' },
    { name: 'Stomach infection', note: 'Common with vomiting or loose motions.' },
  ],
  urinary: [
    { name: 'Urinary tract infection', note: 'Often causes burning, urgency and frequent urination.' },
    { name: 'Kidney stone', note: 'Can cause severe back or side pain.' },
    { name: 'Dehydration or kidney problem', note: 'Needs review if there is blood, fever or very little urine.' },
  ],
  mental: [
    { name: 'Stress or anxiety', note: 'Can affect sleep, appetite and concentration.' },
    { name: 'Depression or low mood', note: 'Persistent low mood or loss of interest deserves support.' },
    { name: 'Sleep or panic problem', note: 'A doctor or counsellor can help build a plan.' },
  ],
  eye: [
    { name: 'Eye infection or conjunctivitis', note: 'Often causes redness, discharge or itching.' },
    { name: 'Dry eye or allergy', note: 'Common with screen use, dust or seasonal allergy.' },
    { name: 'Glaucoma or retinal problem', note: 'Needs urgent review for sudden vision loss or severe pain.' },
  ],
  dental: [
    { name: 'Tooth decay or cavity', note: 'Common with pain on hot, cold or sweet food.' },
    { name: 'Gum infection', note: 'Can cause bleeding, swelling or bad breath.' },
    { name: 'Tooth abscess', note: 'Needs prompt care if there is facial swelling or fever.' },
  ],
  general: [
    { name: 'A minor or self-limiting illness', note: 'Many symptoms settle with rest and time.' },
    { name: 'An infection or inflammation', note: 'A doctor can check if tests or treatment are needed.' },
  ],
};

function buildNextSteps(setting: 'home' | 'doctor' | 'emergency', specialty: string, simple: boolean): string[] {
  if (setting === 'emergency') {
    return [
      'Call your local emergency number or go to the nearest emergency department now.',
      'Do not drive yourself if you feel faint, breathless or confused.',
      'Take your medicine list and ID with you.',
    ];
  }
  if (setting === 'doctor') {
    return [
      simple ? `Book a ${specialty}.` : `Book a ${specialty} appointment.`,
      'Carry this summary and a list of your medicines.',
      'Go to emergency care if any warning sign gets worse.',
    ];
  }
  return [
    'Follow the home-care steps above.',
    'Check your symptoms again in 24-48 hours.',
    `Book a ${specialty} appointment if it does not improve.`,
  ];
}

const CARE_LINE = {
  home: 'Look after this at home unless it gets worse.',
  doctor: 'Book a doctor appointment.',
  emergency: 'This needs urgent care, not a routine home plan.',
};

function withCare(result: TriageResult, texts: string[], cats: string[], simple: boolean): TriageResult {
  const urgency = result.urgency.level;
  const setting = urgency === 'red' ? 'emergency' : urgency === 'orange' || urgency === 'yellow' ? 'doctor' : 'home';
  const steps = setting === 'home' ? [...(HOME_STEPS[cats[0] ?? ''] ?? HOME_STEPS.general)] : [];
  const reason =
    setting === 'home' && !simple
      ? `This looks like something you can look after at home for now. ${result.reason}`.trim()
      : result.reason;
  const said = texts.map((text) => text.trim()).filter(Boolean).join(' ');
  const names =
    result.symptoms.map((item) => item.name).filter(Boolean).join(', ') || cats.join(', ') || 'not named';
  const specialty = result.recommended_specialties[0]?.specialty || 'General Physician';
  const warnings = result.warning_signs.join(' ') || 'None reported.';
  return {
    ...result,
    reason,
    care: { setting, steps },
    possible_causes: (POSSIBLE_CAUSES[cats[0] ?? ''] ?? POSSIBLE_CAUSES.general).slice(0, 3),
    next_steps: buildNextSteps(setting, specialty, simple),
    ai_summary:
      `Patient said: ${said || 'No description yet.'} ` +
      `Symptoms: ${names}. Severity: ${result.severity.label}. Duration: ${result.duration.label}. ` +
      `Decision: ${CARE_LINE[setting]} ` +
      `Suggested specialty: ${specialty}. Warning signs: ${warnings}`,
  };
}

function buildFallbackGeneral(simple: boolean): TriageResult {
  return withCare(
    {
      symptoms: [],
      duration: { label: simple ? 'Not clear yet' : 'Duration not clear yet' },
      severity: { level: 'mild', label: 'Mild' },
      urgency: { level: 'green', label: 'Routine' },
      recommended_specialties: [
        {
          code: 'D001',
          specialty: 'General Physician',
          department: 'General Medicine',
          relevance: 1,
        },
      ],
      emergency_flag: false,
      warning_signs: [],
      reason: simple
        ? SIMPLE_FALLBACK_REASON
        : 'Since we could not identify a specific problem, we recommend starting with a general physician who can guide you further.',
      disclaimer: DISCLAIMER,
      care: { setting: 'home', steps: [] },
      ai_summary: '',
    },
    [],
    [],
    simple,
  );
}

function buildResult(
  cats: Category[],
  answers: AnswerInput[],
  texts: string[],
  patient: PatientContext | null | undefined,
  simple: boolean,
): TriageResult {
  const assoc = collectAssoc(answers);
  const sevRaw = answerSev(answers);
  const onset = answerOnset(answers);
  const risk = computeRisk(cats, assoc, texts, sevRaw);
  const warnSigns = [...risk.emergency, ...risk.urgent];

  const map: Record<string, 'mild' | 'moderate' | 'severe'> = {
    little: 'mild',
    medium: 'moderate',
    severe: 'severe',
  };
  const sevLevel = sevRaw && map[sevRaw] ? map[sevRaw] : 'moderate';

  const criticalCats = cats.includes('chest') || cats.includes('breathing');
  let urgency: UrgencyLevel = 'green';
  if (risk.emergency.length > 0) urgency = 'red';
  else if (risk.urgent.length > 0) urgency = 'orange';
  else if (sevLevel === 'severe') urgency = criticalCats ? 'red' : 'orange';
  else if (criticalCats && sevLevel === 'moderate') urgency = 'orange';
  else if (criticalCats) urgency = 'yellow';
  else if (sevLevel === 'moderate') urgency = 'yellow';
  else if (onset.days !== undefined && onset.days >= 8) urgency = 'yellow';

  let reason = 'Your symptoms can usually be handled with a routine appointment.';
  if (urgency === 'red') {
    reason =
      'Your symptoms may require immediate medical attention. Please seek emergency medical care now.';
  } else if (urgency === 'orange') {
    reason = 'Your symptoms should be evaluated by a healthcare professional promptly.';
  } else if (urgency === 'yellow') {
    reason =
      'You should seek medical evaluation relatively soon. Consider booking an appointment within the next day or two.';
  }
  if (simple) reason = SIMPLE_REASONS[urgency];

  return withCare(
    {
      symptoms: extractSymptoms(texts),
      duration: onset,
      severity: { level: sevLevel, label: SEVERITIES[sevLevel] },
      urgency: { level: urgency, label: URGENCY_LABEL[urgency] },
      recommended_specialties: computeSpecialties(cats, patient),
      emergency_flag: urgency === 'red',
      warning_signs: warnSigns,
      reason,
      disclaimer: DISCLAIMER,
      care: { setting: 'home', steps: [] },
      ai_summary: '',
    },
    texts,
    cats,
    simple,
  );
}

/**
 * Main adaptive conversation driver.
 * Returns either the next single question, or the final triage result
 * when enough information has been collected.
 */
export function nextChatTurn(input: TriageChatInput): ChatTurn {
  const simple = input.simple === true;
  const texts = patientTexts(input.messages);
  const answers = input.answers ?? [];
  let cats = detectCategories(texts);

  if (cats.length === 0 && answers.length === 0) {
    return { type: 'question', question: buildCategoryQuestion(simple), done: false };
  }

  const catAnswer = findAnswer(answers, 'category');
  if (catAnswer && catAnswer.answer !== 'not_sure') {
    const chosen = catAnswer.answer as Category;
    if (!cats.includes(chosen)) cats = [chosen, ...cats];
  }
  if (cats.length === 0 && catAnswer && catAnswer.answer === 'not_sure') {
    const fallbackAnswer = findAnswer(answers, 'category_fallback');
    if (!fallbackAnswer) {
      return { type: 'question', question: buildCategoryFallbackQuestion(simple), done: false };
    }
    const mapped = CATEGORY_FALLBACK_MAP[fallbackAnswer.answer];
    if (!mapped) {
      return { type: 'result', triage: buildFallbackGeneral(simple) };
    }
    cats = [mapped];
  }

  const allAnswers = mergeAnswers(answers, extractAnswers(texts, cats));
  const assoc = collectAssoc(allAnswers);
  const sevRaw = answerSev(allAnswers);
  const risk = computeRisk(cats, assoc, texts, sevRaw);
  const warnSigns = [...risk.emergency, ...risk.urgent];
  const highRisk = cats.filter((c) => c === 'chest' || c === 'head' || c === 'breathing');
  if (warnSigns.length > 0 && highRisk.length > 0) {
    return { type: 'result', triage: buildResult(cats, allAnswers, texts, input.patient, simple) };
  }

  /* Multi-select "anything else?" questions: if the user already named one
     symptom, still ask and just hide the option they already picked. */
  const MULTI_ASSOC_KEYS = new Set([
    'Q_fever_assoc',
    'Q_chest_assoc',
    'Q_head_assoc',
    'Q_stomach_assoc',
    'Q_skin_assoc',
    'Q_bone_assoc',
    'Q_ent_assoc',
    'Q_women_assoc',
    'Q_child_assoc',
    'Q_urinary_assoc',
    'Q_mental_assoc',
    'Q_eye_assoc',
    'Q_dental_assoc',
  ]);

  let index = 0;
  let found: ChatTurn | null = null;
  while (found === null) {
    let progressed = false;
    for (const cat of cats) {
      const list = QUESTIONS[cat];
      if (index < list.length) {
        progressed = true;
        const q = list[index];
        const prev = findAnswer(allAnswers, q.id);
        const answeredValues = answeredValuesFor(allAnswers, q.id);
        if (prev && prev.answer === 'not_sure' && !prev.rephrased) {
          found = { type: 'question', question: toOut(q, true, simple, answeredValues), done: false };
          break;
        }
        if (prev && prev.from_text === true && MULTI_ASSOC_KEYS.has(q.id)) {
          found = { type: 'question', question: toOut(q, false, simple, answeredValues), done: false };
          break;
        }
        if (!prev) {
          found = { type: 'question', question: toOut(q, false, simple, answeredValues), done: false };
          break;
        }
      }
    }
    if (found) break;
    if (!progressed) break;
    index += 1;
  }

  if (found) return found;
  return { type: 'result', triage: buildResult(cats, allAnswers, texts, input.patient, simple) };
}

export { URGENCY_LABEL };
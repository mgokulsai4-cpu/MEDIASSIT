export const CATEGORIES = [
  'fever',
  'stomach',
  'chest',
  'breathing',
  'head',
  'bone',
  'skin',
  'ent',
  'women',
  'child',
  'urinary',
  'mental',
  'eye',
  'dental',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  fever: 'Fever',
  stomach: 'Stomach problem',
  chest: 'Chest or heart',
  breathing: 'Breathing problem',
  head: 'Head or dizziness',
  bone: 'Bone / joint',
  skin: 'Skin',
  ent: 'Ear / nose / throat',
  women: "Women's health",
  child: 'Child health',
  urinary: 'Urine or kidney',
  mental: 'Mental health',
  eye: 'Eye problem',
  dental: 'Tooth or mouth',
};

export const CATEGORY_EMOJI: Record<Category, string> = {
  fever: 'fever',
  stomach: 'stomach',
  chest: 'heart',
  breathing: 'lungs',
  head: 'brain',
  bone: 'bone',
  skin: 'sun',
  ent: 'ear',
  women: 'female',
  child: 'baby',
  urinary: 'water',
  mental: 'happy',
  eye: 'eye',
  dental: 'tooth',
};

const KEYWORDS: Record<Category, string[]> = {
  fever: ['fever', 'feverish', 'temperature', 'temp', 'chills', 'shivering', 'cold', 'body ache', 'bodyache', 'body pain', 'bukhar', 'garmi', 'jwaram', 'jwar', 'gummam', 'dengue', 'malaria', 'typhoid', 'flu', 'influenza', 'covid', 'infection'],
  stomach: ['stomach', 'stomach pain', 'stomach ache', 'stomachache', 'abdomen', 'abdominal', 'belly', 'tummy', 'vomiting', 'vomit', 'throwing up', 'nausea', 'diarrhoea', 'diarrhea', 'loose motion', 'loose stool', 'gas', 'acidity', 'heartburn', 'indigestion', 'constipation', 'poisoning', 'pet dard', 'ulti', 'dast', 'kadupu', 'kadupu noppi', 'kakkulu', 'vantulu', 'gastritis', 'ulcer', 'appendicitis', 'gallbladder', 'liver', 'jaundice', 'food poisoning', 'bloating', 'ibs', 'colitis', 'piles', 'fissure'],
  chest: ['chest', 'chest pain', 'chest tightness', 'chest pressure', 'heart', 'palpitation', 'palpitations', 'cardiac', 'pounding', 'seene', 'chhati', 'dil', 'gunde', 'gundelu', 'eduru', 'angina', 'heart attack', 'chest heaviness', 'chest burning', 'chest discomfort', 'heart pain'],
  breathing: ['breath', 'breathing', 'breathless', 'breathlessness', 'shortness of breath', 'short of breath', 'wheeze', 'wheezing', 'cough', 'coughing', 'suffocating', 'suffocation', 'saans', 'khansi', 'saans lene me dikkat', 'swasam', 'dikkubadi', 'digubadi', 'asthma', 'pneumonia', 'bronchitis', 'copd', 'tuberculosis', 'phlegm', 'sputum', 'whistling'],
  head: ['headache', 'headaches', 'head pain', 'head ache', 'dizzy', 'dizziness', 'vertigo', 'faint', 'fainting', 'numb', 'numbness', 'vision', 'migraine', 'seizure', 'seizures', 'convulsion', 'blurred', 'slurred', 'slurring', 'droop', 'drooping', 'sir dard', 'chakkar', 'behosh', 'kamjori', 'tala noppi', 'tala tippu', 'tala tirugu', 'moorecha', 'stroke', 'paralysis', 'memory loss', 'confusion', 'tremor', 'tremors'],
  bone: ['knee', 'bone', 'joint', 'joints', 'fall', 'fell', 'fracture', 'back pain', 'sprain', 'swell', 'swelling', 'swollen', 'twist', 'injury', 'injured', 'muscle', 'leg', 'arm', 'chot', 'haddi', 'gir', 'moch', 'sujan', 'noppi', 'eluku', 'elukula noppi', 'kaalu', 'cheyyi', 'arthritis', 'sciatica', 'slip disc', 'spondylitis', 'osteoporosis', 'gout'],
  skin: ['rash', 'rashes', 'skin', 'itch', 'itching', 'burn', 'wound', 'boil', 'acne', 'hives', 'kharish', 'daag', 'jala', 'foda', 'ghav', 'durada', 'dappulu', 'gayam', 'gayalu', 'eczema', 'psoriasis', 'fungal', 'ringworm', 'cellulitis', 'abscess', 'dandruff'],
  ent: ['ear', 'ears', 'throat', 'nose', 'runny nose', 'blocked nose', 'stuffy nose', 'hearing', 'sinus', 'tonsil', 'sore throat', 'throat pain', 'kan dard', 'gala', 'naak', 'kan', 'chevi', 'chevi noppi', 'gonthu', 'mukku', 'sinusitis', 'tonsillitis', 'otitis', 'hearing loss', 'tinnitus', 'snoring', 'nose bleed', 'nosebleed', 'trouble swallowing'],
  women: ['period', 'periods', 'pregnancy', 'pregnant', 'menstrual', 'menstruation', 'vaginal', 'cramps', 'mahwari', 'garbh', 'ruthuvu', 'garabham', 'pcod', 'pcos', 'fibroid', 'fibroids', 'menopause', 'white discharge', 'missed period', 'irregular period'],
  child: ['child', 'children', 'baby', 'toddler', 'infant', 'kid', 'bachcha', 'bachhe', 'bache', 'pilla', 'pilladu', 'papa', 'bidda', 'newborn', 'vaccination', 'immunization', 'not feeding', 'not eating'],
  urinary: ['urine', 'urinary', 'urination', 'urinate', 'pee', 'peeing', 'painful urination', 'burning urine', 'frequent urination', 'blood in urine', 'no urine', 'not passing urine', 'kidney', 'kidney pain', 'kidney stone', 'flank pain', 'uti', 'urine infection', 'bladder', 'prostate', 'peshab', 'mutra', 'mutram', 'alludu', 'kidney noppi'],
  mental: ['anxiety', 'anxious', 'depression', 'depressed', 'panic', 'panic attack', 'stress', 'stressed', 'mental', 'mood', 'low mood', 'sad', 'hopeless', 'suicidal', 'suicide', 'self harm', 'self-harm', 'insomnia', 'cannot sleep', 'not sleeping', 'sleep problem', 'hallucination', 'hearing voices', 'ocd', 'ptsd', 'chinta', 'manasika', 'manasika samasya', 'addiction', 'alcohol withdrawal'],
  eye: ['eye', 'eyes', 'eye pain', 'red eye', 'itchy eyes', 'eye infection', 'conjunctivitis', 'cataract', 'glaucoma', 'eye injury', 'dry eye', 'vision loss', 'blurred vision', 'double vision', 'kannu', 'aankh', 'aankhon'],
  dental: ['tooth', 'teeth', 'toothache', 'tooth pain', 'dental', 'gum', 'gums', 'gum pain', 'cavity', 'mouth', 'jaw pain', 'wisdom tooth', 'bleeding gums', 'swollen gum', 'dant', 'daant', 'dant dard', 'pallu', 'pallu noppi'],
};

/**
 * Everyday phrases mapped to the clinical words the matcher understands.
 * Longer phrases must come before their shorter parts.
 */
const NORMALIZATIONS: [string, string][] = [
  ['shortness of breath', 'breath'],
  ['short of breath', 'breath'],
  ['difficulty breathing', 'breath'],
  ['hard to breathe', 'breath'],
  ['trouble breathing', 'breath'],
  ["can't breathe", 'breath'],
  ['cannot breathe', 'breath'],
  ['can not breathe', 'breath'],
  ['unable to breathe', 'breath'],
  ['chest tightness', 'chest pain'],
  ['tightness in chest', 'chest pain'],
  ['pressure in chest', 'chest pain'],
  ['chest pressure', 'chest pain'],
  ['heavy chest', 'chest pain'],
  ['stomach ache', 'stomach pain'],
  ['stomachache', 'stomach pain'],
  ['tummy ache', 'stomach pain'],
  ['loose motions', 'diarrhoea'],
  ['loose motion', 'diarrhoea'],
  ['loose stools', 'diarrhoea'],
  ['loose stool', 'diarrhoea'],
  ['watery stool', 'diarrhoea'],
  ['throwing up', 'vomiting'],
  ['threw up', 'vomiting'],
  ['throw up', 'vomiting'],
  ['puking', 'vomiting'],
  ['puked', 'vomiting'],
  ['high temperature', 'fever'],
  ['high temp', 'fever'],
  ['head pain', 'headache'],
  ['head ache', 'headache'],
  ['body pain', 'body ache'],
  ['sore body', 'body ache'],
  ['whole body pain', 'body ache'],
  ['throat pain', 'sore throat'],
  ['painful swallowing', 'sore throat'],
  ['menstrual cramps', 'period'],
  ['period pain', 'period'],
  ['runny nose', 'nose'],
  ['blocked nose', 'nose'],
  ['stuffy nose', 'nose'],
  ['tooth ache', 'tooth pain'],
  ['pain while passing urine', 'burning urine'],
  ['pain while urinating', 'burning urine'],
  ['burning while peeing', 'burning urine'],
  ['burns when i pass urine', 'burning urine'],
  ['burns when passing urine', 'burning urine'],
  ['burning when i pass urine', 'burning urine'],
  ['burning when passing urine', 'burning urine'],
  ['burns when i pee', 'burning urine'],
  ['burning when i pee', 'burning urine'],
  ['pain when i pass urine', 'burning urine'],
  ['pain when passing urine', 'burning urine'],
  ['pain when i pee', 'burning urine'],
  ['heart attack', 'chest pain'],
  ['chest heaviness', 'chest pain'],
  ['chest discomfort', 'chest pain'],
  ['eye redness', 'red eye'],
  ['cannot pass urine', 'no urine'],
  ['unable to pass urine', 'no urine'],
  ['difficulty swallowing', 'trouble swallowing'],
  ["can't sleep", 'cannot sleep'],
  ['cant sleep', 'cannot sleep'],
  ['feeling low', 'low mood'],
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Lowercase, tidy punctuation and map everyday phrases to canonical words. */
export function normalizeText(input: string): string {
  let text = input
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  for (const [from, to] of NORMALIZATIONS) {
    const pattern = new RegExp(`(^|\\W)${escapeRegExp(from)}(?=\\W|$)`, 'g');
    text = text.replace(pattern, (_match, prefix: string) => `${prefix}${to}`);
  }
  return text.replace(/\s+/g, ' ').trim();
}

function isBoundary(ch: string | undefined): boolean {
  return !ch || ' .,!?;:'.includes(ch);
}

/**
 * Find a keyword at a word boundary, accepting simple plurals such as
 * "headaches", "fevers" and "rashes" so natural sentences still match.
 */
export function findKeyword(text: string, keyword: string): number {
  const haystack = text.startsWith(' ') ? text : ' ' + text + ' ';
  const needle = ' ' + keyword;
  let from = 0;
  while (from <= haystack.length) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) return -1;
    let i = at + needle.length;
    if (haystack.startsWith('es', i)) i += 2;
    else if (haystack[i] === 's') i += 1;
    if (isBoundary(haystack[i])) return at;
    from = at + 1;
  }
  return -1;
}

export function hasWord(text: string, word: string): boolean {
  return findKeyword(text, word) !== -1;
}

export function detectCategories(texts: string[]): Category[] {
  const joined = normalizeText(texts.join(' '));
  const hits: { cat: Category; at: number }[] = [];
  for (const cat of CATEGORIES) {
    for (const kw of KEYWORDS[cat]) {
      const at = findKeyword(joined, kw);
      if (at === -1) continue;
      hits.push({ cat, at });
      break;
    }
  }
  hits.sort((a, b) => a.at - b.at);
  const cats = hits.map((h) => h.cat);

  // "Burning when I pass urine" is a urinary symptom, not a skin burn.
  // Only keep the skin category alongside urinary when there is a clear skin sign.
  if (cats.includes('urinary') && cats.includes('skin')) {
    const strongSkin = ['rash', 'skin', 'itch', 'wound', 'boil', 'acne', 'hives'].some(
      (kw) => findKeyword(joined, kw) !== -1,
    );
    if (!strongSkin) return cats.filter((cat) => cat !== 'skin');
  }
  return cats;
}

/** Why a specialty was suggested, based on the symptom category. */
export const CATEGORY_REASON: Record<Category, string> = {
  fever: 'Fever or infection symptoms',
  stomach: 'Stomach or digestive symptoms',
  chest: 'Chest pain or heart symptoms',
  breathing: 'Breathing or lung symptoms',
  head: 'Headache, dizziness or nerve symptoms',
  bone: 'Bone, joint or injury symptoms',
  skin: 'Skin, rash or wound symptoms',
  ent: 'Ear, nose or throat symptoms',
  women: "Women's health symptoms",
  child: 'Child health symptoms',
  urinary: 'Urine or kidney symptoms',
  mental: 'Mental health or mood symptoms',
  eye: 'Eye or vision symptoms',
  dental: 'Tooth, gum or mouth symptoms',
};

export interface TriageOption {
  id: string;
  emoji: string;
  text: string;
}

export interface TriageQuestion {
  id: string;
  prompt: string;
  simplePrompt: string;
  options: TriageOption[];
}

const OPT_NOT_SURE: TriageOption = { id: 'not_sure', emoji: 'question', text: 'I am not sure' };

function sevOptions(): TriageOption[] {
  return [
    { id: 'little', emoji: 'smile', text: 'A little' },
    { id: 'medium', emoji: 'meh', text: 'Medium' },
    { id: 'severe', emoji: 'frown', text: 'Very bad' },
    OPT_NOT_SURE,
  ];
}

function onsetOptions(): TriageOption[] {
  return [
    { id: 'today', emoji: 'clock', text: 'Today' },
    { id: 'days_2_3', emoji: 'clock', text: '2-3 days ago' },
    { id: 'week_more', emoji: 'hourglass', text: 'More than a week' },
    OPT_NOT_SURE,
  ];
}

export interface QuestionBank extends Record<string, TriageQuestion> {}

export const QUESTIONS: Record<Category, TriageQuestion[]> = {
  fever: [
    {
      id: 'Q_fever_severity',
      prompt: 'How bad do you feel with the fever?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_fever_onset',
      prompt: 'When did the fever start?',
      simplePrompt: 'How long has the fever been there?',
      options: onsetOptions(),
    },
    {
      id: 'Q_fever_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you feel?',
      options: [
        { id: 'chills', emoji: 'snowflake', text: 'Chills or shivering' },
        { id: 'body_ache', emoji: 'tired', text: 'Body ache' },
        { id: 'breathing', emoji: 'lungs', text: 'Trouble breathing' },
        OPT_NOT_SURE,
      ],
    },
  ],
  stomach: [
    {
      id: 'Q_stomach_loc',
      prompt: 'Where does it hurt?',
      simplePrompt: 'Where is the pain? Top, middle, bottom or whole stomach?',
      options: [
        { id: 'upper', emoji: 'arrow-up', text: 'Upper stomach' },
        { id: 'lower', emoji: 'arrow-down', text: 'Lower stomach' },
        { id: 'whole', emoji: 'circle', text: 'Whole stomach' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_stomach_onset',
      prompt: 'When did it start?',
      simplePrompt: 'How long has the pain been there?',
      options: onsetOptions(),
    },
    {
      id: 'Q_stomach_sev',
      prompt: 'How bad is the pain?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_stomach_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you feel?',
      options: [
        { id: 'vomiting', emoji: 'stomach', text: 'Vomiting' },
        { id: 'diarrhoea', emoji: 'water', text: 'Loose motions or diarrhoea' },
        { id: 'blood', emoji: 'alert', text: 'Blood in vomit or stool' },
        { id: 'fever', emoji: 'fever', text: 'Fever' },
        OPT_NOT_SURE,
      ],
    },
  ],
  chest: [
    {
      id: 'Q_chest_sev',
      prompt: 'How bad is the chest pain?',
      simplePrompt: 'How bad is the pain? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_chest_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you feel?',
      options: [
        { id: 'sweating', emoji: 'sweat', text: 'Sweating' },
        { id: 'arm_jaw', emoji: 'hand', text: 'Pain in arm or jaw' },
        { id: 'breathing', emoji: 'lungs', text: 'Trouble breathing' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_chest_onset',
      prompt: 'When did the chest pain start?',
      simplePrompt: 'How long has the pain been there?',
      options: onsetOptions(),
    },
    {
      id: 'Q_chest_quality',
      prompt: 'What does the pain feel like?',
      simplePrompt: 'What does the pain feel like?',
      options: [
        { id: 'pressure', emoji: 'heart', text: 'Pressure or tightness' },
        { id: 'sharp_breath', emoji: 'lungs', text: 'Sharp, worse when breathing' },
        { id: 'burning', emoji: 'fire', text: 'Burning or acid-like' },
        { id: 'constant', emoji: 'alert', text: 'Constant heavy pain' },
        OPT_NOT_SURE,
      ],
    },
  ],
  breathing: [
    {
      id: 'Q_breath_when',
      prompt: 'When do you feel breathless?',
      simplePrompt: 'When do you find it hard to breathe?',
      options: [
        { id: 'rest', emoji: 'bed', text: 'While resting' },
        { id: 'activity', emoji: 'walking', text: 'When walking or working' },
        { id: 'sleep', emoji: 'moon', text: 'While sleeping' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_breath_sev',
      prompt: 'How bad is it?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_breath_fever',
      prompt: 'Do you have fever or cough too?',
      simplePrompt: 'Do you have fever or cough?',
      options: [
        { id: 'fever_cough', emoji: 'fever', text: 'Yes, fever or cough' },
        { id: 'no_fever', emoji: 'thumbs-up', text: 'No' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_breath_blue',
      prompt: 'Do you have blue lips, confusion, or fainting?',
      simplePrompt: 'Are your lips blue, or do you feel confused or faint?',
      options: [
        { id: 'yes', emoji: 'alert', text: 'Yes' },
        { id: 'no', emoji: 'thumbs-up', text: 'No' },
        OPT_NOT_SURE,
      ],
    },
  ],
  head: [
    {
      id: 'Q_head_sev',
      prompt: 'How bad is the headache or dizziness?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_head_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you feel?',
      options: [
        { id: 'vision', emoji: 'eye', text: 'Blurred or double vision' },
        { id: 'weak', emoji: 'person', text: 'Weakness or numbness on one side' },
        { id: 'vomit', emoji: 'poop', text: 'Vomiting' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_head_onset',
      prompt: 'When did it start?',
      simplePrompt: 'How long has it been there?',
      options: onsetOptions(),
    },
  ],
  bone: [
    {
      id: 'Q_bone_sev',
      prompt: 'How much does it hurt?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_bone_cause',
      prompt: 'Did you have a fall or injury?',
      simplePrompt: 'Did you fall or get hurt?',
      options: [
        { id: 'fall', emoji: 'alert', text: 'Yes, I fell or got hurt' },
        { id: 'no_injury', emoji: 'thumbs-up', text: 'No injury' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_bone_onset',
      prompt: 'When did the pain start?',
      simplePrompt: 'How long is it since the problem started?',
      options: onsetOptions(),
    },
    {
      id: 'Q_bone_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you notice?',
      options: [
        { id: 'swelling', emoji: 'circle', text: 'Swelling' },
        { id: 'deformity', emoji: 'alert', text: 'The limb looks bent or deformed' },
        { id: 'numbness', emoji: 'person', text: 'Numbness or tingling' },
        { id: 'cannot_move', emoji: 'close', text: 'I cannot move it' },
        OPT_NOT_SURE,
      ],
    },
  ],
  skin: [
    {
      id: 'Q_skin_sev',
      prompt: 'How bad is the skin problem?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_skin_type',
      prompt: 'What does it look like?',
      simplePrompt: 'What do you see on the skin?',
      options: [
        { id: 'rash', emoji: 'dots', text: 'Rash or redness' },
        { id: 'allergy', emoji: 'alert', text: 'Allergy or itching' },
        { id: 'wound', emoji: 'bandage', text: 'Wound or cut' },
        { id: 'burn', emoji: 'fire', text: 'Burn' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_skin_onset',
      prompt: 'When did it first appear?',
      simplePrompt: 'How long has it been there?',
      options: onsetOptions(),
    },
    {
      id: 'Q_skin_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you notice?',
      options: [
        { id: 'spreading', emoji: 'arrow-up', text: 'It is spreading quickly' },
        { id: 'fever', emoji: 'fever', text: 'Fever' },
        { id: 'painful', emoji: 'alert', text: 'It is very painful' },
        { id: 'pus', emoji: 'water', text: 'Pus or discharge' },
        OPT_NOT_SURE,
      ],
    },
  ],
  ent: [
    {
      id: 'Q_ent_sev',
      prompt: 'How bad is it?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_ent_onset',
      prompt: 'When did it start?',
      simplePrompt: 'How long has it been there?',
      options: onsetOptions(),
    },
    {
      id: 'Q_ent_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you feel?',
      options: [
        { id: 'fever', emoji: 'fever', text: 'Fever' },
        { id: 'swallowing', emoji: 'alert', text: 'Trouble swallowing' },
        { id: 'ear_discharge', emoji: 'water', text: 'Ear discharge' },
        { id: 'breathing', emoji: 'lungs', text: 'Trouble breathing' },
        OPT_NOT_SURE,
      ],
    },
  ],
  women: [
    {
      id: 'Q_women_sev',
      prompt: 'How bad is the problem?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_women_onset',
      prompt: 'When did it start?',
      simplePrompt: 'How long has it been there?',
      options: onsetOptions(),
    },
    {
      id: 'Q_women_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you notice?',
      options: [
        { id: 'pregnant', emoji: 'baby', text: 'I am pregnant' },
        { id: 'bleeding', emoji: 'water', text: 'Bleeding' },
        { id: 'discharge', emoji: 'alert', text: 'Unusual discharge' },
        { id: 'severe_pain', emoji: 'frown', text: 'Very severe pain' },
        OPT_NOT_SURE,
      ],
    },
  ],
  child: [
    {
      id: 'Q_child_sev',
      prompt: 'How sick does the child feel?',
      simplePrompt: 'How bad is the child feeling?',
      options: sevOptions(),
    },
    {
      id: 'Q_child_fever',
      prompt: 'Does the child have fever?',
      simplePrompt: 'Does the child have fever?',
      options: [
        { id: 'fever', emoji: 'fever', text: 'Yes, fever' },
        { id: 'no_fever', emoji: 'thumbs-up', text: 'No fever' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_child_onset',
      prompt: 'Since when is the child unwell?',
      simplePrompt: 'How long has the child been unwell?',
      options: onsetOptions(),
    },
    {
      id: 'Q_child_assoc',
      prompt: 'Do you also notice any of these?',
      simplePrompt: 'Pick anything else you notice?',
      options: [
        { id: 'drowsy', emoji: 'sleep', text: 'Very sleepy or hard to wake' },
        { id: 'feeding', emoji: 'water', text: 'Not feeding or drinking' },
        { id: 'rash', emoji: 'dots', text: 'Rash' },
        { id: 'breathing', emoji: 'lungs', text: 'Trouble breathing' },
        OPT_NOT_SURE,
      ],
    },
  ],
  urinary: [
    {
      id: 'Q_urinary_sev',
      prompt: 'How bad is the problem?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_urinary_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you notice?',
      options: [
        { id: 'burning', emoji: 'fire', text: 'Burning when passing urine' },
        { id: 'blood', emoji: 'alert', text: 'Blood in urine' },
        { id: 'flank', emoji: 'arrow-up', text: 'Pain in back or side' },
        { id: 'no_urine', emoji: 'close', text: 'Cannot pass urine' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_urinary_onset',
      prompt: 'When did it start?',
      simplePrompt: 'How long has it been there?',
      options: onsetOptions(),
    },
  ],
  mental: [
    {
      id: 'Q_mental_sev',
      prompt: 'How much is this affecting your daily life?',
      simplePrompt: 'How much is it affecting your day?',
      options: sevOptions(),
    },
    {
      id: 'Q_mental_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you feel?',
      options: [
        { id: 'low_mood', emoji: 'frown', text: 'Low mood or loss of interest' },
        { id: 'anxiety', emoji: 'alert', text: 'Anxiety or panic' },
        { id: 'sleep', emoji: 'moon', text: 'Trouble sleeping' },
        { id: 'self_harm', emoji: 'alert', text: 'Thoughts of harming myself' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_mental_onset',
      prompt: 'When did this start?',
      simplePrompt: 'How long have you felt this way?',
      options: onsetOptions(),
    },
  ],
  eye: [
    {
      id: 'Q_eye_sev',
      prompt: 'How bad is the eye problem?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_eye_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you notice?',
      options: [
        { id: 'vision_loss', emoji: 'eye', text: 'Sudden loss of vision' },
        { id: 'pain', emoji: 'alert', text: 'Severe eye pain' },
        { id: 'redness', emoji: 'sun', text: 'Redness or discharge' },
        { id: 'injury', emoji: 'alert', text: 'Injury or something in the eye' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_eye_onset',
      prompt: 'When did it start?',
      simplePrompt: 'How long has it been there?',
      options: onsetOptions(),
    },
  ],
  dental: [
    {
      id: 'Q_dental_sev',
      prompt: 'How bad is the tooth or mouth problem?',
      simplePrompt: 'How bad is it? A little, medium or very bad?',
      options: sevOptions(),
    },
    {
      id: 'Q_dental_assoc',
      prompt: 'Do you also have any of these?',
      simplePrompt: 'Pick anything else you notice?',
      options: [
        { id: 'tooth_pain', emoji: 'alert', text: 'Severe tooth pain' },
        { id: 'swelling', emoji: 'circle', text: 'Swelling in the face or gum' },
        { id: 'bleeding', emoji: 'water', text: 'Bleeding gums' },
        { id: 'fever', emoji: 'fever', text: 'Fever' },
        OPT_NOT_SURE,
      ],
    },
    {
      id: 'Q_dental_onset',
      prompt: 'When did it start?',
      simplePrompt: 'How long has it been there?',
      options: onsetOptions(),
    },
  ],
};

export const CATEGORY_SPECIALTY_SCORES: Record<string, Record<string, number>> = {
  fever: { D001: 8, D007: 6 },
  stomach: { D011: 12, D001: 7, D004: 4, D007: 3 },
  chest: { D002: 12, D001: 3 },
  breathing: { D009: 12, D002: 4, D001: 3 },
  head: { D005: 10, D001: 4 },
  bone: { D003: 10, D001: 3 },
  skin: { D006: 10, D001: 3 },
  ent: { D008: 10, D001: 3 },
  women: { D004: 10, D001: 3 },
  child: { D007: 10, D001: 3 },
  urinary: { D012: 12, D001: 4, D010: 2 },
  mental: { D013: 12, D001: 3 },
  eye: { D014: 12, D001: 2 },
  dental: { D015: 12, D001: 3 },
};
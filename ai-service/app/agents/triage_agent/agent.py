"""Adaptive rule-based triage engine.

Faithful port of ``backend/src/services/triage/engine.ts`` so the two
implementations behave identically and the backend's test scenarios hold
whether the local engine or this service handles the conversation.
"""
from __future__ import annotations

from typing import Optional

from ...services.languages import lang
from . import lexicon as L
from .lexicon import CATEGORIES, QUESTIONS
from .types import PatientContext, Question

DISCLAIMER = lang.t('disclaimer', _fallback='This is AI-assisted guidance, not a medical diagnosis.')

URGENCY_LABEL = {level: lang.t('urgency_label.' + level, _fallback=level) for level in ('green', 'yellow', 'orange', 'red')}
SEVERITY_LABEL = {level: lang.t('severity_label.' + level, _fallback=level) for level in ('mild', 'moderate', 'severe')}

SEV_FALLBACK = 'moderate'

SEV_KEYS = [
    'Q_fever_severity', 'Q_stomach_sev', 'Q_chest_sev', 'Q_breath_sev', 'Q_head_sev',
    'Q_bone_sev', 'Q_skin_sev', 'Q_ent_sev', 'Q_women_sev', 'Q_child_sev',
    'Q_urinary_sev', 'Q_mental_sev', 'Q_eye_sev', 'Q_dental_sev',
]

ONSET_KEYS = [
    'Q_fever_onset', 'Q_stomach_onset', 'Q_chest_onset', 'Q_head_onset', 'Q_bone_onset',
    'Q_skin_onset', 'Q_ent_onset', 'Q_women_onset', 'Q_child_onset',
    'Q_urinary_onset', 'Q_mental_onset', 'Q_eye_onset', 'Q_dental_onset',
]

ASSOC_KEYS = [
    'Q_fever_assoc', 'Q_chest_assoc', 'Q_chest_quality', 'Q_head_assoc', 'Q_breath_when',
    'Q_breath_fever', 'Q_breath_blue', 'Q_bone_cause', 'Q_bone_assoc', 'Q_skin_type',
    'Q_skin_assoc', 'Q_stomach_assoc', 'Q_ent_assoc', 'Q_women_assoc', 'Q_child_fever',
    'Q_child_assoc', 'Q_urinary_assoc', 'Q_mental_assoc', 'Q_eye_assoc', 'Q_dental_assoc',
]

SYMPTOM_PHRASES = [
    ('bone', 'knee pain'), ('bone', 'back pain'), ('bone', 'joint pain'), ('bone', 'leg pain'),
    ('bone', 'arm pain'), ('bone', 'fracture'), ('bone', 'injury'), ('chest', 'chest pain'),
    ('chest', 'palpitations'), ('head', 'headache'), ('head', 'dizziness'), ('head', 'blurred vision'),
    ('head', 'numbness'), ('head', 'weakness'), ('head', 'slurred speech'), ('breathing', 'cough'),
    ('breathing', 'difficulty breathing'), ('breathing', 'shortness of breath'), ('breathing', 'wheezing'),
    ('stomach', 'stomach pain'), ('stomach', 'nausea'), ('stomach', 'vomiting'),
    ('stomach', 'diarrhoea'), ('stomach', 'constipation'), ('stomach', 'heartburn'),
    ('fever', 'fever'), ('fever', 'chills'), ('fever', 'body ache'), ('skin', 'rash'),
    ('skin', 'itching'), ('skin', 'wound'), ('skin', 'burn'), ('ent', 'sore throat'),
    ('ent', 'ear pain'), ('ent', 'runny nose'), ('ent', 'hearing'), ('women', 'period pain'),
    ('women', 'vaginal bleeding'), ('urinary', 'burning urine'), ('urinary', 'blood in urine'),
    ('urinary', 'frequent urination'), ('urinary', 'flank pain'), ('urinary', 'kidney pain'),
    ('mental', 'anxiety'), ('mental', 'panic attack'), ('mental', 'low mood'),
    ('mental', 'insomnia'), ('mental', 'suicidal thoughts'), ('eye', 'eye pain'),
    ('eye', 'red eye'), ('eye', 'vision loss'), ('eye', 'blurred vision'),
    ('dental', 'tooth pain'), ('dental', 'gum pain'), ('dental', 'bleeding gums'),
    ('dental', 'tooth swelling'),
]

# ----------------------------- helpers -----------------------------


def patient_texts(messages: list[dict]) -> list[str]:
    return [m['text'] for m in messages if m.get('role') in ('patient', 'user') and m.get('text')]


def word_list(texts: list[str]) -> str:
    return ' ' + L.normalize_text(' '.join(texts)) + ' '


def has_word(haystack: str, word: str) -> bool:
    return L.has_word(haystack, word)


def answer_value(answers: list[dict], key: str) -> Optional[str]:
    found = answer_indent(answers, key)
    if found and found.get('answer') != 'not_sure':
        return str(found.get('answer'))
    return None


def answer_indent(answers: list[dict], key: str) -> Optional[dict]:
    for a in answers:
        ak = str(a.get('key', ''))
        if ak == key or ak.startswith(key + '.'):
            return a
    return None


def answer_sev(answers: list[dict]) -> Optional[str]:
    for key in SEV_KEYS:
        value = answer_value(answers, key)
        if value is not None:
            return value
    return None


def answer_onset(answers: list[dict]) -> dict:
    value = None
    for key in ONSET_KEYS:
        found = answer_value(answers, key)
        if found is not None:
            value = found
            break
    if value == 'today':
        return {'label': 'Started today', 'days': 0}
    if value == 'days_1':
        return {'label': 'Started yesterday', 'days': 1}
    if value == 'days_2_3':
        return {'label': 'Started 2-3 days ago', 'days': 2}
    if value == 'week_more':
        return {'label': 'Been there for more than a week', 'days': 8}
    return {'label': 'Duration not clear yet'}


def collect_assoc(answers: list[dict]) -> set:
    out = set()
    for key in ASSOC_KEYS:
        value = answer_value(answers, key)
        if value is not None:
            out.add(value)
    return out


def extract_symptoms(texts: list[str]) -> list[dict]:
    t = word_list(texts)
    out = []
    for cat, phrase in SYMPTOM_PHRASES:
        if L.find_keyword(t, phrase) != -1:
            out.append({'name': phrase, 'category': cat})
    return out

def compute_risk(cats: list[str], assoc: set, texts: list[str], sev_in: Optional[str]) -> dict:
    """Split warning signs into emergency (red) and urgent (orange) groups."""
    t = word_list(texts)
    emergency: list[str] = []
    urgent: list[str] = []

    def add(bucket: list[str], text: str) -> None:
        if text not in bucket:
            bucket.append(text)

    # chest / heart
    if 'chest' in cats and bool(assoc & {'sweating', 'arm_jaw', 'breathing'}):
        add(emergency, 'Chest pain together with sweating, pain in the arm or jaw, or trouble breathing may point to a heart problem.')
    if 'chest' in cats and (has_word(t, 'sweating') or has_word(t, 'sweat')):
        add(emergency, 'Chest pain together with sweating may point to a heart problem.')
    if (
        'chest' in cats
        and (has_word(t, 'crushing') or has_word(t, 'pressure') or has_word(t, 'tightness'))
        and (sev_in == 'severe' or bool(assoc & {'sweating', 'arm_jaw'}))
    ):
        add(emergency, 'Crushing or pressure-like chest pain with severe symptoms needs emergency assessment.')

    # breathing
    if 'breathing' in cats and bool(assoc & {'rest', 'sleep'}):
        add(emergency, 'Breathing difficulty while at rest or while sleeping needs immediate attention.')
    if 'breathing' in cats and has_word(t, 'blue') and has_word(t, 'lips'):
        add(emergency, 'Blue lips or bluish skin with breathing trouble is an emergency.')
    if 'breathing' in cats and 'yes' in assoc:
        add(emergency, 'Blue lips, confusion or fainting with breathing trouble is an emergency.')
    if 'breathing' in cats and has_word(t, 'cannot') and has_word(t, 'breath'):
        add(emergency, 'Being unable to breathe needs emergency care now.')

    # head / nerves
    if 'head' in cats and bool(assoc & {'vision', 'weak'}):
        add(emergency, 'Sudden vision change or weakness/numbness on one side may be a sign of stroke.')
    if 'head' in cats and any(has_word(t, w) for w in ('slurred', 'slurring', 'droop', 'drooping', 'one side')):
        add(emergency, 'Slurred speech, a drooping face, or one-sided weakness may be a sign of stroke.')
    if 'head' in cats and has_word(t, 'headache') and (has_word(t, 'sudden') or has_word(t, 'worst')):
        add(emergency, 'A sudden or worst-ever headache needs urgent medical assessment.')

    # fever / infection
    if ('fever' in cats or 'head' in cats) and has_word(t, 'stiff') and has_word(t, 'neck'):
        add(emergency, 'Fever with a stiff neck can be a sign of a serious infection and needs urgent care.')
    if 'fever' in cats and any(has_word(t, w) for w in ('confused', 'confusion', 'disoriented')):
        add(emergency, 'Fever with confusion or drowsiness needs urgent medical assessment.')
    if 'fever' in cats and ('rash' in assoc or has_word(t, 'rash') or has_word(t, 'rashes')):
        add(urgent, 'Fever with a rash needs prompt medical assessment.')

    # general emergencies
    if any(has_word(t, w) for w in ('seizure', 'convulsion', 'fainted', 'unconscious')):
        add(emergency, 'Seizure, fainting or loss of consciousness requires urgent care.')
    if any(has_word(t, w) for w in ('face', 'lips', 'tongue', 'throat')) and (
        has_word(t, 'swelling') or has_word(t, 'swollen')
    ):
        add(emergency, 'Swelling of the face, lips, tongue or throat can be a severe allergic reaction and needs emergency care.')
    if has_word(t, 'bleeding') and sev_in == 'severe':
        add(emergency, 'Bleeding that is not stopping needs urgent care.')
    if (
        has_word(t, 'blood') and any(has_word(t, w) for w in ('vomit', 'stool', 'cough'))
    ) or ('stomach' in cats and 'blood' in assoc):
        add(emergency, 'Blood in vomit, stool or cough needs urgent medical assessment.')

    # bone / injury
    if 'bone' in cats and 'fall' in assoc and sev_in == 'severe':
        add(urgent, 'An injury with severe pain may need urgent examination.')
    if 'bone' in cats and bool(assoc & {'deformity', 'cannot_move'}):
        add(urgent, 'A bent limb or a limb you cannot move needs urgent medical assessment.')

    # women
    if 'women' in cats and has_word(t, 'bleeding') and (has_word(t, 'pregnant') or has_word(t, 'pregnancy')):
        add(emergency, 'Bleeding during pregnancy needs urgent medical assessment.')
    if 'women' in cats and bool(assoc & {'pregnant'}) and bool(assoc & {'bleeding'}):
        add(emergency, 'Bleeding during pregnancy needs urgent medical assessment.')
    if 'women' in cats and bool(assoc & {'bleeding', 'severe_pain'}):
        add(urgent, 'Severe pelvic pain with bleeding needs prompt medical assessment.')

    # urinary
    if 'urinary' in cats and (('blood_urine' in assoc) or has_word(t, 'blood in urine')):
        add(urgent, 'Blood in urine needs medical assessment, especially with fever or back pain.')
    if 'urinary' in cats and 'no_urine' in assoc:
        add(emergency, 'Being unable to pass urine needs urgent medical care.')
    if 'urinary' in cats and 'flank' in assoc and sev_in == 'severe':
        add(urgent, 'Severe back or side pain with urine symptoms may be a kidney stone and needs prompt review.')

    # mental health
    if 'mental' in cats and 'self_harm' in assoc:
        add(emergency, 'Thoughts of self-harm need immediate support. Please contact a crisis line or emergency service now.')
    if any(has_word(t, w) for w in ('suicidal', 'suicide', 'self harm', 'kill myself')):
        add(emergency, 'Thoughts of self-harm need immediate support. Please contact a crisis line or emergency service now.')

    # eye
    if 'eye' in cats and 'vision_loss' in assoc:
        add(emergency, 'Sudden loss of vision needs emergency eye assessment.')
    if 'eye' in cats and 'injury' in assoc and sev_in == 'severe':
        add(urgent, 'An eye injury with severe pain or vision change needs urgent review.')
    if 'eye' in cats and has_word(t, 'chemical') and has_word(t, 'eye'):
        add(emergency, 'A chemical injury to the eye needs immediate irrigation and emergency care.')

    # dental / mouth
    if 'dental' in cats and 'tooth_swelling' in assoc:
        add(urgent, 'Facial or gum swelling with a tooth problem needs prompt dental review.')
    if 'dental' in cats and (
        has_word(t, 'trouble swallowing') or has_word(t, 'breathing') or has_word(t, 'swallowing')
    ):
        add(emergency, 'A tooth infection with trouble swallowing or breathing needs emergency care.')
    if 'dental' in cats and 'fever' in assoc and 'tooth_swelling' in assoc:
        add(urgent, 'Tooth pain with swelling and fever may be a spreading infection and needs prompt care.')

    # ear / nose / throat
    if 'ent' in cats and 'swallowing' in assoc:
        add(urgent, 'Trouble swallowing with a throat problem needs prompt medical review.')
    if 'ent' in cats and 'breathing' in assoc:
        add(emergency, 'A throat or neck problem with trouble breathing needs emergency care.')

    # skin
    if 'skin' in cats and 'spreading' in assoc and 'fever' in assoc:
        add(urgent, 'A rapidly spreading rash with fever needs prompt medical assessment.')
    if 'skin' in cats and 'pus' in assoc and 'fever' in assoc:
        add(urgent, 'A skin infection with pus and fever needs prompt medical review.')

    # child
    if 'child' in cats and bool(assoc & {'drowsy', 'feeding', 'breathing'}):
        add(emergency, 'A child who is very sleepy, not feeding, or struggling to breathe needs emergency care.')

    return {'emergency': emergency, 'urgent': urgent}


def compute_specialties(cats: list[str], patient: Optional[PatientContext]) -> list[dict]:
    scores: dict[str, int] = {}
    best_category: dict[str, tuple[int, str]] = {}
    for cat in cats:
        for code, score in (L.CATEGORY_SPECIALTY_SCORES.get(cat) or {}).items():
            scores[code] = scores.get(code, 0) + score
            prev = best_category.get(code)
            if prev is None or score > prev[0]:
                best_category[code] = (score, cat)

    reasons = {code: L.CATEGORY_REASON[cat] for code, (_, cat) in best_category.items()}

    age = patient.age if patient else None
    gender = (patient.gender or '').strip().lower() if patient else ''
    conditions = [c.lower() for c in (patient.existing_conditions or [])] if patient else []
    asking_for_child = 'child' in cats
    asking_for_woman = 'women' in cats
    if age is not None:
        if age < 18 or asking_for_child:
            scores['D007'] = scores.get('D007', 0) + 6
            reasons['D007'] = 'Child health symptoms'
        else:
            # An adult's own fever or stomach problem should not surface a pediatrician.
            scores.pop('D007', None)
            reasons.pop('D007', None)
        if age >= 60:
            scores['D001'] = scores.get('D001', 0) + 3
            reasons['D001'] = 'General physician familiar with older-adult care'
    if gender == 'male' and not asking_for_woman:
        scores.pop('D004', None)
        reasons.pop('D004', None)
    for c in conditions:
        if any(k in c for k in ('heart', 'hypertension', 'blood pressure', 'bp')):
            scores['D002'] = scores.get('D002', 0) + 4
            scores['D001'] = scores.get('D001', 0) + 2
            reasons['D002'] = 'Also considers your heart or blood pressure history'
        if 'diabet' in c:
            scores['D010'] = scores.get('D010', 0) + 4
            scores['D001'] = scores.get('D001', 0) + 2
            reasons['D010'] = 'Also considers your diabetes history'
        if 'asthma' in c or 'lung' in c:
            scores['D009'] = scores.get('D009', 0) + 4
            reasons['D009'] = 'Also considers your asthma or lung history'

    if not cats:
        scores['D001'] = scores.get('D001', 0) + 8
        reasons['D001'] = 'General assessment'

    ordered = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))[:3]
    max_score = ordered[0][1] if ordered else 1
    out = []
    for code, sc in ordered:
        meta = L.SPECIALTIES.get(code, {})
        out.append({
            'code': code,
            'specialty': meta.get('name', code),
            'department': meta.get('department', ''),
            'relevance': round(sc / max_score, 2),
            'reason': reasons.get(code, 'General assessment'),
        })
    return out

# ----------------------------- turn builders -----------------------------


def answered_values_for(answers: list[dict], key: str) -> set:
    out = set()
    for a in answers:
        ak = str(a.get('key', ''))
        if ak == key or ak.startswith(key + '.'):
            if a.get('answer') != 'not_sure':
                out.add(str(a.get('answer')))
    return out


def to_out(q: Question, rephrased: bool, simple: bool = False, answered_values: Optional[set] = None) -> dict:
    options = [
        o for o in q.options
        if not answered_values or o.id not in answered_values
    ]
    return {
        'id': q.id,
        'key': q.id,
        'text': q.simple_prompt if (simple or rephrased) else q.prompt,
        'rephrased': rephrased,
        'options': [
            {
                'id': o.id,
                'key': q.id + '.' + o.id,
                'text': SIMPLE_NOT_SURE_TEXT if (simple and o.id == 'not_sure') else o.text,
                'emoji': o.emoji,
            }
            for o in options
        ],
    }


SIMPLE_NOT_SURE_TEXT = lang.t('not_sure_simple', _fallback="I don't know")


def build_category_question(simple: bool = False) -> dict:
    options = [
        {'id': c, 'key': 'category.' + c, 'text': L.CATEGORY_LABEL[c], 'emoji': L.CATEGORY_EMOJI[c]}
        for c in CATEGORIES
    ]
    options.append({
        'id': 'not_sure',
        'key': 'category.not_sure',
        'text': SIMPLE_NOT_SURE_TEXT if simple else L.NOT_SURE.text,
        'emoji': L.NOT_SURE.emoji,
    })
    return {
        'id': 'category',
        'key': 'category',
        'text': lang.t(
            'category_question_simple',
            _fallback='Tap the picture that is closest to your problem. If none fits, tap "I don\'t know".',
        ) if simple else lang.t('category_question', _fallback='What problem are you having?'),
        'rephrased': False,
        'options': options,
    }


CATEGORY_FALLBACK_MAP = {
    'fever': 'fever',
    'cough': 'breathing',
    'stomach_pain': 'stomach',
    'body_pain': 'bone',
    'skin_problem': 'skin',
    'urinary': 'urinary',
    'mental': 'mental',
    'eye': 'eye',
    'dental': 'dental',
}

CATEGORY_FALLBACK_OPTIONS = [
    ('fever', 'fever', 'Fever'),
    ('cough', 'lungs', 'Cough or cold'),
    ('stomach_pain', 'stomach', 'Stomach pain'),
    ('body_pain', 'bone', 'Body pain or injury'),
    ('skin_problem', 'sun', 'Skin problem'),
    ('urinary', 'water', 'Urine problem'),
    ('mental', 'happy', 'Mental health'),
    ('eye', 'eye', 'Eye problem'),
    ('dental', 'tooth', 'Tooth problem'),
]


def build_category_fallback_question(simple: bool = False) -> dict:
    options = [
        {
            'id': oid,
            'key': 'category_fallback.' + oid,
            'text': lang.t('category_fallback_option.' + oid, _fallback=text),
            'emoji': emoji,
        }
        for oid, emoji, text in CATEGORY_FALLBACK_OPTIONS
    ]
    options.append({
        'id': 'dk',
        'key': 'category_fallback.dk',
        'text': SIMPLE_NOT_SURE_TEXT if simple else "I don't know",
        'emoji': 'question',
    })
    return {
        'id': 'category_fallback',
        'key': 'category_fallback',
        'text': lang.t(
            'category_fallback_question_simple',
            _fallback='Tap the picture that is closest to your problem. Or tap "I don\'t know".',
        ) if simple else lang.t(
            'category_fallback_question',
            _fallback='Can you tell us a little more? Which of these is closest to your problem?',
        ),
        'rephrased': False,
        'options': options,
    }


def build_fallback_general(simple: bool = False) -> dict:
    result = {
        'symptoms': [],
        'duration': {'label': 'Not clear yet' if simple else 'Duration not clear yet'},
        'severity': {'level': 'mild', 'label': SEVERITY_LABEL['mild']},
        'urgency': {'level': 'green', 'label': URGENCY_LABEL['green']},
        'recommended_specialties': [
            {'code': 'D001', 'specialty': 'General Physician', 'department': 'General Medicine', 'relevance': 1}
        ],
        'emergency_flag': False,
        'warning_signs': [],
        'reason': lang.t(
            'fallback_reason_simple',
            _fallback='See a general doctor (family doctor). They will check you and tell you what to do.',
        ) if simple else lang.t('fallback_reason', _fallback='We could not identify a specific problem. Please start with a general physician.'),
        'disclaimer': DISCLAIMER,
    }
    return _with_care(result, [], [], simple)


# ------------------- free-text answer extraction -------------------
# If the user already told us the answer in their own words, do not
# ask the question again. Extracted answers never override explicit ones.

SEVERITY_WORDS: list[tuple[list[str], str]] = [
    (['very bad', 'severe', 'unbearable', 'too much', 'worst', '10 out of 10', '10/10', 'can barely', 'screaming', 'extremely bad', 'excruciating', 'agony', '8 out of 10', '9 out of 10', '8/10', '9/10', 'cannot move', "can't move"], 'severe'),
    (['moderate', 'medium', 'somewhat', 'manageable', '6 out of 10', '7 out of 10', '6/10', '7/10'], 'medium'),
    (['a little', 'slight', 'mild', 'not much', 'very mild', '1 out of 10', '2 out of 10', '3 out of 10', '1/10', '2/10', '3/10'], 'little'),
]

ONSET_WORDS: list[tuple[list[str], str]] = [
    (['just now', 'right now', 'today', 'just started', 'since morning', 'this morning', 'since last night'], 'today'),
    (['yesterday', 'since yesterday', 'one day', '1 day'], 'days_1'),
    (['couple of days', 'two days', '2 days', 'three days', '3 days', 'four days', '4 days', 'five days', '5 days', 'few days', 'several days', 'many days'], 'days_2_3'),
    (['week', 'weeks', 'month', 'months', 'long time', 'years'], 'week_more'),
]

ASSOC_WORDS: dict[str, list[str]] = {
    'sweating': ['sweating', 'sweat', 'sweaty', 'paseena'],
    'arm_jaw': ['arm pain', 'jaw pain', 'arm', 'jaw', 'shoulder'],
    'breathing': ['breathless', 'breathing', 'breath', 'saans', 'dikkubadi'],
    'chills': ['chills', 'shivering', 'shiver', 'thanda'],
    'body_ache': ['body ache', 'body pain', 'bodyache'],
    'vision': ['blurred vision', 'double vision', 'vision', 'blurred'],
    'vision_loss': ['vision loss', 'lost vision', 'cannot see', 'blind'],
    'weak': ['weak', 'weakness', 'numb', 'numbness', 'kamjori'],
    'vomit': ['vomit', 'vomiting', 'throwing up', 'ulti', 'kakkulu', 'vantulu'],
    'diarrhoea': ['diarrhoea', 'diarrhea', 'loose motion', 'loose stool', 'dast'],
    'fall': ['fell', 'fall', 'injury', 'injured', 'chot', 'gir', 'padipoya'],
    'rash': ['rash', 'rashes', 'dappulu'],
    'allergy': ['allergy', 'itching', 'itch', 'durada', 'kharish'],
    'wound': ['wound', 'cut', 'ghav', 'gayam'],
    'burn': ['burn', 'burned', 'burning', 'jala'],
    'rest': ['rest', 'resting'],
    'sleep': ['sleep', 'sleeping', 'cannot sleep', 'insomnia', 'not sleeping'],
    'activity': ['walking', 'working', 'walk'],
    'fever_cough': ['fever', 'cough', 'khansi', 'jwaram', 'gummam', 'cold'],
    'no_fever': ['no fever', 'no cough'],
    'fever': ['fever', 'temperature', 'bukhar', 'jwaram'],
    'upper': ['upper', 'upper stomach'],
    'lower': ['lower', 'lower stomach'],
    'whole': ['whole', 'full stomach'],
    'blood': ['blood', 'bleeding'],
    'blood_urine': ['blood in urine', 'blood while urinating', 'blood in pee'],
    'burning_urine': ['burning urine', 'burning when passing urine', 'burning while peeing', 'painful urination'],
    'flank': ['flank', 'side pain', 'back pain', 'kidney pain'],
    'no_urine': ['no urine', 'cannot pass urine', 'not passing urine'],
    'low_mood': ['low mood', 'depressed', 'depression', 'sad', 'hopeless', 'loss of interest'],
    'anxiety': ['anxiety', 'anxious', 'panic', 'panic attack', 'stress'],
    'self_harm': ['suicidal', 'suicide', 'self harm', 'self-harm', 'kill myself', 'end my life'],
    'spreading': ['spreading', 'spread', 'getting bigger'],
    'pus': ['pus', 'discharge', 'oozing'],
    'painful': ['very painful', 'painful', 'hurts a lot'],
    'swelling': ['swelling', 'swollen', 'sujan'],
    'deformity': ['deformed', 'bent', 'deformity', 'looks bent'],
    'cannot_move': ['cannot move', "can't move", 'unable to move'],
    'numbness': ['numb', 'numbness', 'tingling'],
    'tooth_pain': ['tooth pain', 'toothache', 'dant dard', 'pallu noppi'],
    'bleeding_gums': ['bleeding gums', 'gum bleeding', 'gums bleed'],
    'swallowing': ['trouble swallowing', 'difficulty swallowing', 'cannot swallow', 'painful swallowing'],
    'ear_discharge': ['ear discharge', 'fluid from ear', 'pus from ear'],
    'pregnant': ['pregnant', 'pregnancy', 'garbh', 'garabham'],
    'bleeding': ['bleeding', 'blood'],
    'discharge': ['discharge', 'white discharge'],
    'severe_pain': ['severe pain', 'very severe pain', 'unbearable pain'],
    'drowsy': ['drowsy', 'very sleepy', 'hard to wake', 'unconscious', 'lethargic'],
    'feeding': ['not feeding', 'not eating', 'refusing food', 'refusing feed', 'poor feeding'],
    'eye_pain': ['eye pain', 'pain in eye', 'painful eye'],
    'redness': ['red eye', 'redness', 'red eyes'],
    'injury': ['injury', 'hurt', 'something in eye', 'chemical in eye'],
    'tooth_swelling': ['swollen gum', 'gum swelling', 'face swelling', 'facial swelling'],
    'pressure': ['pressure', 'tightness', 'heaviness', 'heavy'],
    'sharp_breath': ['sharp', 'worse when breathing', 'worse on breathing', 'pleuritic'],
    'constant': ['constant', 'always there', 'continuous'],
    'sleep_problem': ['trouble sleeping', 'cannot sleep', 'insomnia', 'not sleeping'],
}

SEV_KEY_BY_CAT = {
    'fever': 'Q_fever_severity', 'stomach': 'Q_stomach_sev', 'chest': 'Q_chest_sev',
    'breathing': 'Q_breath_sev', 'head': 'Q_head_sev', 'bone': 'Q_bone_sev',
    'skin': 'Q_skin_sev', 'ent': 'Q_ent_sev', 'women': 'Q_women_sev', 'child': 'Q_child_sev',
    'urinary': 'Q_urinary_sev', 'mental': 'Q_mental_sev', 'eye': 'Q_eye_sev', 'dental': 'Q_dental_sev',
}

ONSET_KEY_BY_CAT = {
    'fever': 'Q_fever_onset', 'stomach': 'Q_stomach_onset', 'chest': 'Q_chest_onset',
    'head': 'Q_head_onset', 'bone': 'Q_bone_onset', 'skin': 'Q_skin_onset',
    'ent': 'Q_ent_onset', 'women': 'Q_women_onset', 'child': 'Q_child_onset',
    'urinary': 'Q_urinary_onset', 'mental': 'Q_mental_onset', 'eye': 'Q_eye_onset', 'dental': 'Q_dental_onset',
}

ASSOC_KEYS_BY_CAT = {
    'fever': {'Q_fever_assoc': ['chills', 'body_ache', 'breathing']},
    'chest': {
        'Q_chest_assoc': ['sweating', 'arm_jaw', 'breathing'],
        'Q_chest_quality': ['pressure', 'sharp_breath', 'burning', 'constant'],
    },
    'breathing': {
        'Q_breath_when': ['rest', 'activity', 'sleep'],
        'Q_breath_fever': ['no_fever', 'fever_cough'],
        'Q_breath_blue': ['yes', 'no'],
    },
    'head': {'Q_head_assoc': ['vision', 'weak', 'vomit']},
    'bone': {'Q_bone_cause': ['fall'], 'Q_bone_assoc': ['swelling', 'deformity', 'numbness', 'cannot_move']},
    'skin': {'Q_skin_type': ['rash', 'allergy', 'wound', 'burn'], 'Q_skin_assoc': ['spreading', 'fever', 'painful', 'pus']},
    'stomach': {'Q_stomach_loc': ['upper', 'lower', 'whole'], 'Q_stomach_assoc': ['vomiting', 'diarrhoea', 'blood', 'fever']},
    'ent': {'Q_ent_assoc': ['fever', 'swallowing', 'ear_discharge', 'breathing']},
    'women': {'Q_women_assoc': ['pregnant', 'bleeding', 'discharge', 'severe_pain']},
    'child': {'Q_child_fever': ['no_fever', 'fever'], 'Q_child_assoc': ['drowsy', 'feeding', 'rash', 'breathing']},
    'urinary': {'Q_urinary_assoc': ['burning_urine', 'blood_urine', 'flank', 'no_urine']},
    'mental': {'Q_mental_assoc': ['low_mood', 'anxiety', 'sleep_problem', 'self_harm']},
    'eye': {'Q_eye_assoc': ['vision_loss', 'eye_pain', 'redness', 'injury']},
    'dental': {'Q_dental_assoc': ['tooth_pain', 'tooth_swelling', 'bleeding_gums', 'fever']},
}


def _any_word(text: str, words: list[str]) -> bool:
    return any(L.find_keyword(text, w) != -1 for w in words)


def extract_answers(texts: list[str], cats: list[str]) -> list[dict]:
    if not texts:
        return []
    t = word_list(texts)
    out: list[dict] = []
    push = lambda key, answer: out.append({'key': key, 'answer': answer, 'rephrased': False, 'from_text': True})

    sev = None
    for words, val in SEVERITY_WORDS:
        if _any_word(t, words):
            sev = val
            break
    if sev:
        for cat in cats:
            push(SEV_KEY_BY_CAT[cat], sev)

    onset = None
    for words, val in ONSET_WORDS:
        if _any_word(t, words):
            onset = val
            break
    if onset:
        for cat in cats:
            key = ONSET_KEY_BY_CAT.get(cat)
            if key:
                push(key, onset)

    for cat in cats:
        for qkey, ids in (ASSOC_KEYS_BY_CAT.get(cat) or {}).items():
            for assoc_id in ids:
                words = ASSOC_WORDS.get(assoc_id)
                if words and _any_word(t, words):
                    push(qkey, assoc_id)
    return out


_HOME_STEPS = {
    'fever': [
        'Rest and drink water often.',
        'Keep the room cool and wear light clothes.',
        'See a doctor if the fever lasts more than two days, gets very high, or comes with a stiff neck, rash, confusion, or trouble breathing.',
    ],
    'stomach': [
        'Take small sips of water and eat plain food if you can.',
        'Rest until the pain settles.',
        'See a doctor if the pain is severe, you cannot keep fluids down, or there is blood.',
    ],
    'chest': [
        'Stop strenuous activity and rest.',
        'Do not ignore chest pain that comes with sweating, arm or jaw pain, or breathlessness.',
        'Seek emergency care now if the pain is severe, crushing, or getting worse.',
    ],
    'breathing': [
        'Sit upright and stay calm.',
        'Avoid smoke, dust and heavy activity.',
        'Seek emergency care if you cannot speak, your lips turn blue, or you feel faint.',
    ],
    'head': [
        'Rest in a quiet room and drink water.',
        'See a doctor if the headache is sudden and severe, or comes with vision changes, weakness, or a stiff neck.',
    ],
    'bone': [
        'Rest the injured area and avoid putting weight on it.',
        'Use a cold pack for 15-20 minutes at a time.',
        'See a doctor if you cannot move it, it looks bent, or the pain is severe.',
    ],
    'skin': [
        'Keep the area clean and dry.',
        'Avoid scratching or applying unknown creams.',
        'See a doctor if it spreads quickly, becomes very painful, or comes with fever.',
    ],
    'ent': [
        'Rest, drink water, and avoid smoke and dust.',
        'See a doctor if swallowing becomes hard, the pain is only on one side, or it is not better in a few days.',
    ],
    'women': [
        'Rest and use a warm pack for cramps if that helps.',
        'Track the bleeding and pain.',
        'See a doctor if you are pregnant and bleeding, or the pain is severe.',
    ],
    'child': [
        'Offer small amounts of fluids often.',
        'Keep the child comfortable and check on them regularly.',
        'Seek care if the child is very sleepy, not feeding, or breathing fast.',
    ],
    'urinary': [
        'Drink plenty of water unless your doctor told you to limit fluids.',
        'Do not hold urine for long periods.',
        'See a doctor if there is blood, fever, or severe back or side pain.',
    ],
    'mental': [
        'Take slow breaths and reach out to someone you trust.',
        'Keep a regular sleep and meal routine.',
        'If you ever have thoughts of harming yourself, contact a crisis line or emergency service right away.',
    ],
    'eye': [
        'Do not rub the eye.',
        'Remove contact lenses and avoid eye makeup until it settles.',
        'Seek urgent care for sudden vision loss, severe pain, or a chemical injury.',
    ],
    'dental': [
        'Rinse with warm salt water and keep the mouth clean.',
        'Avoid very hot, cold or sweet food on the painful tooth.',
        'See a dentist if there is swelling, fever, or the pain is severe.',
    ],
    'general': [
        'Rest and drink water.',
        'See a doctor if it gets worse, spreads, or is not better in two days.',
    ],
}

_POSSIBLE_CAUSES = {
    'fever': [
        {'name': 'Viral infection', 'note': 'Common with fever, body ache and tiredness.'},
        {'name': 'Bacterial infection', 'note': 'May need tests if the fever is high or lasts more than 2-3 days.'},
        {'name': 'Heat exhaustion', 'note': 'Possible after heat exposure or not drinking enough fluids.'},
    ],
    'stomach': [
        {'name': 'Indigestion or acid reflux', 'note': 'Often causes burning or upper-stomach discomfort.'},
        {'name': 'Gastroenteritis or food poisoning', 'note': 'Often comes with nausea, vomiting or loose motions.'},
        {'name': 'Appendicitis or gallbladder problem', 'note': 'Considered when pain is severe or on the lower-right side.'},
    ],
    'chest': [
        {'name': 'Muscle strain or chest-wall pain', 'note': 'Often worse when pressing or moving the chest.'},
        {'name': 'Acid reflux', 'note': 'Can cause burning chest pain, often after meals.'},
        {'name': 'Heart or lung problem', 'note': 'Needs urgent assessment when pain comes with sweating, breathlessness or arm/jaw pain.'},
    ],
    'breathing': [
        {'name': 'Viral cold or chest infection', 'note': 'Common with cough, fever and congestion.'},
        {'name': 'Asthma or allergy flare', 'note': 'Often causes wheezing or tightness.'},
        {'name': 'Heart or lung problem', 'note': 'Needs urgent review if breathlessness happens at rest.'},
    ],
    'head': [
        {'name': 'Tension headache or migraine', 'note': 'Common with stress, screen time or poor sleep.'},
        {'name': 'Dehydration or low sleep', 'note': 'Can cause dizziness and throbbing pain.'},
        {'name': 'Stroke or nerve problem', 'note': 'Considered when there is weakness, numbness, slurred speech or vision change.'},
    ],
    'bone': [
        {'name': 'Sprain or muscle strain', 'note': 'Common after twisting or overuse.'},
        {'name': 'Fracture', 'note': 'Possible after a fall, especially if you cannot move the limb.'},
        {'name': 'Arthritis or joint problem', 'note': 'More likely with long-standing pain and stiffness.'},
    ],
    'skin': [
        {'name': 'Allergy or contact dermatitis', 'note': 'Often itchy and linked to a new product or food.'},
        {'name': 'Eczema or psoriasis', 'note': 'Can cause dry, scaly or inflamed patches.'},
        {'name': 'Fungal or bacterial infection', 'note': 'More likely if it spreads, oozes or comes with fever.'},
    ],
    'ent': [
        {'name': 'Common cold or sinus infection', 'note': 'Often causes a blocked nose and facial pressure.'},
        {'name': 'Throat or tonsil infection', 'note': 'Common with sore throat and fever.'},
        {'name': 'Ear infection', 'note': 'Can cause ear pain, discharge or reduced hearing.'},
    ],
    'women': [
        {'name': 'Menstrual cramps', 'note': 'Common around periods and usually settles.'},
        {'name': 'Hormonal imbalance', 'note': 'Can cause irregular or heavy periods.'},
        {'name': 'Pelvic infection or pregnancy problem', 'note': 'Needs review if there is bleeding, severe pain or fever.'},
    ],
    'child': [
        {'name': 'Viral fever', 'note': 'Common in children and usually improves in a few days.'},
        {'name': 'Ear or throat infection', 'note': 'Often comes with fever, crying or poor feeding.'},
        {'name': 'Stomach infection', 'note': 'Common with vomiting or loose motions.'},
    ],
    'urinary': [
        {'name': 'Urinary tract infection', 'note': 'Often causes burning, urgency and frequent urination.'},
        {'name': 'Kidney stone', 'note': 'Can cause severe back or side pain.'},
        {'name': 'Dehydration or kidney problem', 'note': 'Needs review if there is blood, fever or very little urine.'},
    ],
    'mental': [
        {'name': 'Stress or anxiety', 'note': 'Can affect sleep, appetite and concentration.'},
        {'name': 'Depression or low mood', 'note': 'Persistent low mood or loss of interest deserves support.'},
        {'name': 'Sleep or panic problem', 'note': 'A doctor or counsellor can help build a plan.'},
    ],
    'eye': [
        {'name': 'Eye infection or conjunctivitis', 'note': 'Often causes redness, discharge or itching.'},
        {'name': 'Dry eye or allergy', 'note': 'Common with screen use, dust or seasonal allergy.'},
        {'name': 'Glaucoma or retinal problem', 'note': 'Needs urgent review for sudden vision loss or severe pain.'},
    ],
    'dental': [
        {'name': 'Tooth decay or cavity', 'note': 'Common with pain on hot, cold or sweet food.'},
        {'name': 'Gum infection', 'note': 'Can cause bleeding, swelling or bad breath.'},
        {'name': 'Tooth abscess', 'note': 'Needs prompt care if there is facial swelling or fever.'},
    ],
    'general': [
        {'name': 'A minor or self-limiting illness', 'note': 'Many symptoms settle with rest and time.'},
        {'name': 'An infection or inflammation', 'note': 'A doctor can check if tests or treatment are needed.'},
    ],
}


def _build_next_steps(setting: str, specialty: str, simple: bool) -> list[str]:
    if setting == 'emergency':
        return [
            'Call your local emergency number or go to the nearest emergency department now.',
            'Do not drive yourself if you feel faint, breathless or confused.',
            'Take your medicine list and ID with you.',
        ]
    if setting == 'doctor':
        return [
            f'Book a {specialty}.' if simple else f'Book a {specialty} appointment.',
            'Carry this summary and a list of your medicines.',
            'Go to emergency care if any warning sign gets worse.',
        ]
    return [
        'Follow the home-care steps above.',
        'Check your symptoms again in 24-48 hours.',
        f'Book a {specialty} appointment if it does not improve.',
    ]

_CARE_LINE = {
    'home': 'Look after this at home unless it gets worse.',
    'doctor': 'Book a doctor appointment.',
    'emergency': 'This needs urgent care, not a routine home plan.',
}


def _with_care(result: dict, texts: list[str], cats: list[str], simple: bool) -> dict:
    urgency = str((result.get('urgency') or {}).get('level') or 'green')
    if urgency == 'red':
        setting = 'emergency'
    elif urgency in ('orange', 'yellow'):
        setting = 'doctor'
    else:
        setting = 'home'
    steps = []
    if setting == 'home':
        steps = list(_HOME_STEPS.get(cats[0] if cats else '', _HOME_STEPS['general']))
        if not simple:
            result['reason'] = (
                'This looks like something you can look after at home for now. '
                + str(result.get('reason') or '')
            ).strip()
    said = ' '.join(text.strip() for text in texts if text and text.strip())
    names = ', '.join(item.get('name', '') for item in result.get('symptoms') or [] if item.get('name'))
    if not names:
        names = ', '.join(cats) or 'not named'
    severity = str((result.get('severity') or {}).get('label') or 'Not clear')
    duration = str((result.get('duration') or {}).get('label') or 'Not clear')
    specialties = result.get('recommended_specialties') or []
    specialty = specialties[0].get('specialty') if specialties else 'General Physician'
    warnings = ' '.join(result.get('warning_signs') or []) or 'None reported.'
    result['care'] = {'setting': setting, 'steps': steps}
    result['possible_causes'] = (_POSSIBLE_CAUSES.get(cats[0] if cats else '', _POSSIBLE_CAUSES['general']))[:3]
    result['next_steps'] = _build_next_steps(setting, specialty, simple)
    result['ai_summary'] = (
        f'Patient said: {said or "No description yet."} '
        f'Symptoms: {names}. Severity: {severity}. Duration: {duration}. '
        f'Decision: {_CARE_LINE[setting]} '
        f'Suggested specialty: {specialty}. Warning signs: {warnings}'
    )
    return result


def merge_answers(answers: list[dict], extracted: list[dict]) -> list[dict]:
    merged = [dict(a) for a in answers]
    for e in extracted:
        exists = any(
            a.get('key') == e['key'] or str(a.get('key', '')).startswith(e['key'] + '.')
            for a in merged
        )
        if not exists:
            merged.append(e)
    return merged

def build_result(cats: list[str], answers: list[dict], texts: list[str], patient: Optional[PatientContext], simple: bool = False) -> dict:
    assoc = collect_assoc(answers)
    sev_raw = answer_sev(answers)
    onset = answer_onset(answers)
    risk = compute_risk(cats, assoc, texts, sev_raw)
    warn_signs = risk['emergency'] + risk['urgent']

    sev_map = {'little': 'mild', 'medium': 'moderate', 'severe': 'severe'}
    sev_level = sev_map.get(sev_raw, SEV_FALLBACK) if sev_raw else SEV_FALLBACK

    critical_cats = 'chest' in cats or 'breathing' in cats
    urgency = 'green'
    if risk['emergency']:
        urgency = 'red'
    elif risk['urgent']:
        urgency = 'orange'
    elif sev_level == 'severe':
        urgency = 'red' if critical_cats else 'orange'
    elif critical_cats and sev_level == 'moderate':
        urgency = 'orange'
    elif critical_cats:
        urgency = 'yellow'
    elif sev_level == 'moderate':
        urgency = 'yellow'
    elif onset.get('days') is not None and onset['days'] >= 8:
        urgency = 'yellow'

    if simple:
        reason = lang.t('reason_simple.' + urgency, _fallback=REASON_SIMPLE_FALLBACK[urgency])
    elif urgency == 'red':
        reason = lang.t('reason.red')
    elif urgency == 'orange':
        reason = lang.t('reason.orange')
    elif urgency == 'yellow':
        reason = lang.t('reason.yellow')
    else:
        reason = lang.t('reason.routine')

    symptoms = extract_symptoms(texts)
    specialties = compute_specialties(cats, patient)
    result = {
        'symptoms': symptoms,
        'duration': onset,
        'severity': {'level': sev_level, 'label': SEVERITY_LABEL[sev_level]},
        'urgency': {'level': urgency, 'label': URGENCY_LABEL[urgency]},
        'recommended_specialties': specialties,
        'emergency_flag': urgency == 'red',
        'warning_signs': warn_signs,
        'reason': reason,
        'disclaimer': DISCLAIMER,
    }
    return _with_care(result, texts, cats, simple)


REASON_SIMPLE_FALLBACK = {
    'red': 'Go to a hospital right now. This is an emergency. Do not wait.',
    'orange': 'See a doctor today. Do not wait long.',
    'yellow': 'See a doctor in the next day or two.',
    'green': 'No hurry. You can see a doctor when it is convenient for you.',
}

MULTI_ASSOC_KEYS = {
    'Q_fever_assoc', 'Q_chest_assoc', 'Q_head_assoc', 'Q_stomach_assoc', 'Q_skin_assoc',
    'Q_bone_assoc', 'Q_ent_assoc', 'Q_women_assoc', 'Q_child_assoc', 'Q_urinary_assoc',
    'Q_mental_assoc', 'Q_eye_assoc', 'Q_dental_assoc',
}


def next_chat_turn(messages: list[dict], answers: list[dict], patient: Optional[dict] = None, simple: bool = False) -> dict:
    """Main adaptive conversation driver (see the TS port).

    Returns ``{'type': 'question', ...}`` or ``{'type': 'result', triage: ...}``.
    """
    texts = patient_texts(messages)
    answers = answers or []
    p = PatientContext(
        age=patient.get('age') if patient else None,
        gender=patient.get('gender') if patient else None,
        existing_conditions=patient.get('existing_conditions') if patient else None,
    )

    cats = L.detect_categories(texts)

    if not cats and answers:
        seen_cats: set[str] = set()
        for a in answers:
            ak = a.get('key', '')
            if ak == 'category':
                continue
            for cat, qlist in QUESTIONS.items():
                if any(q.id == ak or ak.startswith(q.id + '.') for q in qlist):
                    seen_cats.add(cat)
                    break
        for c in seen_cats:
            cats.append(c)

    if not cats and not answers:
        return {'type': 'question', 'question': build_category_question(simple), 'done': False}

    cat_answer = answer_indent(answers, 'category')
    if cat_answer and cat_answer.get('answer') != 'not_sure':
        chosen = str(cat_answer.get('answer'))
        if chosen not in cats:
            cats.insert(0, chosen)
    if not cats and cat_answer and cat_answer.get('answer') == 'not_sure':
        fallback_answer = answer_indent(answers, 'category_fallback')
        if fallback_answer is None:
            return {'type': 'question', 'question': build_category_fallback_question(simple), 'done': False}
        mapped = CATEGORY_FALLBACK_MAP.get(str(fallback_answer.get('answer')))
        if mapped is None:
            return {'type': 'result', 'triage': build_fallback_general(simple)}
        cats = [mapped]

    all_answers = merge_answers(answers, extract_answers(texts, cats))
    assoc = collect_assoc(all_answers)
    sev_raw = answer_sev(all_answers)
    risk = compute_risk(cats, assoc, texts, sev_raw)
    warn_signs = risk['emergency'] + risk['urgent']
    high_risk = [c for c in cats if c in ('chest', 'head', 'breathing')]
    if warn_signs and high_risk:
        return {'type': 'result', 'triage': build_result(cats, all_answers, texts, p, simple)}

    index = 0
    while True:
        progressed = False
        found = None
        for cat in cats:
            qlist = QUESTIONS.get(cat, [])
            if index < len(qlist):
                progressed = True
                q = qlist[index]
                prev = answer_indent(all_answers, q.id)
                answered_values = answered_values_for(all_answers, q.id)
                if prev and prev.get('answer') == 'not_sure' and not prev.get('rephrased'):
                    found = {'type': 'question', 'question': to_out(q, True, simple, answered_values), 'done': False}
                    break
                if prev and prev.get('from_text') and q.id in MULTI_ASSOC_KEYS:
                    found = {'type': 'question', 'question': to_out(q, False, simple, answered_values), 'done': False}
                    break
                if prev is None:
                    found = {'type': 'question', 'question': to_out(q, False, simple, answered_values), 'done': False}
                    break
        if found:
            return found
        if not progressed:
            break
        index += 1

    return {'type': 'result', 'triage': build_result(cats, all_answers, texts, p, simple)}
"""Triage lexicon: categories, keywords, question bank, specialty mapping.

The question bank and every user-facing string live in
``app/resources/languages/en.json`` so translations can be added without code
changes (set ``LANGUAGE`` in the environment).
"""
from __future__ import annotations

import re
from typing import Optional

from ...services.languages import lang
from .types import Option, PatientContext, Question

# Order matters: it drives question priority when multiple categories are found.
CATEGORIES = [
    'fever', 'stomach', 'chest', 'breathing', 'head', 'bone', 'skin', 'ent', 'women', 'child',
    'urinary', 'mental', 'eye', 'dental',
]

CATEGORY_LABEL = {c: lang.t('category_label.' + c, _fallback=c) for c in CATEGORIES}
CATEGORY_EMOJI = {c: lang.t('category_emoji.' + c, _fallback=c) for c in CATEGORIES}

KEYWORDS: dict[str, list[str]] = {
    'fever': ['fever', 'feverish', 'temperature', 'temp', 'chills', 'shivering', 'cold', 'body ache', 'bodyache', 'body pain', 'bukhar', 'garmi', 'jwaram', 'jwar', 'gummam', 'dengue', 'malaria', 'typhoid', 'flu', 'influenza', 'covid', 'infection'],
    'stomach': ['stomach', 'stomach pain', 'stomach ache', 'stomachache', 'abdomen', 'abdominal', 'belly', 'tummy', 'vomiting', 'vomit', 'throwing up', 'nausea', 'diarrhoea', 'diarrhea', 'loose motion', 'loose stool', 'gas', 'acidity', 'heartburn', 'indigestion', 'constipation', 'poisoning', 'pet dard', 'ulti', 'dast', 'kadupu', 'kadupu noppi', 'kakkulu', 'vantulu', 'gastritis', 'ulcer', 'appendicitis', 'gallbladder', 'liver', 'jaundice', 'food poisoning', 'bloating', 'ibs', 'colitis', 'piles', 'fissure'],
    'chest': ['chest', 'chest pain', 'chest tightness', 'chest pressure', 'heart', 'palpitation', 'palpitations', 'cardiac', 'pounding', 'seene', 'chhati', 'dil', 'gunde', 'gundelu', 'eduru', 'angina', 'heart attack', 'chest heaviness', 'chest burning', 'chest discomfort', 'heart pain'],
    'breathing': ['breath', 'breathing', 'breathless', 'breathlessness', 'shortness of breath', 'short of breath', 'wheeze', 'wheezing', 'cough', 'coughing', 'suffocating', 'suffocation', 'saans', 'khansi', 'saans lene me dikkat', 'swasam', 'dikkubadi', 'digubadi', 'asthma', 'pneumonia', 'bronchitis', 'copd', 'tuberculosis', 'phlegm', 'sputum', 'whistling'],
    'head': ['headache', 'headaches', 'head pain', 'head ache', 'dizzy', 'dizziness', 'vertigo', 'faint', 'fainting', 'numb', 'numbness', 'vision', 'migraine', 'seizure', 'seizures', 'convulsion', 'blurred', 'slurred', 'slurring', 'droop', 'drooping', 'sir dard', 'chakkar', 'behosh', 'kamjori', 'tala noppi', 'tala tippu', 'tala tirugu', 'moorecha', 'stroke', 'paralysis', 'memory loss', 'confusion', 'tremor', 'tremors'],
    'bone': ['knee', 'bone', 'joint', 'joints', 'fall', 'fell', 'fracture', 'back pain', 'sprain', 'swell', 'swelling', 'swollen', 'twist', 'injury', 'injured', 'muscle', 'leg', 'arm', 'chot', 'haddi', 'gir', 'moch', 'sujan', 'noppi', 'eluku', 'elukula noppi', 'kaalu', 'cheyyi', 'arthritis', 'sciatica', 'slip disc', 'spondylitis', 'osteoporosis', 'gout'],
    'skin': ['rash', 'rashes', 'skin', 'itch', 'itching', 'burn', 'wound', 'boil', 'acne', 'hives', 'kharish', 'daag', 'jala', 'foda', 'ghav', 'durada', 'dappulu', 'gayam', 'gayalu', 'eczema', 'psoriasis', 'fungal', 'ringworm', 'cellulitis', 'abscess', 'dandruff'],
    'ent': ['ear', 'ears', 'throat', 'nose', 'runny nose', 'blocked nose', 'stuffy nose', 'hearing', 'sinus', 'tonsil', 'sore throat', 'throat pain', 'kan dard', 'gala', 'naak', 'kan', 'chevi', 'chevi noppi', 'gonthu', 'mukku', 'sinusitis', 'tonsillitis', 'otitis', 'hearing loss', 'tinnitus', 'snoring', 'nose bleed', 'nosebleed', 'trouble swallowing'],
    'women': ['period', 'periods', 'pregnancy', 'pregnant', 'menstrual', 'menstruation', 'vaginal', 'cramps', 'mahwari', 'garbh', 'ruthuvu', 'garabham', 'pcod', 'pcos', 'fibroid', 'fibroids', 'menopause', 'white discharge', 'missed period', 'irregular period'],
    'child': ['child', 'children', 'baby', 'toddler', 'infant', 'kid', 'bachcha', 'bachhe', 'bache', 'pilla', 'pilladu', 'papa', 'bidda', 'newborn', 'vaccination', 'immunization', 'not feeding', 'not eating'],
    'urinary': ['urine', 'urinary', 'urination', 'urinate', 'pee', 'peeing', 'painful urination', 'burning urine', 'frequent urination', 'blood in urine', 'no urine', 'not passing urine', 'kidney', 'kidney pain', 'kidney stone', 'flank pain', 'uti', 'urine infection', 'bladder', 'prostate', 'peshab', 'mutra', 'mutram', 'alludu', 'kidney noppi'],
    'mental': ['anxiety', 'anxious', 'depression', 'depressed', 'panic', 'panic attack', 'stress', 'stressed', 'mental', 'mood', 'low mood', 'sad', 'hopeless', 'suicidal', 'suicide', 'self harm', 'self-harm', 'insomnia', 'cannot sleep', 'not sleeping', 'sleep problem', 'hallucination', 'hearing voices', 'ocd', 'ptsd', 'chinta', 'manasika', 'manasika samasya', 'addiction', 'alcohol withdrawal'],
    'eye': ['eye', 'eyes', 'eye pain', 'red eye', 'itchy eyes', 'eye infection', 'conjunctivitis', 'cataract', 'glaucoma', 'eye injury', 'dry eye', 'vision loss', 'blurred vision', 'double vision', 'kannu', 'aankh', 'aankhon'],
    'dental': ['tooth', 'teeth', 'toothache', 'tooth pain', 'dental', 'gum', 'gums', 'gum pain', 'cavity', 'mouth', 'jaw pain', 'wisdom tooth', 'bleeding gums', 'swollen gum', 'dant', 'daant', 'dant dard', 'pallu', 'pallu noppi'],
}

# Everyday phrases mapped to the clinical words the matcher understands.
# Longer phrases must come before their shorter parts.
NORMALIZATIONS: list[tuple[str, str]] = [
    ('shortness of breath', 'breath'),
    ('short of breath', 'breath'),
    ('difficulty breathing', 'breath'),
    ('hard to breathe', 'breath'),
    ('trouble breathing', 'breath'),
    ("can't breathe", 'breath'),
    ('cannot breathe', 'breath'),
    ('can not breathe', 'breath'),
    ('unable to breathe', 'breath'),
    ('chest tightness', 'chest pain'),
    ('tightness in chest', 'chest pain'),
    ('pressure in chest', 'chest pain'),
    ('chest pressure', 'chest pain'),
    ('heavy chest', 'chest pain'),
    ('stomach ache', 'stomach pain'),
    ('stomachache', 'stomach pain'),
    ('tummy ache', 'stomach pain'),
    ('loose motions', 'diarrhoea'),
    ('loose motion', 'diarrhoea'),
    ('loose stools', 'diarrhoea'),
    ('loose stool', 'diarrhoea'),
    ('watery stool', 'diarrhoea'),
    ('throwing up', 'vomiting'),
    ('threw up', 'vomiting'),
    ('throw up', 'vomiting'),
    ('puking', 'vomiting'),
    ('puked', 'vomiting'),
    ('high temperature', 'fever'),
    ('high temp', 'fever'),
    ('head pain', 'headache'),
    ('head ache', 'headache'),
    ('body pain', 'body ache'),
    ('sore body', 'body ache'),
    ('whole body pain', 'body ache'),
    ('throat pain', 'sore throat'),
    ('painful swallowing', 'sore throat'),
    ('menstrual cramps', 'period'),
    ('period pain', 'period'),
    ('runny nose', 'nose'),
    ('blocked nose', 'nose'),
    ('stuffy nose', 'nose'),
    ('tooth ache', 'tooth pain'),
    ('pain while passing urine', 'burning urine'),
    ('pain while urinating', 'burning urine'),
    ('burning while peeing', 'burning urine'),
    ('burns when i pass urine', 'burning urine'),
    ('burns when passing urine', 'burning urine'),
    ('burning when i pass urine', 'burning urine'),
    ('burning when passing urine', 'burning urine'),
    ('burns when i pee', 'burning urine'),
    ('burning when i pee', 'burning urine'),
    ('pain when i pass urine', 'burning urine'),
    ('pain when passing urine', 'burning urine'),
    ('pain when i pee', 'burning urine'),
    ('heart attack', 'chest pain'),
    ('chest heaviness', 'chest pain'),
    ('chest discomfort', 'chest pain'),
    ('eye redness', 'red eye'),
    ('cannot pass urine', 'no urine'),
    ('unable to pass urine', 'no urine'),
    ('difficulty swallowing', 'trouble swallowing'),
    ("can't sleep", 'cannot sleep'),
    ('cant sleep', 'cannot sleep'),
    ('feeling low', 'low mood'),
]

CATEGORY_REASON: dict[str, str] = {
    'fever': 'Fever or infection symptoms',
    'stomach': 'Stomach or digestive symptoms',
    'chest': 'Chest pain or heart symptoms',
    'breathing': 'Breathing or lung symptoms',
    'head': 'Headache, dizziness or nerve symptoms',
    'bone': 'Bone, joint or injury symptoms',
    'skin': 'Skin, rash or wound symptoms',
    'ent': 'Ear, nose or throat symptoms',
    'women': "Women's health symptoms",
    'child': 'Child health symptoms',
    'urinary': 'Urine or kidney symptoms',
    'mental': 'Mental health or mood symptoms',
    'eye': 'Eye or vision symptoms',
    'dental': 'Tooth, gum or mouth symptoms',
}


def normalize_text(value: str) -> str:
    """Lowercase, tidy punctuation and map everyday phrases to canonical words."""
    text = value.lower().replace('\u2018', "'").replace('\u2019', "'")
    text = re.sub(r'\s+', ' ', text).strip()
    for source, target in NORMALIZATIONS:
        pattern = r'(^|\W)' + re.escape(source) + r'(?=\W|$)'
        text = re.sub(pattern, lambda m, t=target: m.group(1) + t, text)
    return re.sub(r'\s+', ' ', text).strip()


def find_keyword(text: str, keyword: str) -> int:
    """Find a keyword at a word boundary, accepting simple plurals."""
    haystack = text if text.startswith(' ') else ' ' + text + ' '
    needle = ' ' + keyword
    start = 0
    while start <= len(haystack):
        at = haystack.find(needle, start)
        if at == -1:
            return -1
        i = at + len(needle)
        if haystack.startswith('es', i):
            i += 2
        elif haystack[i:i + 1] == 's':
            i += 1
        after = haystack[i:i + 1]
        if not after or after in ' .,!?;:':
            return at
        start = at + 1
    return -1


def has_word(text: str, word: str) -> bool:
    return find_keyword(text, word) != -1

# Mirrors backend/src/constants/specialties.ts
SPECIALTIES = {
    'D001': {'name': 'General Physician', 'department': 'General Medicine'},
    'D002': {'name': 'Cardiologist', 'department': 'Cardiology'},
    'D003': {'name': 'Orthopedic Specialist', 'department': 'Orthopedics'},
    'D004': {'name': 'Gynecologist', 'department': 'Gynecology'},
    'D005': {'name': 'Neurologist', 'department': 'Neurology'},
    'D006': {'name': 'Dermatologist', 'department': 'Dermatology'},
    'D007': {'name': 'Pediatrician', 'department': 'Pediatrics'},
    'D008': {'name': 'ENT Specialist', 'department': 'ENT'},
    'D009': {'name': 'Pulmonologist', 'department': 'Pulmonology'},
    'D010': {'name': 'Endocrinologist', 'department': 'Endocrinology'},
    'D011': {'name': 'Gastroenterologist', 'department': 'Gastroenterology'},
    'D012': {'name': 'Urologist', 'department': 'Urology'},
    'D013': {'name': 'Psychiatrist', 'department': 'Psychiatry'},
    'D014': {'name': 'Ophthalmologist', 'department': 'Ophthalmology'},
    'D015': {'name': 'Dentist', 'department': 'Dental Care'},
}

CATEGORY_SPECIALTY_SCORES: dict[str, dict[str, int]] = {
    'fever': {'D001': 8, 'D007': 6},
    'stomach': {'D011': 12, 'D001': 7, 'D004': 4, 'D007': 3},
    'chest': {'D002': 12, 'D001': 3},
    'breathing': {'D009': 12, 'D002': 4, 'D001': 3},
    'head': {'D005': 10, 'D001': 4},
    'bone': {'D003': 10, 'D001': 3},
    'skin': {'D006': 10, 'D001': 3},
    'ent': {'D008': 10, 'D001': 3},
    'women': {'D004': 10, 'D001': 3},
    'child': {'D007': 10, 'D001': 3},
    'urinary': {'D012': 12, 'D001': 4, 'D010': 2},
    'mental': {'D013': 12, 'D001': 3},
    'eye': {'D014': 12, 'D001': 2},
    'dental': {'D015': 12, 'D001': 3},
}


def _option(option_id: str) -> Option:
    return Option(
        id=option_id,
        emoji=lang.t('option_emoji.' + option_id, _fallback=option_id),
        text=lang.t('option_text.' + option_id, _fallback=option_id),
    )


NOT_SURE = _option('not_sure')


def _build_questions() -> dict[str, list[Question]]:
    bank: dict[str, list[Question]] = {}
    for cat in CATEGORIES:
        items = []
        for entry in lang.section('questions').get(cat, []):
            options = [_option(o) for o in entry.get('options', [])]
            options.append(NOT_SURE)
            items.append(
                Question(
                    id=entry['id'],
                    prompt=entry['prompt'],
                    simple_prompt=entry.get('simple', entry['prompt']),
                    options=options,
                )
            )
        bank[cat] = items
    return bank


QUESTIONS = _build_questions()


def detect_categories(texts: list[str]) -> list[str]:
    """Return detected categories in the order they appear in the text."""
    joined = normalize_text(' '.join(texts))
    hits = []
    for cat in CATEGORIES:
        for kw in KEYWORDS[cat]:
            at = find_keyword(joined, kw)
            if at == -1:
                continue
            hits.append((at, cat))
            break
    hits.sort(key=lambda h: h[0])
    cats = [cat for _, cat in hits]

    # "Burning when I pass urine" is a urinary symptom, not a skin burn.
    # Only keep the skin category alongside urinary when there is a clear skin sign.
    if 'urinary' in cats and 'skin' in cats:
        strong_skin = any(
            find_keyword(joined, kw) != -1
            for kw in ('rash', 'skin', 'itch', 'wound', 'boil', 'acne', 'hives')
        )
        if not strong_skin:
            return [cat for cat in cats if cat != 'skin']
    return cats
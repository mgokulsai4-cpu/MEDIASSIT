function firstSentences(text: string, max = 2): string {
  const parts = text
    .split(/[.!?]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
  return parts.slice(0, max).join('. ') + (parts.length > max ? '.' : '');
}

export interface ExtractiveSummaryOut {
  ai_summary: {
    main_complaint: string;
    findings: string;
    diagnosis: string;
    treatment: string;
    follow_up: string;
  };
  model_used: string;
}

const SECTION_KEYS: { label: string; field: keyof ExtractiveSummaryOut['ai_summary'] }[] = [
  { label: 'follow-up', field: 'follow_up' },
  { label: 'followup', field: 'follow_up' },
  { label: 'treatment', field: 'treatment' },
  { label: 'prescription', field: 'treatment' },
  { label: 'diagnosis', field: 'diagnosis' },
  { label: 'observations', field: 'findings' },
  { label: 'symptoms', field: 'main_complaint' },
];

function trimValue(raw: string): string {
  return raw.trim().replace(/^[:-]+/, '').trim();
}

/**
 * Lightweight deterministic summarizer used when the transformer model is
 * not configured. Replaced seamlessly by the Python report agent when
 * REPORT_MODEL points to a BART/T5 model.
 */
export function extractiveSummary(reportText: string): ExtractiveSummaryOut {
  const out: ExtractiveSummaryOut['ai_summary'] = {
    main_complaint: '',
    findings: '',
    diagnosis: '',
    treatment: '',
    follow_up: '',
  };

  const lower = reportText.toLowerCase();
  const segments: { start: number; end: number; field: keyof ExtractiveSummaryOut['ai_summary'] }[] = [];

  SECTION_KEYS.forEach(({ label, field }, i) => {
    const idx = lower.indexOf(label + ':');
    if (idx < 0) return;
    const nextCandidates = SECTION_KEYS.slice(i + 1)
      .map((s) => lower.indexOf(s.label + ':'))
      .filter((n) => n > idx);
    const nextIdx = nextCandidates.length ? nextCandidates[0] : reportText.length;
    segments.push({ start: idx + label.length + 1, end: nextIdx, field });
  });

  if (segments.length === 0) {
    out.main_complaint = firstSentences(reportText, 3);
  } else {
    for (const seg of segments) {
      const value = trimValue(reportText.slice(seg.start, seg.end));
      if (value) out[seg.field] = value;
    }
  }

  return { ai_summary: out, model_used: 'extractive-heuristic-v1' };
}

/* -------------------------------------------------------------------------- */
/* Structured report analysis                                                 */
/* -------------------------------------------------------------------------- */

export type ReportType = 'lab' | 'imaging' | 'prescription' | 'discharge' | 'consultation' | 'other';
export type LabStatus = 'high' | 'low' | 'normal' | 'abnormal' | 'unknown';

export interface LabValue {
  name: string;
  canonical: string;
  value: number;
  display: string;
  unit: string;
  reference: string;
  status: LabStatus;
}

export interface ScanInsight {
  title: string;
  report_type: ReportType;
  report_type_label: string;
  report_date: string;
  patient_name: string;
  hospital: string;
  headline: string;
  points: string[];
  key_findings: string[];
  abnormal_values: string[];
  lab_values: LabValue[];
  diagnoses: string[];
  medications: string[];
  follow_up: string[];
  allergies: string[];
  vitals: string[];
  red_flags: string[];
  quality: { characters: number; lines: number; confidence: 'high' | 'medium' | 'low' };
}

export interface DigestPatient {
  patient_id: string;
  name: string;
  age?: number | null;
  gender?: string;
  blood_group?: string;
  allergies?: string[];
  existing_conditions?: string[];
}

export interface DigestSourceScan {
  scan_id: string;
  title?: string;
  report_type?: ReportType;
  report_date?: string;
  created_at?: Date | string;
  raw_text?: string;
  ai_summary?: string;
  summary_json?: ScanInsight | null;
}

export interface DigestSourceReport {
  report_id: string;
  doctor_diagnosis: string;
  treatment?: string;
  prescription?: string;
  follow_up?: string;
  symptoms?: string[];
  clinical_observations?: string;
  created_at?: Date | string;
  doctor_name?: string;
}

export interface ReportDigestSection {
  key: string;
  title: string;
  points: string[];
}

export interface PatientReportDigest {
  patient: {
    patient_id: string;
    name: string;
    age?: number | null;
    gender?: string;
    blood_group?: string;
    allergies: string[];
    existing_conditions: string[];
  };
  overview: {
    total_reports: number;
    scanned_reports: number;
    clinical_reports: number;
    report_types: string[];
    date_range: { from: string; to: string } | null;
    generated_at: string;
  };
  headline: string;
  key_points: string[];
  sections: ReportDigestSection[];
  red_flags: string[];
  disclaimer: string;
}

interface LabReference {
  aliases: string[];
  low?: number;
  high?: number;
  unit: string;
  criticalLow?: number;
  criticalHigh?: number;
}

const TYPE_LABELS: Record<ReportType, string> = {
  lab: 'Lab report',
  imaging: 'Imaging report',
  prescription: 'Prescription',
  discharge: 'Discharge summary',
  consultation: 'Consultation note',
  other: 'Medical report',
};

const LAB_LABELS: Record<string, string> = {
  hemoglobin: 'Hemoglobin',
  hba1c: 'HbA1c',
  wbc: 'WBC',
  platelets: 'Platelets',
  rbc: 'RBC',
  hematocrit: 'Hematocrit',
  mcv: 'MCV',
  mch: 'MCH',
  mchc: 'MCHC',
  rdw: 'RDW',
  esr: 'ESR',
  crp: 'CRP',
  glucose_fasting: 'Fasting glucose',
  glucose_random: 'Blood glucose',
  creatinine: 'Creatinine',
  urea: 'Urea',
  sodium: 'Sodium',
  potassium: 'Potassium',
  chloride: 'Chloride',
  calcium: 'Calcium',
  cholesterol_total: 'Total cholesterol',
  ldl: 'LDL cholesterol',
  hdl: 'HDL cholesterol',
  triglycerides: 'Triglycerides',
  alt: 'ALT (SGPT)',
  ast: 'AST (SGOT)',
  bilirubin: 'Bilirubin',
  tsh: 'TSH',
  t3: 'T3',
  t4: 'T4',
  uric_acid: 'Uric acid',
  vitamin_d: 'Vitamin D',
  vitamin_b12: 'Vitamin B12',
  psa: 'PSA',
  inr: 'INR',
  d_dimer: 'D-dimer',
  troponin: 'Troponin',
};

const LAB_REFERENCES: Record<string, LabReference> = {
  hemoglobin: {
    aliases: ['hemoglobin', 'haemoglobin', 'hgb', 'hb'],
    low: 12,
    high: 17,
    unit: 'g/dL',
    criticalLow: 7,
    criticalHigh: 20,
  },
  hba1c: {
    aliases: ['hemoglobin a1c', 'glycated hemoglobin', 'glycosylated hemoglobin', 'hba1c'],
    high: 5.7,
    unit: '%',
    criticalHigh: 9,
  },
  wbc: {
    aliases: ['white blood cell count', 'white blood cells', 'total leukocyte count', 'leukocyte count', 'leucocyte count', 'wbc', 'tlc'],
    low: 4,
    high: 11,
    unit: '10^3/uL',
    criticalLow: 2,
    criticalHigh: 20,
  },
  platelets: {
    aliases: ['platelet count', 'platelets', 'platelet', 'plt'],
    low: 150,
    high: 450,
    unit: '10^3/uL',
    criticalLow: 50,
    criticalHigh: 1000,
  },
  rbc: {
    aliases: ['red blood cell count', 'red blood cells', 'erythrocyte count', 'rbc'],
    low: 4.2,
    high: 5.9,
    unit: '10^6/uL',
  },
  hematocrit: {
    aliases: ['hematocrit', 'haematocrit', 'hct', 'pcv'],
    low: 36,
    high: 52,
    unit: '%',
  },
  mcv: { aliases: ['mean corpuscular volume', 'mcv'], low: 80, high: 100, unit: 'fL' },
  mch: { aliases: ['mean corpuscular hemoglobin', 'mch'], low: 27, high: 33, unit: 'pg' },
  mchc: { aliases: ['mean corpuscular hemoglobin concentration', 'mchc'], low: 32, high: 36, unit: 'g/dL' },
  rdw: { aliases: ['red cell distribution width', 'rdw'], high: 14.5, unit: '%' },
  esr: { aliases: ['erythrocyte sedimentation rate', 'esr'], high: 20, unit: 'mm/hr' },
  crp: { aliases: ['c reactive protein', 'c-reactive protein', 'crp'], high: 5, unit: 'mg/L', criticalHigh: 100 },
  glucose_fasting: {
    aliases: ['fasting blood sugar', 'fasting blood glucose', 'fasting glucose', 'fbs', 'fbg'],
    low: 70,
    high: 100,
    unit: 'mg/dL',
    criticalLow: 50,
    criticalHigh: 300,
  },
  glucose_random: {
    aliases: ['postprandial blood sugar', 'post prandial blood sugar', 'random blood sugar', 'random glucose', 'blood glucose', 'blood sugar', 'ppbs', 'rbs'],
    low: 70,
    high: 140,
    unit: 'mg/dL',
    criticalLow: 50,
    criticalHigh: 300,
  },
  creatinine: {
    aliases: ['serum creatinine', 'creatinine'],
    low: 0.6,
    high: 1.3,
    unit: 'mg/dL',
    criticalHigh: 3,
  },
  urea: { aliases: ['blood urea nitrogen', 'bun', 'urea'], low: 7, high: 20, unit: 'mg/dL', criticalHigh: 60 },
  sodium: { aliases: ['sodium', 'na'], low: 135, high: 145, unit: 'mEq/L', criticalLow: 120, criticalHigh: 155 },
  potassium: { aliases: ['potassium', 'k'], low: 3.5, high: 5.1, unit: 'mEq/L', criticalLow: 2.5, criticalHigh: 6 },
  chloride: { aliases: ['chloride', 'cl'], low: 98, high: 107, unit: 'mEq/L' },
  calcium: { aliases: ['calcium', 'ca'], low: 8.5, high: 10.5, unit: 'mg/dL', criticalLow: 6, criticalHigh: 13 },
  cholesterol_total: {
    aliases: ['total cholesterol', 'cholesterol total', 'cholesterol'],
    high: 200,
    unit: 'mg/dL',
    criticalHigh: 300,
  },
  ldl: { aliases: ['ldl cholesterol', 'ldl'], high: 100, unit: 'mg/dL' },
  hdl: { aliases: ['hdl cholesterol', 'hdl'], low: 40, unit: 'mg/dL' },
  triglycerides: { aliases: ['triglycerides', 'triglyceride', 'tgl'], high: 150, unit: 'mg/dL', criticalHigh: 500 },
  alt: { aliases: ['alanine transaminase', 'sgpt', 'alt'], high: 56, unit: 'U/L', criticalHigh: 200 },
  ast: { aliases: ['aspartate transaminase', 'sgot', 'ast'], high: 40, unit: 'U/L', criticalHigh: 200 },
  bilirubin: { aliases: ['total bilirubin', 'bilirubin'], high: 1.2, unit: 'mg/dL', criticalHigh: 3 },
  tsh: {
    aliases: ['thyroid stimulating hormone', 'tsh'],
    low: 0.4,
    high: 4,
    unit: 'mIU/L',
    criticalLow: 0.1,
    criticalHigh: 10,
  },
  t3: { aliases: ['triiodothyronine', 't3'], low: 80, high: 200, unit: 'ng/dL' },
  t4: { aliases: ['thyroxine', 't4'], low: 5, high: 12, unit: 'ug/dL' },
  uric_acid: { aliases: ['uric acid'], low: 3.4, high: 7, unit: 'mg/dL' },
  vitamin_d: {
    aliases: ['25 oh vitamin d', '25-hydroxy vitamin d', 'vitamin d3', 'vitamin d'],
    low: 30,
    high: 100,
    unit: 'ng/mL',
  },
  vitamin_b12: { aliases: ['vitamin b12', 'b12'], low: 200, high: 900, unit: 'pg/mL' },
  psa: { aliases: ['prostate specific antigen', 'psa'], high: 4, unit: 'ng/mL' },
  inr: { aliases: ['inr'], low: 0.8, high: 1.2, unit: '', criticalHigh: 4 },
  d_dimer: { aliases: ['d dimer', 'd-dimer'], high: 0.5, unit: 'mg/L' },
  troponin: { aliases: ['troponin i', 'troponin t', 'troponin', 'trop i', 'trop t'], high: 0.04, unit: 'ng/mL', criticalHigh: 0.4 },
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_INDEX: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const LAB_LINE = /^([A-Za-z][A-Za-z0-9 .%()/_+-]{1,48}?)\s*[:\-]?\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*([A-Za-z%µμ/^0-9.]+)?\s*(.*)$/;

const SECTION_LABELS = {
  diagnoses: ['diagnosis', 'final diagnosis', 'clinical diagnosis', 'impression', 'assessment', 'conclusion'],
  findings: ['findings', 'observations', 'results', 'investigations', 'investigation', 'test results', 'report', 'comments', 'remarks'],
  medications: ['prescription', 'medications', 'medication', 'drugs', 'rx', 'treatment'],
  followUp: ['follow up', 'follow-up', 'followup', 'next visit', 'review', 'recommendations', 'recommendation', 'plan', 'advice'],
  allergies: ['allergy', 'allergies', 'known allergy', 'drug allergy'],
};

const HEADING_SET = new Set<string>([
  ...SECTION_LABELS.diagnoses,
  ...SECTION_LABELS.findings,
  ...SECTION_LABELS.medications,
  ...SECTION_LABELS.followUp,
  ...SECTION_LABELS.allergies,
  'patient', 'patient name', 'name', 'age', 'sex', 'gender', 'dob', 'date', 'report date',
  'sample date', 'collected', 'received', 'hospital', 'clinic', 'laboratory', 'lab', 'ref',
  'referred by', 'sample type', 'test name', 'vitals', 'symptoms', 'complaint', 'chief complaint',
  'clinical history', 'history', 'bmi', 'weight', 'height',
].map((label) => normalizeLabel(label)));

const ALIAS_INDEX = Object.entries(LAB_REFERENCES)
  .flatMap(([key, ref]) => ref.aliases.map((alias) => ({ key, ref, alias: normalizeLabel(alias) })))
  .sort((a, b) => b.alias.length - a.alias.length);

function normalizeLabel(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeReportText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeLine(value: string): string {
  return value.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

function matchReference(name: string): { key: string; ref: LabReference } | null {
  const normalized = normalizeLabel(name);
  for (const entry of ALIAS_INDEX) {
    if (normalized === entry.alias || normalized.includes(entry.alias)) {
      return { key: entry.key, ref: entry.ref };
    }
  }
  return null;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  return Number.isInteger(value) ? value.toLocaleString('en-US') : String(Math.round(value * 100) / 100);
}

const NUMBER_PATTERN = String.raw`\d{1,3}(?:,\d{3})*(?:\.\d+)?`;

function parseReference(rest: string): string {
  const range = rest.match(new RegExp(`(${NUMBER_PATTERN})\\s*(?:-|–|—|to)\\s*(${NUMBER_PATTERN})`, 'i'));
  if (range) return `${range[1]}–${range[2]}`;
  const lessThan = rest.match(new RegExp(`<\\s*(${NUMBER_PATTERN})`));
  if (lessThan) return `< ${lessThan[1]}`;
  const greaterThan = rest.match(new RegExp(`>\\s*(${NUMBER_PATTERN})`));
  if (greaterThan) return `> ${greaterThan[1]}`;
  return '';
}

function defaultReference(ref: LabReference): string {
  const unit = ref.unit ? ` ${ref.unit}` : '';
  if (ref.low !== undefined && ref.high !== undefined) {
    return `${formatNumber(ref.low)}–${formatNumber(ref.high)}${unit}`;
  }
  if (ref.high !== undefined) return `< ${formatNumber(ref.high)}${unit}`;
  if (ref.low !== undefined) return `> ${formatNumber(ref.low)}${unit}`;
  return '';
}

function parseFlag(rest: string): LabStatus | '' {
  const value = ` ${rest.toLowerCase()} `;
  if (/\b(high|elevated|above normal|increased|abn|h)\b/.test(value)) return 'high';
  if (/\b(low|reduced|below normal|decreased|l)\b/.test(value)) return 'low';
  if (/\b(abnormal|positive|reactive)\b/.test(value)) return 'abnormal';
  if (/\b(normal|negative|n)\b/.test(value)) return 'normal';
  return '';
}

function normalizeLabValue(key: string, value: number, unit: string): number {
  const u = unit.toLowerCase().replace(/μ/g, 'u').replace(/µ/g, 'u');
  switch (key) {
    case 'wbc':
    case 'platelets':
      return value >= 1000 ? value / 1000 : value;
    case 'rbc':
      return value >= 1000 ? value / 1_000_000 : value;
    case 'hemoglobin':
      return value > 30 ? value / 10 : value;
    case 'creatinine':
      return u.includes('umol') || value > 30 ? value / 88.4 : value;
    case 'urea':
      return u.includes('umol') || value > 100 ? value / 2.8 : value;
    case 'glucose_fasting':
    case 'glucose_random':
      return u.includes('mmol') || value < 40 ? value * 18 : value;
    case 'cholesterol_total':
    case 'ldl':
    case 'hdl':
    case 'triglycerides':
      return u.includes('mmol') || value < 20 ? value * 38.67 : value;
    case 'bilirubin':
      return u.includes('umol') || value > 10 ? value / 17.1 : value;
    case 'calcium':
      return u.includes('mmol') || value < 5 ? value * 4 : value;
    case 'vitamin_d':
      return u.includes('nmol') || value > 150 ? value / 2.5 : value;
    default:
      return value;
  }
}

function evaluateLab(key: string, ref: LabReference, value: number, unit: string, explicit: LabStatus | ''): LabStatus {
  if (explicit === 'high' || explicit === 'low' || explicit === 'abnormal' || explicit === 'normal') {
    return explicit;
  }
  const normalized = normalizeLabValue(key, value, unit);
  if (ref.low !== undefined && normalized < ref.low) return 'low';
  if (ref.high !== undefined && normalized > ref.high) return 'high';
  return 'normal';
}

function extractLabValues(lines: string[]): LabValue[] {
  const values: LabValue[] = [];
  for (const line of lines) {
    const match = line.match(LAB_LINE);
    if (!match) continue;
    const rawName = match[1].trim();
    const matched = matchReference(rawName);
    if (!matched) continue;
    const numeric = Number(match[2].replace(/,/g, ''));
    if (!Number.isFinite(numeric)) continue;
    const unit = (match[3] ?? '').trim();
    const rest = match[4] ?? '';
    const reference = parseReference(rest) || defaultReference(matched.ref);
    const explicit = parseFlag(rest);
    const status = evaluateLab(matched.key, matched.ref, numeric, unit, explicit);
    values.push({
      name: LAB_LABELS[matched.key] ?? rawName,
      canonical: matched.key,
      value: numeric,
      display: `${formatNumber(numeric)}${unit ? ` ${unit}` : ''}`,
      unit,
      reference,
      status,
    });
  }

  const seen = new Set<string>();
  return values.filter((value) => {
    const key = `${value.canonical}|${value.value}|${value.display}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function formatLabBullet(value: LabValue): string {
  const status = value.status === 'abnormal' ? 'ABNORMAL' : value.status.toUpperCase();
  const reference = value.reference ? ` (reference ${value.reference})` : '';
  return `${value.name} ${value.display} — ${status}${reference}`;
}

function isLabLikeLine(line: string): boolean {
  if (/\b(g\/dl|mg\/dl|u\/l|iu\/l|mmol\/l|meq\/l|ng\/ml|pg\/ml|\/ul|x10\^|cells\/cu)\b/i.test(line)) {
    return true;
  }
  const match = line.match(LAB_LINE);
  return Boolean(match && matchReference(match[1]));
}

function cleanBullet(value: string): string {
  return value
    .replace(/^[•*–—]\s*/, '')
    .replace(/^\d{1,2}[.)]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

function expandSectionValues(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const cleaned = cleanBullet(value);
    if (!cleaned || /^(nil|none|n\/a|na|not applicable|normal)$/i.test(cleaned)) continue;
    out.push(...cleaned.split(/\s*;\s*/).map(cleanBullet).filter(Boolean));
  }
  return unique(out);
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

function headingOf(line: string): { label: string; value: string } | null {
  const cleaned = normalizeLine(line).replace(/^[•*\-–—]\s*/, '');

  const colonMatch = cleaned.match(/^([A-Za-z][A-Za-z0-9 /&().-]{1,48}?)\s*:\s*(.*)$/);
  if (colonMatch) {
    const label = normalizeLabel(colonMatch[1]);
    if (HEADING_SET.has(label)) return { label, value: colonMatch[2].trim() };
  }

  // Allow "Follow-up - review..." without splitting the hyphenated heading.
  const dashMatch = cleaned.match(/^([A-Za-z][A-Za-z0-9 /&(). ]{1,48}?)\s*-\s*(.*)$/);
  if (dashMatch) {
    const label = normalizeLabel(dashMatch[1]);
    if (HEADING_SET.has(label)) return { label, value: dashMatch[2].trim() };
  }

  const plain = normalizeLabel(cleaned.replace(/[:\-]+$/, ''));
  if (HEADING_SET.has(plain)) return { label: plain, value: '' };
  return null;
}

function stripHeadingPrefix(line: string): string {
  const heading = headingOf(line);
  return heading ? heading.value : line;
}

function extractSection(lines: string[], labels: string[]): string[] {
  const wanted = new Set(labels.map(normalizeLabel));
  const out: string[] = [];
  let active = false;

  for (const line of lines) {
    const heading = headingOf(line);
    if (heading) {
      if (wanted.has(heading.label)) {
        active = true;
        if (heading.value) out.push(heading.value);
        continue;
      }
      if (active) break;
      continue;
    }
    if (!active) continue;
    const cleaned = normalizeLine(line);
    if (!cleaned) continue;
    out.push(cleaned);
    if (out.length >= 14) break;
  }

  return out.map(cleanBullet).filter(Boolean);
}

function extractDiagnoses(lines: string[]): string[] {
  const section = extractSection(lines, SECTION_LABELS.diagnoses);
  const inline: string[] = [];
  for (const line of lines) {
    const match = line.match(/\b(?:diagnosis|impression|assessment)\s*[:\-]\s*(.+)$/i);
    if (match) inline.push(match[1]);
  }
  return unique([...expandSectionValues(section), ...expandSectionValues(inline)]).slice(0, 6);
}

function extractMedications(lines: string[]): string[] {
  const section = extractSection(lines, SECTION_LABELS.medications);
  const values = expandSectionValues(section);
  for (const line of lines) {
    if (isLabLikeLine(line)) continue;
    const heading = headingOf(line);
    if (heading) {
      const label = normalizeLabel(heading.label);
      if (SECTION_LABELS.medications.some((item) => normalizeLabel(item) === label) && heading.value) {
        values.push(cleanBullet(heading.value));
      }
      continue;
    }
    if (!/\b(tab|tablet|cap|capsule|syp|syrup|inj|injection|ointment|cream|drops|inhaler)\b/i.test(line)
      && !/\b\d+\s?(mg|ml|mcg|g)\b/i.test(line)) {
      continue;
    }
    values.push(cleanBullet(line));
  }
  return unique(values).slice(0, 10);
}

function extractFollowUp(lines: string[]): string[] {
  const section = extractSection(lines, SECTION_LABELS.followUp);
  const values = expandSectionValues(section);
  for (const line of lines) {
    const heading = headingOf(line);
    if (heading) {
      const label = normalizeLabel(heading.label);
      if (SECTION_LABELS.followUp.some((item) => normalizeLabel(item) === label) && heading.value) {
        values.push(cleanBullet(heading.value));
      }
      continue;
    }
    if (/\b(review|follow up|follow-up|repeat|return if|next visit|come back|recheck)\b/i.test(line)) {
      values.push(cleanBullet(line));
    }
  }
  return unique(values).slice(0, 8);
}

function extractAllergies(lines: string[]): string[] {
  return unique(expandSectionValues(extractSection(lines, SECTION_LABELS.allergies))).slice(0, 5);
}

function isMeaningfulLine(line: string): boolean {
  const lower = line.toLowerCase();
  if (line.length < 12 || line.length > 300) return false;
  if (/^(patient|name|age|sex|gender|date|address|phone|mobile|email|ref|referred|sample|collected|report|hospital|clinic|lab)\b/.test(lower)) {
    return false;
  }
  if (/^[A-Z\s&.-]{4,}$/.test(line) && !/[.!?]/.test(line)) return false;
  return true;
}

function isMedicationLikeLine(line: string): boolean {
  if (/^\s*(tab|tablet|cap|capsule|syp|syrup|inj|injection|ointment|cream|drops|inhaler)\b/i.test(line)) {
    return true;
  }
  return /\b\d+\s?(mg|ml|mcg|g)\b/i.test(line)
    && /\b(once|twice|thrice|daily|bd|tds|qid|sos|night|morning|after food|before food)\b/i.test(line);
}

function extractKeyFindings(lines: string[]): string[] {
  const section = extractSection(lines, SECTION_LABELS.findings);
  const filtered = expandSectionValues(section).filter((value) => !isLabLikeLine(value));
  if (!filtered.length) {
    for (const line of lines) {
      if (headingOf(line)) continue;
      if (!isMeaningfulLine(line) || isLabLikeLine(line) || isMedicationLikeLine(line)) continue;
      if (/\b(hospital|clinic|diagnostics|laboratory)\b/i.test(line) && line.length < 80) continue;
      filtered.push(cleanBullet(line));
      if (filtered.length >= 4) break;
    }
  }
  return unique(filtered).slice(0, 6);
}

function extractPatientName(text: string): string {
  const patterns = [
    /patient\s*name\s*[:\-]\s*([^\n]{2,80})/i,
    /patient\s*[:\-]\s*([^\n]{2,80})/i,
    /name\s*[:\-]\s*([^\n]{2,80})/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const prefix = match[0].split(/[:\-]/)[0].toLowerCase();
    if (/(hospital|clinic|laboratory|\blab\b)/.test(prefix)) continue;
    const value = match[1]
      .split(/\s{2,}|\s*\|\s*/)[0]
      .replace(/\b(?:age|sex|gender|dob|date|mrn|uhid)\b.*$/i, '')
      .trim();
    if (value && !/^(?:dr|doctor|hospital|clinic|lab|laboratory)\b/i.test(value)) {
      return value.slice(0, 80);
    }
  }
  return '';
}

function extractHospital(lines: string[]): string {
  for (const line of lines.slice(0, 18)) {
    if (line.length > 100) continue;
    if (!/\b(hospital|clinic|medical center|medical centre|diagnostics|laboratory|lab)\b/i.test(line)) continue;
    if (/\breport\b|\bpatient\b|\bdate\b/i.test(line)) continue;
    return cleanBullet(line);
  }
  return '';
}

function makeIsoDate(year: number, month: number, day: number): string {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return '';
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  const fullYear = year < 100 ? (year < 50 ? 2000 + year : 1900 + year) : year;
  const date = new Date(Date.UTC(fullYear, month - 1, day));
  if (date.getUTCFullYear() !== fullYear || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return '';
  }
  return `${fullYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function findDateIn(value: string): string {
  const iso = value.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return makeIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = value.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  if (numeric) {
    let day = Number(numeric[1]);
    let month = Number(numeric[2]);
    const year = Number(numeric[3]);
    if (day <= 12 && month > 12) {
      [day, month] = [month, day];
    }
    return makeIsoDate(year, month, day);
  }

  const dayMonth = value.match(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{2,4})\b/i);
  if (dayMonth) {
    return makeIsoDate(Number(dayMonth[3]), MONTH_INDEX[dayMonth[2].slice(0, 3).toLowerCase()], Number(dayMonth[1]));
  }

  const monthDay = value.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{2,4})\b/i);
  if (monthDay) {
    return makeIsoDate(Number(monthDay[3]), MONTH_INDEX[monthDay[1].slice(0, 3).toLowerCase()], Number(monthDay[2]));
  }

  return '';
}

function extractReportDate(lines: string[]): string {
  const preferred = lines.filter((line) => /\b(report date|date of report|collected|sample date|test date|reported on)\b/i.test(line));
  for (const line of preferred) {
    const date = findDateIn(line);
    if (date) return date;
  }
  for (const line of lines) {
    const date = findDateIn(line);
    if (date) return date;
  }
  return '';
}

function extractVitals(text: string): { lines: string[]; redFlags: string[] } {
  const lines: string[] = [];
  const redFlags: string[] = [];

  const bp = text.match(/\b(?:bp|blood pressure)\s*[:\-]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i);
  if (bp) {
    const systolic = Number(bp[1]);
    const diastolic = Number(bp[2]);
    if (systolic >= 60 && systolic <= 260 && diastolic >= 30 && diastolic <= 160) {
      const critical = systolic >= 180 || diastolic >= 120;
      const high = systolic >= 140 || diastolic >= 90;
      const low = systolic < 90 || diastolic < 60;
      const status = critical ? 'critically high' : high ? 'high' : low ? 'low' : '';
      lines.push(`BP ${systolic}/${diastolic} mmHg${status ? ` — ${status}` : ''}`);
      if (critical) redFlags.push(`Blood pressure ${systolic}/${diastolic} mmHg is critically high`);
    }
  }

  const pulse = text.match(/\b(?:pulse|heart rate|hr)\s*[:\-]?\s*(\d{2,3})\b/i);
  if (pulse) {
    const value = Number(pulse[1]);
    if (value >= 30 && value <= 250) {
      const critical = value > 130 || value < 40;
      const status = critical ? 'critically abnormal' : value > 100 ? 'high' : value < 60 ? 'low' : '';
      lines.push(`Pulse ${value} bpm${status ? ` — ${status}` : ''}`);
      if (critical) redFlags.push(`Pulse ${value} bpm is critically abnormal`);
    }
  }

  const temperature = text.match(/\b(?:temp|temperature)\s*[:\-]?\s*(\d{2,3}(?:\.\d+)?)\s*°?\s*([cf])?/i);
  if (temperature) {
    const value = Number(temperature[1]);
    const unit = (temperature[2] ?? '').toLowerCase();
    if (value > 0) {
      const fahrenheit = unit === 'c' || value < 50 ? (value * 9) / 5 + 32 : value;
      const critical = fahrenheit >= 104;
      const high = fahrenheit >= 100.4;
      const low = fahrenheit < 96;
      const status = critical ? 'critically high' : high ? 'high' : low ? 'low' : '';
      lines.push(`Temperature ${temperature[1]}${unit ? `°${unit.toUpperCase()}` : ''}${status ? ` — ${status}` : ''}`);
      if (critical) redFlags.push(`Temperature ${temperature[1]}${unit ? `°${unit.toUpperCase()}` : ''} is critically high`);
    }
  }

  const oxygen = text.match(/\b(?:spo2|o2 sat|oxygen saturation|saturation)\s*[:\-]?\s*(\d{2,3})\s*%?/i);
  if (oxygen) {
    const value = Number(oxygen[1]);
    if (value >= 50 && value <= 100) {
      const critical = value < 90;
      const status = critical ? 'critically low' : value < 94 ? 'low' : '';
      lines.push(`SpO2 ${value}%${status ? ` — ${status}` : ''}`);
      if (critical) redFlags.push(`Oxygen saturation ${value}% is critically low`);
    }
  }

  return { lines, redFlags };
}

function criticalLabFlags(values: LabValue[]): string[] {
  const flags: string[] = [];
  for (const value of values) {
    const ref = LAB_REFERENCES[value.canonical];
    if (!ref) continue;
    const normalized = normalizeLabValue(value.canonical, value.value, value.unit);
    if (ref.criticalLow !== undefined && normalized <= ref.criticalLow) {
      flags.push(`${value.name} ${value.display} is critically low`);
    } else if (ref.criticalHigh !== undefined && normalized >= ref.criticalHigh) {
      flags.push(`${value.name} ${value.display} is critically high`);
    }
  }
  return flags;
}

const WARNING_PATTERN = /\b(critical|panic value|urgent|immediately|malignan|metasta|sepsis|respiratory failure|acute kidney injury|hemorrhage|haemorrhage|infarction|embolism|pneumonia|fracture|nodule)\b/i;

function warningFlags(lines: string[]): string[] {
  const flags: string[] = [];
  for (const line of lines) {
    if (line.length < 8 || line.length > 220) continue;
    if (!WARNING_PATTERN.test(line)) continue;
    if (/\b(no|without|negative for|not urgent|non-urgent|ruled out)\b/i.test(line)) continue;
    const value = cleanBullet(stripHeadingPrefix(line));
    if (value) flags.push(value);
  }
  return flags;
}

function countMatches(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

function detectReportType(text: string, labCount: number): ReportType {
  const lower = text.toLowerCase();
  if (/\bdischarge summary\b/.test(lower)) return 'discharge';
  const imaging = countMatches(lower, /\b(x[- ]?ray|ct scan|mri|ultrasound|sonography|mammograph|echocardiograph|doppler|pet scan|imaging)\b/g);
  const labWords = countMatches(lower, /\b(cbc|complete blood count|hemoglobin|haemoglobin|wbc|platelet|creatinine|glucose|hba1c|cholesterol|lipid profile|thyroid|tsh|bilirubin|urine routine|blood test|laboratory|pathology)\b/g);
  const prescription = countMatches(lower, /\b(prescription|rx|tablet|capsule|syrup|injection|dosage|take .* daily)\b/g);
  if (imaging >= 2 && imaging >= labWords) return 'imaging';
  if (imaging >= 1 && labCount < 2 && /\b(findings|impression|report|scan)\b/.test(lower)) return 'imaging';
  if (labCount >= 2 || labWords >= 3) return 'lab';
  if (prescription >= 2) return 'prescription';
  if (/\b(diagnosis|impression|assessment|advice|follow up)\b/.test(lower)) return 'consultation';
  return 'other';
}

function formatDate(value: string): string {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getUTCDate()} ${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function trimSentence(value: string): string {
  return value.trim().replace(/[.;,]+$/, '');
}

function buildHeadline(input: {
  redFlags: string[];
  abnormalValues: string[];
  diagnoses: string[];
  medications: string[];
  keyFindings: string[];
}): string {
  if (input.redFlags.length) {
    const more = input.redFlags.length > 1 ? ` and ${input.redFlags.length - 1} more` : '';
    return `${trimSentence(input.redFlags[0])}${more}.`;
  }
  if (input.abnormalValues.length) {
    const first = trimSentence(input.abnormalValues[0].replace(/\s+—\s+.*$/, ''));
    const more = input.abnormalValues.length > 1 ? ` and ${input.abnormalValues.length - 1} more` : '';
    return `${input.abnormalValues.length} abnormal result${input.abnormalValues.length === 1 ? '' : 's'}: ${first}${more}.`;
  }
  if (input.diagnoses.length) return `Diagnosis noted: ${trimSentence(input.diagnoses[0])}.`;
  if (input.medications.length) return `Prescription with ${input.medications.length} medicine${input.medications.length === 1 ? '' : 's'}.`;
  if (input.keyFindings.length) return `${trimSentence(input.keyFindings[0])}.`;
  return 'No clearly abnormal values detected.';
}

function buildPoints(input: {
  redFlags: string[];
  abnormalValues: string[];
  diagnoses: string[];
  medications: string[];
  followUp: string[];
  keyFindings: string[];
}): string[] {
  const points: string[] = [];
  for (const flag of input.redFlags.slice(0, 3)) points.push(`Urgent: ${flag}`);
  for (const value of input.abnormalValues.slice(0, 6)) points.push(value);
  for (const diagnosis of input.diagnoses.slice(0, 3)) points.push(`Diagnosis: ${diagnosis}`);
  for (const medicine of input.medications.slice(0, 3)) points.push(`Medicine: ${medicine}`);
  for (const followUp of input.followUp.slice(0, 3)) points.push(`Follow-up: ${followUp}`);
  if (!points.length) {
    if (input.keyFindings.length) points.push(...input.keyFindings.slice(0, 3));
    else points.push('No abnormal values or diagnoses detected in this report.');
  }
  return unique(points).slice(0, 10);
}

/**
 * Convert raw OCR text into a doctor-friendly, point-wise report insight.
 * Deterministic and offline so scans still work when the AI service is down.
 */
export function analyzeReportText(rawText: string): ScanInsight {
  const text = normalizeReportText(rawText);
  const lines = text.split('\n').map(normalizeLine).filter(Boolean);

  const labValues = extractLabValues(lines);
  const vitals = extractVitals(text);
  const diagnoses = extractDiagnoses(lines);
  const medications = extractMedications(lines);
  const followUp = extractFollowUp(lines);
  const allergies = extractAllergies(lines);
  const keyFindings = extractKeyFindings(lines);

  const abnormalLabValues = labValues.filter(
    (value) => value.status === 'high' || value.status === 'low' || value.status === 'abnormal',
  );
  const abnormalValues = abnormalLabValues.map(formatLabBullet);
  const redFlags = unique([
    ...vitals.redFlags,
    ...criticalLabFlags(labValues),
    ...warningFlags(lines),
  ]).slice(0, 6);

  const reportType = detectReportType(text, labValues.length);
  const reportDate = extractReportDate(lines);
  const patientName = extractPatientName(text);
  const hospital = extractHospital(lines);

  const headline = buildHeadline({
    redFlags,
    abnormalValues,
    diagnoses,
    medications,
    keyFindings,
  });

  const points = buildPoints({
    redFlags,
    abnormalValues,
    diagnoses,
    medications,
    followUp,
    keyFindings,
  });

  const nonEmptyLines = lines.length;
  const confidence: ScanInsight['quality']['confidence'] =
    text.length > 400 && labValues.length >= 2 ? 'high' : text.length > 120 ? 'medium' : 'low';

  return {
    title: `${TYPE_LABELS[reportType]} · ${formatDate(reportDate) || 'Date not detected'}`,
    report_type: reportType,
    report_type_label: TYPE_LABELS[reportType],
    report_date: reportDate,
    patient_name: patientName,
    hospital,
    headline,
    points,
    key_findings: keyFindings,
    abnormal_values: abnormalValues,
    lab_values: labValues,
    diagnoses,
    medications,
    follow_up: followUp,
    allergies,
    vitals: vitals.lines,
    red_flags: redFlags,
    quality: {
      characters: text.length,
      lines: nonEmptyLines,
      confidence,
    },
  };
}

export function buildScanSummaryText(insight: ScanInsight): string {
  const lines = [insight.headline];
  for (const point of insight.points.slice(0, 8)) lines.push(`• ${point}`);
  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Multi-report consolidation                                                 */
/* -------------------------------------------------------------------------- */

interface AbnormalEntry {
  canonical: string;
  name: string;
  value: number;
  display: string;
  status: LabStatus;
  reference: string;
  date: string;
  source: string;
}

interface TextEntry {
  text: string;
  date: string;
  source: string;
}

function isoFromDate(value: Date | string | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const normalized = key(item).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(item);
  }
  return out;
}

function dedupeEntries(entries: TextEntry[]): TextEntry[] {
  return uniqueBy(entries, (entry) => entry.text).sort((a, b) => b.date.localeCompare(a.date));
}

function formatAbnormalEntry(entry: AbnormalEntry): string {
  const status = entry.status === 'abnormal' ? 'ABNORMAL' : entry.status.toUpperCase();
  const reference = entry.reference ? ` (reference ${entry.reference})` : '';
  return `${entry.name} ${entry.display} — ${status}${reference} · ${entry.source}`;
}

function buildDigestHeadline(input: {
  total: number;
  redFlags: string[];
  abnormalCount: number;
  diagnosisCount: number;
  latestDate: string;
}): string {
  const reports = `report${input.total === 1 ? '' : 's'}`;
  if (input.total === 0) return 'No reports available to summarize yet.';
  if (input.redFlags.length) {
    return `${input.total} ${reports} reviewed — ${input.redFlags.length} urgent finding${input.redFlags.length === 1 ? '' : 's'} need attention.`;
  }
  if (input.abnormalCount) {
    const latest = input.latestDate ? `, latest ${formatDate(input.latestDate)}` : '';
    return `${input.total} ${reports} reviewed — ${input.abnormalCount} abnormal result${input.abnormalCount === 1 ? '' : 's'}${latest}.`;
  }
  if (input.diagnosisCount) {
    return `${input.total} ${reports} reviewed — ${input.diagnosisCount} diagnosis or impression${input.diagnosisCount === 1 ? '' : 's'} on file.`;
  }
  return `${input.total} ${reports} reviewed — no clearly abnormal results detected.`;
}

/**
 * Merge every scanned paper report and every doctor-created report for one
 * patient into a single point-wise digest. This is the view a doctor reads
 * before opening any individual report.
 */
export function consolidateReports(input: {
  patient: DigestPatient;
  scans?: DigestSourceScan[];
  reports?: DigestSourceReport[];
}): PatientReportDigest {
  const scans = input.scans ?? [];
  const reports = input.reports ?? [];

  const abnormal: AbnormalEntry[] = [];
  const diagnoses: TextEntry[] = [];
  const medications: TextEntry[] = [];
  const followUp: TextEntry[] = [];
  const findings: TextEntry[] = [];
  const redFlags: TextEntry[] = [];
  const sources: TextEntry[] = [];
  const reportTypes = new Set<string>();
  const dates: string[] = [];

  for (const scan of scans) {
    const insight = scan.summary_json ?? analyzeReportText(scan.raw_text ?? '');
    const date = scan.report_date || isoFromDate(scan.created_at);
    const source = scan.title || `${TYPE_LABELS[insight.report_type]}${date ? ` · ${formatDate(date)}` : ''}`;
    reportTypes.add(insight.report_type_label);
    if (date) dates.push(date);
    sources.push({ text: source, date, source });

    for (const value of insight.lab_values) {
      if (value.status !== 'high' && value.status !== 'low' && value.status !== 'abnormal') continue;
      abnormal.push({
        canonical: value.canonical,
        name: value.name,
        value: value.value,
        display: value.display,
        status: value.status,
        reference: value.reference,
        date,
        source,
      });
    }
    for (const text of insight.diagnoses) diagnoses.push({ text, date, source });
    for (const text of insight.medications) medications.push({ text, date, source });
    for (const text of insight.follow_up) followUp.push({ text, date, source });
    for (const text of insight.key_findings) findings.push({ text, date, source });
    for (const text of insight.red_flags) redFlags.push({ text, date, source });
  }

  for (const report of reports) {
    const date = isoFromDate(report.created_at);
    const source = `Clinical note${report.doctor_name ? ` · ${report.doctor_name}` : ''}${date ? ` · ${formatDate(date)}` : ''}`;
    reportTypes.add('Clinical note');
    if (date) dates.push(date);
    sources.push({ text: source, date, source });

    if (report.doctor_diagnosis) diagnoses.push({ text: report.doctor_diagnosis, date, source });
    if (report.clinical_observations) findings.push({ text: report.clinical_observations, date, source });
    if (report.treatment) findings.push({ text: `Treatment: ${report.treatment}`, date, source });
    if (report.symptoms?.length) findings.push({ text: `Symptoms: ${report.symptoms.join(', ')}`, date, source });
    if (report.prescription) {
      for (const medicine of report.prescription.split(/[\n;]+/).map((item) => item.trim()).filter(Boolean)) {
        medications.push({ text: medicine, date, source });
      }
    }
    if (report.follow_up) followUp.push({ text: report.follow_up, date, source });
  }

  const diagnosisEntries = dedupeEntries(diagnoses);
  const medicationEntries = dedupeEntries(medications);
  const followUpEntries = dedupeEntries(followUp);
  const findingEntries = dedupeEntries(findings);
  const redFlagEntries = dedupeEntries(redFlags);
  const sourceEntries = uniqueBy(sources, (entry) => entry.text).sort((a, b) => b.date.localeCompare(a.date));

  const latestByTest = new Map<string, AbnormalEntry>();
  for (const entry of abnormal) {
    const existing = latestByTest.get(entry.canonical);
    if (!existing || entry.date >= existing.date) latestByTest.set(entry.canonical, entry);
  }

  const abnormalBullets = [...latestByTest.values()]
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name))
    .map(formatAbnormalEntry)
    .slice(0, 12);

  const byTest = new Map<string, AbnormalEntry[]>();
  for (const entry of abnormal) {
    const list = byTest.get(entry.canonical) ?? [];
    list.push(entry);
    byTest.set(entry.canonical, list);
  }
  const trends: string[] = [];
  for (const values of byTest.values()) {
    if (values.length < 2) continue;
    const sorted = [...values].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    if (first.display === last.display && first.date === last.date) continue;
    const direction = last.value > first.value ? 'rising' : last.value < first.value ? 'falling' : 'stable';
    trends.push(`${last.name}: ${first.display} → ${last.display} across ${values.length} reports (${direction}; latest ${last.status})`);
  }

  const diagnosisBullets = diagnosisEntries.map((entry) => `${entry.text} · ${entry.source}`).slice(0, 8);
  const medicationBullets = medicationEntries.map((entry) => `${entry.text} · ${entry.source}`).slice(0, 10);
  const followUpBullets = followUpEntries.map((entry) => `${entry.text} · ${entry.source}`).slice(0, 8);
  const findingBullets = findingEntries.map((entry) => `${entry.text} · ${entry.source}`).slice(0, 6);
  const sourceBullets = sourceEntries.map((entry) => entry.text).slice(0, 20);
  const redFlagBullets = redFlagEntries.map((entry) => entry.text).slice(0, 6);

  const total = scans.length + reports.length;
  const sortedDates = dates.filter(Boolean).sort();
  const latestDate = sortedDates.length ? sortedDates[sortedDates.length - 1] : '';

  const headline = buildDigestHeadline({
    total,
    redFlags: redFlagBullets,
    abnormalCount: latestByTest.size,
    diagnosisCount: diagnosisEntries.length,
    latestDate,
  });

  const keyPoints: string[] = [];
  for (const flag of redFlagBullets.slice(0, 3)) keyPoints.push(`Urgent: ${flag}`);
  for (const bullet of abnormalBullets.slice(0, 4)) keyPoints.push(bullet);
  for (const bullet of diagnosisBullets.slice(0, 2)) keyPoints.push(bullet);
  for (const bullet of followUpBullets.slice(0, 2)) keyPoints.push(bullet);
  if (!keyPoints.length) {
    if (findingBullets.length) keyPoints.push(...findingBullets.slice(0, 4));
    else keyPoints.push(`No abnormal values or diagnoses detected in ${total} report${total === 1 ? '' : 's'}.`);
  }

  const sections: ReportDigestSection[] = [
    { key: 'abnormal', title: 'Abnormal results', points: abnormalBullets },
    { key: 'trends', title: 'Trends across reports', points: trends.slice(0, 6) },
    { key: 'diagnoses', title: 'Diagnoses & impressions', points: diagnosisBullets },
    { key: 'medications', title: 'Medications', points: medicationBullets },
    { key: 'follow_up', title: 'Follow-up & actions', points: followUpBullets },
    { key: 'findings', title: 'Other findings', points: findingBullets },
    { key: 'reports', title: 'Reports reviewed', points: sourceBullets },
  ].filter((section) => section.points.length > 0);

  return {
    patient: {
      patient_id: input.patient.patient_id,
      name: input.patient.name,
      age: input.patient.age,
      gender: input.patient.gender,
      blood_group: input.patient.blood_group,
      allergies: input.patient.allergies ?? [],
      existing_conditions: input.patient.existing_conditions ?? [],
    },
    overview: {
      total_reports: total,
      scanned_reports: scans.length,
      clinical_reports: reports.length,
      report_types: [...reportTypes],
      date_range: sortedDates.length ? { from: sortedDates[0], to: sortedDates[sortedDates.length - 1] } : null,
      generated_at: new Date().toISOString(),
    },
    headline,
    key_points: unique(keyPoints).slice(0, 8),
    sections,
    red_flags: redFlagBullets,
    disclaimer:
      'AI-generated summary from scanned reports and clinical notes. Verify important values against the original reports before making a clinical decision.',
  };
}

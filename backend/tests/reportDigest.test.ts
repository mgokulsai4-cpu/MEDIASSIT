import { test } from 'node:test';
import assert from 'node:assert';
import {
  analyzeReportText,
  consolidateReports,
  extractiveSummary,
} from '../src/services/reportSummarizer.js';

const LAB_TEXT = `City Diagnostics
Patient Name: Gokul R
Age: 45 / Male
Report Date: 12 Nov 2025
CBC
Hemoglobin 9.8 g/dL 13.0 - 17.0 L
WBC 12,500 /uL 4,000 - 11,000 H
Platelet Count 180 x10^3/uL 150 - 450
Fasting Glucose 168 mg/dL 70 - 100 H
Diagnosis: Iron deficiency anemia
Prescription: Tab. Ferrous sulphate 200 mg once daily
Follow-up: Review in 2 weeks`;

const CRITICAL_TEXT = `Metro Lab
Patient Name: Gokul R
Report Date: 20 Nov 2025
Fasting Glucose 320 mg/dL 70 - 100 H
Potassium 6.4 mEq/L 3.5 - 5.1 H
Creatinine 3.4 mg/dL 0.6 - 1.3 H
Diagnosis: Acute kidney injury
Advice: Go to emergency immediately.`;

test('report analysis extracts labs, abnormal values, diagnosis, medicines and follow-up', () => {
  const insight = analyzeReportText(LAB_TEXT);

  assert.strictEqual(insight.report_type, 'lab');
  assert.strictEqual(insight.report_date, '2025-11-12');
  assert.strictEqual(insight.patient_name, 'Gokul R');
  assert.match(insight.title, /Lab report/);
  assert.ok(insight.abnormal_values.some((value) => value.includes('Hemoglobin') && value.includes('LOW')));
  assert.ok(insight.abnormal_values.some((value) => value.includes('Fasting glucose') && value.includes('HIGH')));
  assert.ok(insight.diagnoses.join(' ').toLowerCase().includes('anemia'));
  assert.ok(insight.medications.join(' ').toLowerCase().includes('ferrous'));
  assert.ok(insight.follow_up.join(' ').toLowerCase().includes('2 weeks'));
  assert.ok(insight.points.length >= 4);
});

test('critical lab values become red flags and urgent headline', () => {
  const insight = analyzeReportText(CRITICAL_TEXT);

  assert.strictEqual(insight.report_type, 'lab');
  assert.ok(insight.red_flags.some((flag) => flag.includes('Fasting glucose') && flag.includes('critically high')));
  assert.ok(insight.red_flags.some((flag) => flag.includes('Potassium') && flag.includes('critically high')));
  assert.ok(insight.red_flags.some((flag) => flag.toLowerCase().includes('acute kidney injury')));
  assert.match(insight.headline.toLowerCase(), /critically high/);
});

test('multi-report digest merges scanned reports and clinical notes into point sections', () => {
  const digest = consolidateReports({
    patient: {
      patient_id: 'P001',
      name: 'Gokul R',
      age: 45,
      gender: 'male',
      allergies: ['Penicillin'],
      existing_conditions: ['Diabetes'],
    },
    scans: [
      { scan_id: 'SC001', raw_text: LAB_TEXT, created_at: '2025-11-12' },
      { scan_id: 'SC002', raw_text: CRITICAL_TEXT, created_at: '2025-11-20' },
    ],
    reports: [
      {
        report_id: 'R001',
        doctor_diagnosis: 'Type 2 diabetes mellitus',
        prescription: 'Metformin 500 mg twice daily',
        follow_up: 'Review in 1 month',
        created_at: '2025-11-25',
        doctor_name: 'Dr. Meera Nair',
      },
    ],
  });

  assert.strictEqual(digest.overview.total_reports, 3);
  assert.strictEqual(digest.overview.scanned_reports, 2);
  assert.strictEqual(digest.overview.clinical_reports, 1);
  assert.deepStrictEqual(digest.overview.date_range, { from: '2025-11-12', to: '2025-11-25' });
  assert.ok(digest.red_flags.length > 0);
  assert.ok(digest.key_points.length > 0);
  assert.ok(digest.key_points.some((point) => point.toLowerCase().includes('glucose')));

  const keys = digest.sections.map((section) => section.key);
  assert.ok(keys.includes('abnormal'));
  assert.ok(keys.includes('diagnoses'));
  assert.ok(keys.includes('medications'));
  assert.ok(keys.includes('reports'));

  const trends = digest.sections.find((section) => section.key === 'trends');
  assert.ok(trends?.points.some((point) => point.toLowerCase().includes('glucose')));

  const medicationPoints = digest.sections.find((section) => section.key === 'medications')?.points ?? [];
  assert.ok(medicationPoints.some((point) => point.toLowerCase().includes('metformin')));
  assert.ok(medicationPoints.some((point) => point.toLowerCase().includes('ferrous')));
});

test('extractive clinical-report summary keeps working', () => {
  const summary = extractiveSummary(
    'Symptoms: Knee pain. Observations: Swelling. Diagnosis: Right knee sprain. Treatment: Rest. Follow-up: Review in 1 week.',
  );
  assert.match(String(summary.ai_summary.diagnosis), /sprain/i);
});

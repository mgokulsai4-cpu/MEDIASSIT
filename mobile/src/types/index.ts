export interface User {
  user_id: string;
  role: 'patient' | 'doctor';
  name: string;
  email: string;
  phone?: string;
}

export interface Patient extends User {
  age?: number;
  gender?: string;
  existing_conditions?: string[];
}

export interface Doctor {
  user: User;
  doctor_id: string;
  specialty: string;
  department: string;
  hospital?: string;
  experience_years: number;
  is_available: boolean;
  avg_rating?: number;
}

export interface Appointment {
  appointment_id: string;
  patient_id: string;
  doctor_id: string;
  doctor_name?: string;
  date: string;
  time: string;
  hospital?: string;
  status: 'pending' | 'scheduled' | 'confirmed' | 'in_queue' | 'in_consultation' | 'cancelled' | 'completed' | 'no_show';
  reason?: string;
  ai_summary?: string;
  urgency?: 'green' | 'yellow' | 'orange' | 'red';
  is_fake?: boolean;
}

export interface UrgencyGuidance {
  level: string;
  label: string;
  action: string;
}

export interface QueueEntry {
  queue_id: string;
  queue_token?: string;
  patient_id: string;
  doctor_id: string;
  appointment_id?: string;
  position?: number;
  status: 'waiting' | 'called' | 'in_consultation' | 'completed' | 'cancelled';
  estimated_wait_minutes?: number;
  waiting_time?: number;
  urgency?: string;
  priority_guidance?: UrgencyGuidance;
  appointment_time?: string;
  appointment_date?: string;
  appointment?: { time?: string; date?: string } | null;
}

export interface MedicalReport {
  report_id: string;
  patient_id: string;
  doctor_id: string;
  date?: string;
  created_at?: string;
  symptoms?: string | string[];
  clinical_observations?: string;
  doctor_diagnosis?: string;
  treatment?: string;
  prescription?: string;
  follow_up?: string;
  summary?: { ai_summary?: unknown; model_used?: string } | null;
}

export interface TriageQuestion {
  type: 'question';
  question: {
    id: string;
    key: string;
    text: string;
    rephrased: boolean;
    lead?: string;
    options: { id: string; key: string; text: string; emoji: string }[];
  };
  done: boolean;
}

export interface RecommendedDoctor {
  doctor_id: string;
  name: string;
  specialization: string;
  department: string;
  hospital: string;
  experience_years: number;
  consultation_fee: number;
  rating: number;
  status: string;
  is_available: boolean;
  match_score: number;
  match_reason: string;
}

export interface TriageResult {
  type: 'result';
  triage: {
    symptoms: { name: string; category: string }[];
    duration: { label: string; days?: number };
    severity: { level: string; label: string };
    urgency: { level: string; label: string };
    recommended_specialties: { code: string; specialty: string; department: string; relevance: number; reason?: string }[];
    recommended_doctors?: RecommendedDoctor[];
    emergency_flag: boolean;
    warning_signs: string[];
    possible_causes?: { name: string; note: string }[];
    next_steps?: string[];
    reason: string;
    disclaimer: string;
    care?: { setting: 'home' | 'doctor' | 'emergency'; steps: string[] };
    ai_summary?: string;
  };
}

export type ChatTurn = TriageQuestion | TriageResult;

export interface PreConsultSummary {
  pc_id?: string;
  appointment_id?: string;
  chief_complaint: string;
  symptoms: { duration: string; severity: string; associated?: string }[];
  medications: string[];
  allergies: string[];
  medical_history: string;
  lifestyle_notes: string;
  vital_signs: Record<string, string>;
  triage_context: Record<string, unknown>;
  clinical_summary?: string;
  urgency?: string;
  status?: 'in_progress' | 'completed';
}

export interface AppNotification {
  notification_id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  read: boolean;
  created_at: string;
}

export interface SlotRecommendation {
  doctor_id: string;
  doctor_name: string;
  specialization: string;
  date: string;
  time: string;
  estimated_wait_minutes: number;
  score?: number;
  reason?: string;
  rating?: number;
  experience_years?: number;
}

export interface DoctorDashboardData {
  doctor_id: string;
  doctor_name: string;
  specialization: string;
  today_appointments: {
    appointment_id: string;
    patient_id: string;
    patient_name: string;
    time: string;
    urgency: string;
    status: string;
    queue_position: string | null;
    queue_status: string | null;
    preconsult_status?: string | null;
    chief_complaint?: string;
    ai_summary?: string;
    urgency_guidance?: UrgencyGuidance;
  }[];
  total_today: number;
  queue_length: number;
  urgency_breakdown: { red: number; orange: number; yellow: number; green: number };
  urgency_guidance?: UrgencyGuidance[];
}

export interface DiagnosisAssist {
  difficulty: 'routine' | 'complex' | string;
  diagnoses: { name: string; confidence?: number; rationale?: string }[];
  prescription?: { drug: string; dose?: string; notes?: string }[];
  assist_points?: string[];
  red_flags?: string[];
  reasoning?: string;
  disclaimer?: string;
  generated_at?: string;
  model_used?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
}

export interface Medication {
  name: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
}

export interface Prescription {
  prescription_id: string;
  patient_id: string;
  doctor_id: string;
  appointment_id: string;
  medications: Medication[];
  instructions?: string;
  follow_up_date?: string;
  follow_up_notes?: string;
  created_at?: string;
  doctor?: { doctor_id: string; name: string; specialization: string } | null;
}

export interface TimelineEntry {
  type: 'appointment' | 'report' | 'prescription' | 'preconsult' | 'triage';
  id: string;
  date: string;
  title: string;
  subtitle: string;
  doctor_name?: string;
  status?: string;
  link: string;
}

export interface FamilyMember {
  link_id: string;
  relation: string;
  status: 'pending' | 'active' | 'declined';
  user: { user_id: string; name: string; email: string; phone?: string };
  patient: { patient_id: string; name: string; age?: number | null; gender?: string } | null;
  created_at: string;
  responded_at?: string | null;
}

export interface FamilyInvitation extends FamilyMember {
  guardian: { user_id: string; name: string; email: string };
}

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

export interface ScannedReport {
  scan_id: string;
  patient_id: string;
  title?: string;
  report_type?: ReportType;
  report_date?: string;
  raw_text: string;
  ai_summary: string;
  summary_json?: ScanInsight | null;
  summary_points?: string[];
  source: string;
  created_at: string;
}

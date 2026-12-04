import type { RecommendedDoctor } from '../types';

export interface PendingVisit {
  conversationId?: string;
  aiSummary: string;
  reason: string;
  urgency?: 'green' | 'yellow' | 'orange' | 'red';
  /** Top suggested specialty from the symptom check. */
  specialty?: string;
  specialtyReason?: string;
  warningSigns?: string[];
  /** Doctor the patient tapped, or the top-ranked doctor. */
  preferredDoctorId?: string;
  recommendedDoctors?: Pick<RecommendedDoctor, 'doctor_id' | 'match_score' | 'match_reason'>[];
}

let pending: PendingVisit | null = null;

export function setPendingVisit(visit: PendingVisit): void {
  pending = visit;
}

export function takePendingVisit(): PendingVisit | null {
  const visit = pending;
  pending = null;
  return visit;
}

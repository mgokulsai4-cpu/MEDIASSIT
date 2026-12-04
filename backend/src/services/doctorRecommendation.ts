import { Doctor } from '../models/Doctor.js';
import { SPECIALTY_BY_CODE } from '../constants/specialties.js';
import { cleanText, isPlaceholderDoctor } from '../utils/doctorProfile.js';
import type { RecommendedDoctor, TriageResult } from './triage/engineTypes.js';

function sameText(a: string | undefined, b: string | undefined): boolean {
  return Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
}

function rankDoctor(a: Record<string, unknown>, b: Record<string, unknown>): number {
  const aAvailable = cleanText(a.status ?? 'available') === 'available';
  const bAvailable = cleanText(b.status ?? 'available') === 'available';
  if (aAvailable !== bAvailable) return aAvailable ? -1 : 1;
  const ratingDiff = Number(b.rating ?? 0) - Number(a.rating ?? 0);
  if (ratingDiff !== 0) return ratingDiff;
  return Number(b.experience ?? 0) - Number(a.experience ?? 0);
}

interface RecommendationPatient {
  age?: number | null;
  gender?: string | null;
}

function reasonLine(reason: string | undefined, specialty: string): string {
  const text = (reason ?? `${specialty} care`).trim();
  return `Matched for ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

/**
 * Rank real doctors against the triage result.
 *
 * Rules:
 * - only doctors whose specialty/department matches a recommended specialty
 *   are shown; unrelated doctors are never used as filler,
 * - one doctor per specialty (the roster has one specialist per specialty),
 * - General Physician is only shown when no specialist is available or when
 *   the triage itself recommends a general assessment.
 */
export async function recommendDoctorsForTriage(
  triage: TriageResult,
  patient?: RecommendationPatient | null,
  limit = 3,
): Promise<RecommendedDoctor[]> {
  const age = patient?.age ?? null;
  const gender = (patient?.gender ?? '').trim().toLowerCase();

  // The triage engine already removes a pediatrician for an adult's own
  // symptoms and a gynecologist for a male patient, unless the patient is
  // asking about a child or women's health. Trust those recommendations here.
  const rankedSpecialties = (triage.recommended_specialties ?? []).filter(
    (item) => item.relevance >= 0.25,
  );

  if (rankedSpecialties.length === 0) {
    rankedSpecialties.push({
      code: 'D001',
      specialty: 'General Physician',
      department: 'General Medicine',
      relevance: 0.3,
      reason: 'General assessment',
    });
  }

  const allDoctors = (await Doctor.find({}).select('-__v -availability').lean()) as Record<string, unknown>[];
  const doctors = allDoctors.filter((doctor) => !isPlaceholderDoctor(doctor));
  if (doctors.length === 0) return [];

  const used = new Set<string>();
  const rows: { doctor: Record<string, unknown>; specialty: (typeof rankedSpecialties)[number]; index: number }[] = [];

  for (const specialty of rankedSpecialties) {
    // Do not use a general physician as filler when a specialist matched.
    if (specialty.code === 'D001' && rows.length > 0) continue;

    const matching = doctors
      .filter(
        (doctor) =>
          sameText(cleanText(doctor.specialization), specialty.specialty) ||
          sameText(cleanText(doctor.department), specialty.department),
      )
      .sort(rankDoctor);

    if (matching.length === 0) continue;
    const doctor = matching[0];
    const doctorId = cleanText(doctor.doctor_id);
    if (!doctorId || used.has(doctorId)) continue;

    used.add(doctorId);
    rows.push({ doctor, specialty, index: rows.length });
    if (rows.length >= limit) break;
  }

  // Last resort: a general physician if no specialist profile exists yet.
  if (rows.length === 0) {
    const general = doctors
      .filter(
        (doctor) =>
          sameText(cleanText(doctor.specialization), 'General Physician') ||
          sameText(cleanText(doctor.department), 'General Medicine'),
      )
      .sort(rankDoctor)[0];
    if (!general) return [];
    rows.push({
      doctor: general,
      specialty: {
        code: 'D001',
        specialty: 'General Physician',
        department: 'General Medicine',
        relevance: 0.3,
        reason: 'General assessment',
      },
      index: 0,
    });
  }

  return rows.map(({ doctor, specialty, index }) => {
    const available = cleanText(doctor.status ?? 'available') === 'available';
    const base = 78 + specialty.relevance * 20;
    const matchScore = Math.max(0, Math.min(99, Math.round(base - index * 2 - (available ? 0 : 5))));
    const name = cleanText(doctor.name);
    const specialization = cleanText(doctor.specialization) || specialty.specialty;
    const department = cleanText(doctor.department) || SPECIALTY_BY_CODE[specialty.code]?.department || '';

    return {
      doctor_id: cleanText(doctor.doctor_id),
      name,
      specialization,
      department,
      hospital: cleanText(doctor.hospital),
      experience_years: Number(doctor.experience ?? 0),
      consultation_fee: Number(doctor.consultation_fee ?? 0),
      rating: Number(doctor.rating ?? 0),
      status: cleanText(doctor.status ?? 'available'),
      is_available: available,
      match_score: matchScore,
      match_reason: reasonLine(specialty.reason, specialty.specialty),
    };
  });
}

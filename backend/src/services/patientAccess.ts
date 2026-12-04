import { Appointment } from '../models/Appointment.js';
import { Doctor } from '../models/Doctor.js';
import { Patient } from '../models/Patient.js';
import { Errors } from '../utils/ApiError.js';
import type { AuthUser } from '../types/auth.js';
import { canAccessPatient } from './familyService.js';

/**
 * Authorize access to a patient record.
 *
 * - Patients may read their own record or a record they are an active family
 *   guardian for (the family member must have consented).
 * - Doctors may read records of patients who have an appointment with them.
 * - Admins may read any record.
 */
export async function requirePatientAccess(user: AuthUser, patientId: string): Promise<void> {
  if (!patientId) throw Errors.badRequest('patient id is required');

  if (user.role === 'admin') return;

  const patient = await Patient.findOne({ patient_id: patientId }).select('user_id').lean();
  if (!patient) throw Errors.notFound('Patient not found');

  if (user.role === 'patient') {
    if (patient.user_id === user.user_id) return;
    if (await canAccessPatient(user.user_id, patientId)) return;
    throw Errors.forbidden('You do not have access to this patient record');
  }

  if (user.role === 'doctor') {
    const doctor = await Doctor.findOne({ user_id: user.user_id }).select('doctor_id').lean();
    if (!doctor) throw Errors.forbidden('Doctor profile not found for this account');
    const hasAppointment = await Appointment.exists({
      doctor_id: doctor.doctor_id,
      patient_id: patientId,
    });
    if (!hasAppointment) {
      throw Errors.forbidden('You can only access patients with an appointment in your care');
    }
    return;
  }

  throw Errors.forbidden();
}

/** Return the authenticated user's own patient record id. */
export async function requireOwnPatientId(user: AuthUser): Promise<string> {
  if (user.role !== 'patient') throw Errors.forbidden('Only patients have a patient profile');
  const patient = await Patient.findOne({ user_id: user.user_id }).select('patient_id').lean();
  if (!patient) throw Errors.notFound('Patient profile not found');
  return patient.patient_id;
}

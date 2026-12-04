import { Request, Response } from 'express';
import { bookAppointment, getDoctorAppointments, getPatientAppointments, updateAppointmentStatus } from '../services/appointmentAgent.js';
import { getPatientForUser } from '../services/patientService.js';
import { requirePatientAccess } from '../services/patientAccess.js';
import { Errors } from '../utils/ApiError.js';
import { notify } from '../services/notificationService.js';
import { Appointment } from '../models/Appointment.js';
import { Doctor } from '../models/Doctor.js';
import { Patient } from '../models/Patient.js';
import { formatDateLong } from '../utils/time.js';

export async function handleCreateAppointment(req: Request, res: Response) {
  const isPatient = req.user!.role === 'patient';
  const requesterPatient = req.user!.role === 'patient' ? await getPatientForUser(req.user!.user_id) : null;
  const patient_id =
    req.user!.role === 'doctor' || req.user!.role === 'admin'
      ? (req.body.patient_id as string)
      : requesterPatient?.patient_id;
  if (!patient_id) throw Errors.badRequest('patient_id is required');

  const result = await bookAppointment({
    patient_id,
    doctor_id: req.body.doctor_id as string,
    date: req.body.date as string,
    time: req.body.time as string,
    hospital: req.body.hospital as string | undefined,
    reason: req.body.reason as string | undefined,
    urgency: req.body.urgency as 'green' | 'yellow' | 'orange' | 'red' | undefined,
    conversation_id: req.body.conversation_id as string | undefined,
    ai_summary: req.body.ai_summary as string | undefined,
  });

  // Booking an appointment does not put the patient in the live queue.
  // The patient explicitly joins from the visit screen when they arrive.
  if (isPatient) {
    void notify.appointmentConfirmed(
      req.user!.user_id,
      result.appointment.appointment_id,
      result.doctor.name,
      formatDateLong(result.appointment.date),
      result.appointment.time,
    );
  }
  res.status(201).json({ success: true, data: { ...result, queue: null } });
}

export async function handleListAppointments(req: Request, res: Response) {
  const patient_id = String(req.params.patientId);
  await requirePatientAccess(req.user!, patient_id);
  const appointments = await getPatientAppointments(patient_id);
  res.json({ success: true, data: appointments });
}

export async function handleListMyAppointments(req: Request, res: Response) {
  const own = await getPatientForUser(req.user!.user_id);
  if (!own) throw Errors.notFound('Patient record not found');
  const appointments = await getPatientAppointments(own.patient_id);
  res.json({ success: true, data: appointments });
}

async function notifyCancellation(recipientUserId: string | null | undefined, appointmentId: string) {
  if (recipientUserId) void notify.appointmentCancelled(recipientUserId, appointmentId);
}

export async function handleListDoctorAppointments(req: Request, res: Response) {
  const doctorId = String(req.params.doctorId);
  if (req.user!.role === 'doctor') {
    const doctor = await Doctor.findOne({ user_id: req.user!.user_id }).select('doctor_id').lean();
    if (!doctor || doctor.doctor_id !== doctorId) {
      throw Errors.forbidden('This schedule belongs to another doctor');
    }
  }
  res.json({ success: true, data: await getDoctorAppointments(doctorId) });
}

export async function handleUpdateAppointment(req: Request, res: Response) {
  const id = String(req.params.id);
  const { status } = req.body as { status?: string };

  const appointment = await Appointment.findOne({ appointment_id: id }).lean();
  if (!appointment) throw Errors.notFound('Appointment not found');

  if (req.user!.role === 'patient') {
    if (status !== 'cancelled') throw Errors.forbidden('Patients may only cancel their own appointments');
    await requirePatientAccess(req.user!, appointment.patient_id);
  } else if (req.user!.role === 'doctor') {
    const doctor = await Doctor.findOne({ user_id: req.user!.user_id }).select('doctor_id').lean();
    if (!doctor || appointment.doctor_id !== doctor.doctor_id) {
      throw Errors.forbidden('This appointment belongs to another doctor');
    }
  } else if (req.user!.role !== 'admin') {
    throw Errors.forbidden();
  }

  const updated = await updateAppointmentStatus(id, status ?? '');

  if (status === 'cancelled') {
    if (req.user!.role === 'patient') {
      const doctor = await Doctor.findOne({ doctor_id: appointment.doctor_id }).select('user_id').lean();
      await notifyCancellation(doctor?.user_id, id);
    } else {
      const patient = await Patient.findOne({ patient_id: appointment.patient_id }).select('user_id').lean();
      await notifyCancellation(patient?.user_id, id);
    }
  }

  res.json({ success: true, data: updated });
}

/** DELETE /api/appointments/:id is a soft cancel, matching the UI copy. */
export async function handleDeleteAppointment(req: Request, res: Response) {
  req.body = { ...(req.body as Record<string, unknown> | undefined), status: 'cancelled' };
  await handleUpdateAppointment(req, res);
}

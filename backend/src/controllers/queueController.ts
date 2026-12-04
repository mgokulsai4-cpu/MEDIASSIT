import { Request, Response } from 'express';
import {
  joinQueue,
  findQueue,
  listDoctorQueue,
  listPatientQueue,
  updateQueueStatus,
  overridePriority,
} from '../services/queueAgent.js';
import { Errors } from '../utils/ApiError.js';
import { getPatientForUser } from '../services/patientService.js';
import { requirePatientAccess } from '../services/patientAccess.js';
import { Appointment } from '../models/Appointment.js';
import { Doctor } from '../models/Doctor.js';
import { Patient } from '../models/Patient.js';
import { notify } from '../services/notificationService.js';
import type { AuthUser } from '../types/auth.js';

async function getUserIdFromPatientId(patientId: string): Promise<string | undefined> {
  const patient = await Patient.findOne({ patient_id: patientId }).select('user_id').lean();
  return patient?.user_id;
}

async function doctorIdForUser(userId: string): Promise<string | null> {
  const doctor = await Doctor.findOne({ user_id: userId }).select('doctor_id').lean();
  return doctor?.doctor_id ?? null;
}

async function assertQueueAccess(user: AuthUser, queue: { patient_id: string; doctor_id: string }): Promise<void> {
  if (user.role === 'admin') return;
  if (user.role === 'patient') {
    await requirePatientAccess(user, queue.patient_id);
    return;
  }
  if (user.role === 'doctor') {
    const doctorId = await doctorIdForUser(user.user_id);
    if (!doctorId || doctorId !== queue.doctor_id) {
      throw Errors.forbidden('This queue entry belongs to another doctor');
    }
    return;
  }
  throw Errors.forbidden();
}

async function assertDoctorOwnsQueue(user: AuthUser, doctorId: string): Promise<void> {
  if (user.role === 'admin') return;
  const ownDoctorId = await doctorIdForUser(user.user_id);
  if (!ownDoctorId || ownDoctorId !== doctorId) {
    throw Errors.forbidden('This queue belongs to another doctor');
  }
}

export async function handleActiveQueue(req: Request, res: Response) {
  if (req.user!.role !== 'patient') throw Errors.badRequest('Only patients have active queue entries');
  const patient = await getPatientForUser(req.user!.user_id);
  if (!patient) throw Errors.notFound('Patient record not found');
  const entry = await listPatientQueue(patient.patient_id);
  res.json({ entries: entry ? [entry] : [] });
}

export async function handleJoinQueue(req: Request, res: Response) {
  const { appointment_id } = req.body as { appointment_id: string };
  if (!appointment_id) throw Errors.badRequest('appointment_id is required');
  if (req.user!.role !== 'patient') {
    throw Errors.forbidden('Only patients can join a queue');
  }

  const appointment = await Appointment.findOne({ appointment_id }).select('patient_id').lean();
  if (!appointment) throw Errors.notFound('Appointment not found');
  await requirePatientAccess(req.user!, appointment.patient_id);

  const queue = await joinQueue(appointment_id);
  res.status(201).json({ success: true, data: queue });
}

export async function handleGetQueue(req: Request, res: Response) {
  const queue = await findQueue(String(req.params.id));
  await assertQueueAccess(req.user!, queue);
  res.json({ success: true, data: queue });
}

export async function handlePatientCancelQueue(req: Request, res: Response) {
  if (req.user!.role !== 'patient') throw Errors.forbidden('Only patients can leave their queue');
  const queue = await findQueue(String(req.params.id));
  await requirePatientAccess(req.user!, queue.patient_id);
  const updated = await updateQueueStatus(String(req.params.id), 'cancelled');
  res.json({ success: true, data: updated });
}

export async function handleDoctorQueue(req: Request, res: Response) {
  const doctorId = String(req.params.doctorId);
  await assertDoctorOwnsQueue(req.user!, doctorId);
  const rows = await listDoctorQueue(doctorId);
  res.json({ success: true, data: rows });
}

export async function handlePatientQueue(req: Request, res: Response) {
  const patientId = String(req.params.patientId);
  await requirePatientAccess(req.user!, patientId);
  const queue = await listPatientQueue(patientId);
  res.json({ success: true, data: queue });
}

export async function handleUpdateQueue(req: Request, res: Response) {
  const queueId = String(req.params.id);
  const existing = await findQueue(queueId);
  await assertDoctorOwnsQueue(req.user!, existing.doctor_id);

  const queue = await updateQueueStatus(queueId, (req.body.status as string) ?? '');
  if (req.body.status === 'called') {
    const userId = await getUserIdFromPatientId(queue.patient_id || '');
    if (userId) void notify.doctorCalling(userId, queue.queue_id);
  }
  if (queue.position !== undefined && queue.position > 0) {
    const userId = await getUserIdFromPatientId(queue.patient_id || '');
    if (userId) {
      void notify.queueUpdate(
        userId,
        queue.queue_id || '',
        queue.position,
        queue.waiting_time || 0,
      );
    }
  }
  res.json({ success: true, data: queue });
}

export async function handleOverridePriority(req: Request, res: Response) {
  const queueId = String(req.params.id);
  const existing = await findQueue(queueId);
  await assertDoctorOwnsQueue(req.user!, existing.doctor_id);

  const queue = await overridePriority(
    queueId,
    Number(req.body.priority_score),
    req.user!.user_id,
    (req.body.reason as string) ?? 'manual override',
  );
  res.json({ success: true, data: queue });
}

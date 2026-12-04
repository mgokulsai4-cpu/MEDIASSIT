import { Request, Response } from 'express';
import {
  createReport,
  listPatientReports,
  listDoctorReports,
  getReport,
  summarizeReport,
} from '../services/reportAgent.js';
import { Doctor } from '../models/Doctor.js';
import { MedicalReport } from '../models/MedicalReport.js';
import { Errors } from '../utils/ApiError.js';
import { getPatientForUser } from '../services/patientService.js';
import { requirePatientAccess } from '../services/patientAccess.js';
import type { AuthUser } from '../types/auth.js';

async function doctorRecordForSession(userId: string) {
  const doctor = await Doctor.findOne({ user_id: userId }).select('doctor_id').lean();
  if (!doctor) throw Errors.forbidden('Doctor profile not found for this account');
  return doctor;
}

async function assertReportAccess(user: AuthUser, report: { patient_id: string; doctor_id: string }) {
  if (user.role === 'admin') return;
  if (user.role === 'patient') {
    await requirePatientAccess(user, report.patient_id);
    return;
  }
  if (user.role === 'doctor') {
    const doctor = await doctorRecordForSession(user.user_id);
    if (report.doctor_id !== doctor.doctor_id) {
      throw Errors.forbidden('This report belongs to another doctor');
    }
    return;
  }
  throw Errors.forbidden();
}

export async function handleCreateReport(req: Request, res: Response) {
  const doctor = await doctorRecordForSession(req.user!.user_id);
  const report = await createReport({ ...req.body, doctor_id: doctor.doctor_id });
  res.status(201).json({ success: true, data: report });
}

export async function handleListMyReports(req: Request, res: Response) {
  if (req.user!.role === 'patient') {
    const patient = await getPatientForUser(req.user!.user_id);
    if (!patient) throw Errors.notFound('Patient record not found');
    res.json({ success: true, data: await listPatientReports(patient.patient_id) });
    return;
  }
  if (req.user!.role === 'doctor') {
    const doctor = await doctorRecordForSession(req.user!.user_id);
    res.json({ success: true, data: await listDoctorReports(doctor.doctor_id) });
    return;
  }
  if (req.user!.role === 'admin') {
    const reports = await MedicalReport.find().sort({ created_at: -1 }).limit(200).lean();
    res.json({ success: true, data: reports });
    return;
  }
  throw Errors.forbidden();
}

export async function handleListReports(req: Request, res: Response) {
  const patientId = String(req.params.patientId);
  await requirePatientAccess(req.user!, patientId);
  res.json({ success: true, data: await listPatientReports(patientId) });
}

export async function handleListDoctorReports(req: Request, res: Response) {
  const doctor = await doctorRecordForSession(req.user!.user_id);
  res.json({ success: true, data: await listDoctorReports(doctor.doctor_id) });
}

export async function handleGetReport(req: Request, res: Response) {
  const report = await getReport(String(req.params.id));
  await assertReportAccess(req.user!, report);
  res.json({ success: true, data: report });
}

export async function handleSummarizeReport(req: Request, res: Response) {
  const report = await getReport(String(req.params.id));
  await assertReportAccess(req.user!, report);
  const summary = await summarizeReport(report.report_id);
  res.json({ success: true, data: summary });
}

/**
 * Canonical doctor roster for MedAssist+.
 *
 * One doctor per specialty so symptom-check recommendations always have a
 * real, relevant specialist to point patients to. Both the startup auto-seed
 * (in-memory MongoDB) and the standalone seed script use this module.
 */
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { Doctor } from '../models/Doctor.js';
import { User } from '../models/User.js';
import { Counter, nextId } from '../utils/idGen.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const DOCTOR_PASSWORD = 'Doctor@123';

interface SeedDoctorBase {
  code: string;
  name: string;
  specialization: string;
  department: string;
  qualification: string;
  experience: number;
  consultation_fee: number;
  room_number: string;
  rating: number;
  rating_count: number;
}

export interface SeedDoctor extends SeedDoctorBase {
  email: string;
}

const BASE_DOCTORS: SeedDoctorBase[] = [
  { code: 'D001', name: 'Dr. Rajesh Kumar', specialization: 'General Physician', department: 'General Medicine', qualification: 'MBBS, MD (General Medicine)', experience: 15, consultation_fee: 400, room_number: '101', rating: 4.6, rating_count: 320 },
  { code: 'D002', name: 'Dr. Meera Iyer', specialization: 'Cardiologist', department: 'Cardiology', qualification: 'MBBS, MD, DM (Cardiology)', experience: 18, consultation_fee: 800, room_number: '202', rating: 4.8, rating_count: 190 },
  { code: 'D003', name: 'Dr. Suresh Kumar', specialization: 'Orthopedic Specialist', department: 'Orthopedics', qualification: 'MBBS, MS (Orthopedics)', experience: 12, consultation_fee: 600, room_number: '305', rating: 4.7, rating_count: 240 },
  { code: 'D004', name: 'Dr. Lakshmi Devi', specialization: 'Gynecologist', department: 'Gynecology', qualification: 'MBBS, MD (Obstetrics & Gynecology)', experience: 20, consultation_fee: 700, room_number: '408', rating: 4.9, rating_count: 410 },
  { code: 'D005', name: 'Dr. Anand Venkatesh', specialization: 'Neurologist', department: 'Neurology', qualification: 'MBBS, MD, DM (Neurology)', experience: 14, consultation_fee: 900, room_number: '501', rating: 4.7, rating_count: 150 },
  { code: 'D006', name: 'Dr. Priya Sharma', specialization: 'Dermatologist', department: 'Dermatology', qualification: 'MBBS, MD (Dermatology)', experience: 9, consultation_fee: 500, room_number: '215', rating: 4.5, rating_count: 280 },
  { code: 'D007', name: 'Dr. Nandini Rao', specialization: 'Pediatrician', department: 'Pediatrics', qualification: 'MBBS, MD (Pediatrics)', experience: 11, consultation_fee: 500, room_number: '312', rating: 4.8, rating_count: 350 },
  { code: 'D008', name: 'Dr. Kiran Reddy', specialization: 'ENT Specialist', department: 'ENT', qualification: 'MBBS, MS (ENT)', experience: 13, consultation_fee: 450, room_number: '204', rating: 4.6, rating_count: 210 },
  { code: 'D009', name: 'Dr. Siva Prasad', specialization: 'Pulmonologist', department: 'Pulmonology', qualification: 'MBBS, MD, DM (Pulmonology)', experience: 16, consultation_fee: 750, room_number: '410', rating: 4.7, rating_count: 120 },
  { code: 'D010', name: 'Dr. Deepa Menon', specialization: 'Endocrinologist', department: 'Endocrinology', qualification: 'MBBS, MD, DM (Endocrinology)', experience: 10, consultation_fee: 700, room_number: '206', rating: 4.6, rating_count: 95 },
  { code: 'D011', name: 'Dr. Arvind Nair', specialization: 'Gastroenterologist', department: 'Gastroenterology', qualification: 'MBBS, MD, DM (Gastroenterology)', experience: 13, consultation_fee: 700, room_number: '308', rating: 4.7, rating_count: 165 },
  { code: 'D012', name: 'Dr. Vikram Shetty', specialization: 'Urologist', department: 'Urology', qualification: 'MBBS, MS, MCh (Urology)', experience: 15, consultation_fee: 750, room_number: '402', rating: 4.6, rating_count: 140 },
  { code: 'D013', name: 'Dr. Sneha Kulkarni', specialization: 'Psychiatrist', department: 'Psychiatry', qualification: 'MBBS, MD (Psychiatry)', experience: 12, consultation_fee: 650, room_number: '510', rating: 4.8, rating_count: 230 },
  { code: 'D014', name: 'Dr. Rohan Gupta', specialization: 'Ophthalmologist', department: 'Ophthalmology', qualification: 'MBBS, MS (Ophthalmology)', experience: 10, consultation_fee: 500, room_number: '220', rating: 4.6, rating_count: 185 },
  { code: 'D015', name: 'Dr. Ayesha Khan', specialization: 'Dentist', department: 'Dental Care', qualification: 'BDS, MDS (Conservative Dentistry)', experience: 8, consultation_fee: 400, room_number: '112', rating: 4.7, rating_count: 260 },
];

function emailFor(name: string): string {
  const parts = name
    .replace(/^Dr\.?\s+/i, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return `${parts.join('.')}@medassist.app`;
}

export const SEED_DOCTORS: SeedDoctor[] = BASE_DOCTORS.map((doctor) => ({
  ...doctor,
  email: emailFor(doctor.name),
}));

export function buildDaySlots(): { day: string; slots: string[] }[] {
  const slots: string[] = [];
  for (let h = 9; h < 17; h += 1) {
    if (h === 13) continue; // lunch break
    slots.push(String(h).padStart(2, '0') + ':00');
    slots.push(String(h).padStart(2, '0') + ':30');
  }
  return DAYS.map((day) => ({ day, slots: [...slots] }));
}

async function syncDoctorCounter(): Promise<void> {
  const maxSeq = SEED_DOCTORS.reduce((max, doctor) => {
    const n = Number(doctor.code.replace(/\D/g, ''));
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  await Counter.findByIdAndUpdate('D', { $max: { seq: maxSeq } }, { upsert: true, setDefaultsOnInsert: true });
}

/** Remove placeholder profiles such as a doctor literally named "dr". */
async function prunePlaceholderDoctors(): Promise<void> {
  const placeholders = await Doctor.find({
    $or: [
      { name: { $regex: /^\s*(dr\.?|doctor)\s*$/i } },
      { name: { $regex: /^\s*$/ } },
    ],
  })
    .select('_id doctor_id user_id name')
    .lean();

  for (const placeholder of placeholders) {
    await Doctor.deleteOne({ _id: placeholder._id });
    if (placeholder.user_id) {
      const user = await User.findOne({ user_id: placeholder.user_id }).select('user_id name').lean();
      if (user && /^\s*(dr\.?|doctor)\s*$/i.test(String(user.name ?? ''))) {
        await User.deleteOne({ user_id: placeholder.user_id });
      }
    }
  }
}

/**
 * Upsert the canonical doctors and their login accounts.
 * Static profile fields are refreshed on every run so old seed bugs (such as
 * fee/room stored under the wrong keys) are corrected automatically.
 */
export async function seedDoctors(): Promise<void> {
  await prunePlaceholderDoctors();

  const passwordHash = await bcrypt.hash(DOCTOR_PASSWORD, env.bcryptRounds);

  for (const doctor of SEED_DOCTORS) {
    const existing = await Doctor.findOne({ doctor_id: doctor.code }).lean();
    let userId = existing?.user_id as string | undefined;

    if (userId) {
      await User.updateOne(
        { user_id: userId },
        { $set: { name: doctor.name, email: doctor.email, password_hash: passwordHash, role: 'doctor' } },
      );
    } else {
      const existingUser = await User.findOne({ email: doctor.email }).lean();
      if (existingUser) {
        userId = existingUser.user_id;
        await User.updateOne(
          { user_id: userId },
          { $set: { name: doctor.name, password_hash: passwordHash, role: 'doctor' } },
        );
      } else {
        const user = await User.create({
          user_id: await nextId('U'),
          name: doctor.name,
          email: doctor.email,
          password_hash: passwordHash,
          role: 'doctor',
        });
        userId = user.user_id;
      }
    }

    await Doctor.updateOne(
      { doctor_id: doctor.code },
      {
        $set: {
          name: doctor.name,
          specialization: doctor.specialization,
          department: doctor.department,
          hospital: 'MedAssist General Hospital',
          qualification: doctor.qualification,
          experience: doctor.experience,
          consultation_fee: doctor.consultation_fee,
          room_number: doctor.room_number,
          rating: doctor.rating,
          rating_count: doctor.rating_count,
          user_id: userId,
        },
        $setOnInsert: {
          doctor_id: doctor.code,
          availability: buildDaySlots(),
          status: 'available',
        },
        $unset: { fee: '', room: '' },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }

  await syncDoctorCounter();
}

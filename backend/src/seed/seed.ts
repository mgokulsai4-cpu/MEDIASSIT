import { connectDatabase, disconnectDatabase } from '../config/database.js';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { User } from '../models/User.js';
import { Patient } from '../models/Patient.js';
import { nextId } from '../utils/idGen.js';
import { seedDoctors } from './seedDoctors.js';

async function seed() {
  const info = await connectDatabase();
  logger.info('Seeding database at ' + info.instanceName);

  await seedDoctors();
  logger.info('Doctors and doctor accounts seeded');

  const adminEmail = 'admin@medassist.app';
  if (!(await User.findOne({ email: adminEmail }).lean())) {
    await User.create({
      user_id: await nextId('U'),
      name: 'Hospital Admin',
      email: adminEmail,
      password_hash: await bcrypt.hash('Admin@123', env.bcryptRounds),
      role: 'admin',
    });
    logger.info('Admin account seeded');
  }

  const demoEmail = 'gokul@example.com';
  if (!(await User.findOne({ email: demoEmail }).lean())) {
    const user = await User.create({
      user_id: await nextId('U'),
      name: 'Gokul',
      email: demoEmail,
      phone: '9876543210',
      password_hash: await bcrypt.hash('Patient@123', env.bcryptRounds),
      role: 'patient',
    });
    await Patient.create({
      patient_id: await nextId('P'),
      user_id: user.user_id,
      name: 'Gokul',
      age: 28,
      gender: 'male',
      blood_group: 'O+',
      existing_conditions: [],
      allergies: ['Penicillin'],
      medical_history: 'None significant',
      emergency_contact: { name: 'Ravi', phone: '9123456789', relationship: 'Brother' },
    });
    logger.info('Demo patient seeded (gokul@example.com / Patient@123)');
  }

  await disconnectDatabase();
  logger.info('Seed completed');
}

seed().catch((err) => {
  logger.error('Seeding failed', err);
  process.exit(1);
});
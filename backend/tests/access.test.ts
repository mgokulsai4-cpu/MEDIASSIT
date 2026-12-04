import { test, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import { Doctor } from '../src/models/Doctor.js';
import {
  app,
  auth,
  isoDaysFromNow,
  seedDoctor,
  setupDb,
  teardownDb,
  tokenFrom,
} from './helpers.js';

before(async () => {
  await setupDb();
  await seedDoctor();
});
after(async () => {
  await teardownDb();
});

async function registerPatient(email: string) {
  const res = await request(app())
    .post('/api/auth/register')
    .send({ name: 'P ' + email, email, password: 'Secret@123' });
  assert.strictEqual(res.status, 201, JSON.stringify(res.body));
  return { token: tokenFrom(res.body), user: res.body.data.user, patient: res.body.data.patient };
}

async function registerDoctor(email: string) {
  const res = await request(app())
    .post('/api/auth/register')
    .send({ name: 'Dr ' + email, email, password: 'Secret@123', role: 'doctor' });
  assert.strictEqual(res.status, 201, JSON.stringify(res.body));
  return { token: tokenFrom(res.body), user: res.body.data.user };
}

test('patients cannot read another patient record or reports', async () => {
  const alice = await registerPatient('alice-idor@test.com');
  const bob = await registerPatient('bob-idor@test.com');

  const profile = await request(app())
    .get('/api/patients/' + bob.patient.patient_id)
    .set(auth(alice.token));
  assert.strictEqual(profile.status, 403);

  const reports = await request(app())
    .get('/api/reports/patient/' + bob.patient.patient_id)
    .set(auth(alice.token));
  assert.strictEqual(reports.status, 403);

  const timeline = await request(app())
    .get('/api/timeline/patient/' + bob.patient.patient_id)
    .set(auth(alice.token));
  assert.strictEqual(timeline.status, 403);

  const own = await request(app())
    .get('/api/patients/' + alice.patient.patient_id)
    .set(auth(alice.token));
  assert.strictEqual(own.status, 200);
});

test('family access requires member consent and only an active link grants it', async () => {
  const guardian = await registerPatient('guardian@test.com');
  const member = await registerPatient('member@test.com');

  const invite = await request(app())
    .post('/api/family')
    .set(auth(guardian.token))
    .send({ email: member.user.email, relation: 'child' });
  assert.strictEqual(invite.status, 201, JSON.stringify(invite.body));
  assert.strictEqual(invite.body.data.status, 'pending');
  const linkId = invite.body.data.link_id;

  const pendingRead = await request(app())
    .get('/api/patients/' + member.patient.patient_id)
    .set(auth(guardian.token));
  assert.strictEqual(pendingRead.status, 403, 'pending consent must not grant access');

  const invitations = await request(app())
    .get('/api/family/invitations')
    .set(auth(member.token));
  assert.strictEqual(invitations.status, 200);
  assert.ok(invitations.body.data.some((row: { link_id: string }) => row.link_id === linkId));

  const accepted = await request(app())
    .patch('/api/family/invitations/' + linkId)
    .set(auth(member.token))
    .send({ accept: true });
  assert.strictEqual(accepted.status, 200, JSON.stringify(accepted.body));
  assert.strictEqual(accepted.body.data.status, 'active');

  const activeRead = await request(app())
    .get('/api/patients/' + member.patient.patient_id)
    .set(auth(guardian.token));
  assert.strictEqual(activeRead.status, 200);

  const memberCannotReadGuardian = await request(app())
    .get('/api/patients/' + guardian.patient.patient_id)
    .set(auth(member.token));
  assert.strictEqual(memberCannotReadGuardian.status, 403, 'access is one-directional');
});

test('a declined invitation never grants record access', async () => {
  const guardian = await registerPatient('declining-guardian@test.com');
  const member = await registerPatient('declining-member@test.com');

  const invite = await request(app())
    .post('/api/family')
    .set(auth(guardian.token))
    .send({ email: member.user.email, relation: 'parent' });
  const linkId = invite.body.data.link_id;

  const declined = await request(app())
    .patch('/api/family/invitations/' + linkId)
    .set(auth(member.token))
    .send({ accept: false });
  assert.strictEqual(declined.status, 200);
  assert.strictEqual(declined.body.data.status, 'declined');

  const read = await request(app())
    .get('/api/patients/' + member.patient.patient_id)
    .set(auth(guardian.token));
  assert.strictEqual(read.status, 403);
});

test('doctor access is scoped to patients with an appointment in their care', async () => {
  const patient = await registerPatient('doctor-scope-patient@test.com');
  const owner = await registerDoctor('doctor-scope-owner@test.com');
  const other = await registerDoctor('doctor-scope-other@test.com');
  await Doctor.updateOne({ doctor_id: 'D001' }, { $set: { user_id: owner.user.user_id } });

  const beforeBooking = await request(app())
    .get('/api/doctor-dashboard/patient-summary/' + patient.patient.patient_id)
    .set(auth(owner.token));
  assert.strictEqual(beforeBooking.status, 403);

  const booking = await request(app())
    .post('/api/appointments')
    .set(auth(patient.token))
    .send({ doctor_id: 'D001', date: isoDaysFromNow(1), time: '09:00 AM', reason: 'Checkup' });
  assert.strictEqual(booking.status, 201);

  const afterBooking = await request(app())
    .get('/api/doctor-dashboard/patient-summary/' + patient.patient.patient_id)
    .set(auth(owner.token));
  assert.strictEqual(afterBooking.status, 200);

  const otherDoctor = await request(app())
    .get('/api/doctor-dashboard/patient-summary/' + patient.patient.patient_id)
    .set(auth(other.token));
  assert.strictEqual(otherDoctor.status, 403);
});

test('booking does not auto-join the live queue', async () => {
  const patient = await registerPatient('no-autojoin@test.com');

  const booking = await request(app())
    .post('/api/appointments')
    .set(auth(patient.token))
    .send({ doctor_id: 'D001', date: isoDaysFromNow(2), time: '10:00 AM', reason: 'Routine' });
  assert.strictEqual(booking.status, 201, JSON.stringify(booking.body));
  assert.strictEqual(booking.body.data.queue, null);

  const active = await request(app())
    .get('/api/queue/active')
    .set(auth(patient.token));
  assert.strictEqual(active.status, 200);
  assert.deepStrictEqual(active.body.entries, []);

  const joined = await request(app())
    .post('/api/queue/join')
    .set(auth(patient.token))
    .send({ appointment_id: booking.body.data.appointment.appointment_id });
  assert.strictEqual(joined.status, 201, JSON.stringify(joined.body));
  assert.ok(joined.body.data.queue_id);
});

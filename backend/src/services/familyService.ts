import { FamilyLink } from '../models/FamilyLink.js';
import { User } from '../models/User.js';
import { Patient } from '../models/Patient.js';
import { Errors } from '../utils/ApiError.js';
import { nextId } from '../utils/idGen.js';
import { logger } from '../utils/logger.js';
import { notify } from './notificationService.js';

const RELATIONS = ['parent', 'child', 'spouse', 'sibling', 'other'] as const;
export type FamilyRelation = (typeof RELATIONS)[number];

function normalizeRelation(relation: string): FamilyRelation {
  return (RELATIONS as readonly string[]).includes(relation) ? (relation as FamilyRelation) : 'other';
}

export interface FamilyMemberView {
  link_id: string;
  relation: string;
  status: 'pending' | 'active' | 'declined';
  user: { user_id: string; name: string; email: string; phone?: string };
  patient: { patient_id: string; name: string; age?: number | null; gender?: string } | null;
  created_at: Date;
  responded_at?: Date | null;
}

export interface FamilyInvitationView extends FamilyMemberView {
  guardian: { user_id: string; name: string; email: string };
}

async function toMemberView(link: {
  link_id: string;
  relation: string;
  status: string;
  member_user_id: string;
  created_at: Date;
  responded_at?: Date | null;
}): Promise<FamilyMemberView> {
  const [member, patient] = await Promise.all([
    User.findOne({ user_id: link.member_user_id }).lean(),
    Patient.findOne({ user_id: link.member_user_id })
      .select('patient_id name age gender')
      .lean(),
  ]);
  return {
    link_id: link.link_id,
    relation: link.relation,
    status: (link.status as FamilyMemberView['status']) ?? 'pending',
    user: member
      ? { user_id: member.user_id, name: member.name, email: member.email, phone: member.phone ?? '' }
      : { user_id: link.member_user_id, name: 'Unknown', email: '', phone: '' },
    patient: patient
      ? { patient_id: patient.patient_id, name: patient.name, age: patient.age ?? null, gender: patient.gender }
      : null,
    created_at: link.created_at,
    responded_at: link.responded_at ?? null,
  };
}

export async function addFamilyMember(
  guardianUserId: string,
  memberEmail: string,
  relation: string,
): Promise<FamilyMemberView> {
  const member = await User.findOne({ email: memberEmail.toLowerCase().trim() }).lean();
  if (!member) throw Errors.notFound('No account found with this email');
  if (member.user_id === guardianUserId) throw Errors.badRequest('You cannot link yourself');
  if (member.role !== 'patient') throw Errors.badRequest('Only patient accounts can be linked');

  const existing = await FamilyLink.findOne({
    guardian_user_id: guardianUserId,
    member_user_id: member.user_id,
  });

  let link;
  if (existing) {
    if (existing.status === 'active' || existing.status === 'pending') {
      throw Errors.badRequest(
        existing.status === 'active'
          ? 'This member is already linked'
          : 'An invitation is already pending for this member',
      );
    }
    existing.status = 'pending';
    existing.relation = normalizeRelation(relation);
    existing.responded_at = undefined;
    link = await existing.save();
  } else {
    link = await FamilyLink.create({
      link_id: await nextId('F'),
      guardian_user_id: guardianUserId,
      member_user_id: member.user_id,
      relation: normalizeRelation(relation),
      status: 'pending',
    });
  }

  const guardian = await User.findOne({ user_id: guardianUserId }).select('name').lean();
  void notify.familyInvite(member.user_id, guardian?.name ?? 'A family member', link.link_id);

  logger.audit('family-link-invite', {
    guardian_user_id: guardianUserId,
    member_user_id: member.user_id,
    link_id: link.link_id,
  });
  return toMemberView(link);
}

export async function listFamilyMembers(guardianUserId: string): Promise<FamilyMemberView[]> {
  const links = await FamilyLink.find({ guardian_user_id: guardianUserId }).sort({ created_at: -1 }).lean();
  return Promise.all(links.map((link) => toMemberView(link)));
}

export async function listFamilyInvitations(memberUserId: string): Promise<FamilyInvitationView[]> {
  const links = await FamilyLink.find({ member_user_id: memberUserId, status: 'pending' })
    .sort({ created_at: -1 })
    .lean();
  const guardianIds = [...new Set(links.map((link) => link.guardian_user_id))];
  const guardians = await User.find({ user_id: { $in: guardianIds } }).lean();
  const guardianMap = new Map(guardians.map((user) => [user.user_id, user]));

  return Promise.all(
    links.map(async (link) => {
      const view = await toMemberView(link);
      const guardian = guardianMap.get(link.guardian_user_id);
      return {
        ...view,
        guardian: {
          user_id: link.guardian_user_id,
          name: guardian?.name ?? 'Unknown',
          email: guardian?.email ?? '',
        },
      };
    }),
  );
}

export async function respondToFamilyInvitation(
  memberUserId: string,
  linkId: string,
  accept: boolean,
): Promise<FamilyMemberView> {
  const link = await FamilyLink.findOne({ link_id: linkId, member_user_id: memberUserId });
  if (!link) throw Errors.notFound('Family invitation not found');
  if (link.status !== 'pending') throw Errors.badRequest('This invitation has already been answered');

  link.status = accept ? 'active' : 'declined';
  link.responded_at = new Date();
  await link.save();

  const member = await User.findOne({ user_id: memberUserId }).select('name').lean();
  void notify.familyInviteResponse(
    link.guardian_user_id,
    member?.name ?? 'Your family member',
    link.link_id,
    accept,
  );

  logger.audit(accept ? 'family-link-accept' : 'family-link-decline', {
    guardian_user_id: link.guardian_user_id,
    member_user_id: memberUserId,
    link_id: link.link_id,
  });
  return toMemberView(link);
}

export async function removeFamilyMember(guardianUserId: string, memberUserId: string): Promise<void> {
  const link = await FamilyLink.findOneAndDelete({
    guardian_user_id: guardianUserId,
    member_user_id: memberUserId,
  }).lean();
  if (!link) throw Errors.notFound('Family link not found');
  logger.audit('family-link-remove', { guardian_user_id: guardianUserId, member_user_id: memberUserId });
}

export async function canAccessPatient(guardianUserId: string, patientId: string): Promise<boolean> {
  const patient = await Patient.findOne({ patient_id: patientId }).select('user_id').lean();
  if (!patient) return false;
  if (patient.user_id === guardianUserId) return true;
  const link = await FamilyLink.findOne({
    guardian_user_id: guardianUserId,
    member_user_id: patient.user_id,
    status: 'active',
  }).lean();
  return !!link;
}

import { Request, Response } from 'express';
import {
  addFamilyMember,
  listFamilyInvitations,
  listFamilyMembers,
  removeFamilyMember,
  respondToFamilyInvitation,
} from '../services/familyService.js';
import { Errors } from '../utils/ApiError.js';

export async function handleAddFamilyMember(req: Request, res: Response) {
  if (req.user!.role !== 'patient') throw Errors.forbidden('Only patient accounts can link family members');
  const { email, relation } = req.body as { email: string; relation?: string };
  const member = await addFamilyMember(req.user!.user_id, email, relation ?? 'other');
  res.status(201).json({ success: true, data: member });
}

export async function handleListFamilyMembers(req: Request, res: Response) {
  if (req.user!.role !== 'patient') throw Errors.forbidden('Only patient accounts have family links');
  const members = await listFamilyMembers(req.user!.user_id);
  res.json({ success: true, data: members });
}

export async function handleListFamilyInvitations(req: Request, res: Response) {
  if (req.user!.role !== 'patient') throw Errors.forbidden('Only patient accounts receive family invitations');
  const invitations = await listFamilyInvitations(req.user!.user_id);
  res.json({ success: true, data: invitations });
}

export async function handleRespondFamilyInvitation(req: Request, res: Response) {
  if (req.user!.role !== 'patient') throw Errors.forbidden('Only patient accounts can respond to family invitations');
  const accept = req.body.accept === true;
  const member = await respondToFamilyInvitation(req.user!.user_id, String(req.params.linkId), accept);
  res.json({ success: true, data: member });
}

export async function handleRemoveFamilyMember(req: Request, res: Response) {
  if (req.user!.role !== 'patient') throw Errors.forbidden('Only patient accounts have family links');
  await removeFamilyMember(req.user!.user_id, String(req.params.userId));
  res.json({ success: true, message: 'Family member removed' });
}

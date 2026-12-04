import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import {
  handleAddFamilyMember,
  handleListFamilyInvitations,
  handleListFamilyMembers,
  handleRemoveFamilyMember,
  handleRespondFamilyInvitation,
} from '../controllers/familyController.js';

export const familyRouter = Router();

familyRouter.use(requireAuth);

familyRouter.get('/', handleListFamilyMembers);
familyRouter.get('/invitations', handleListFamilyInvitations);
familyRouter.post(
  '/',
  body('email').isEmail().withMessage('A valid email is required'),
  body('relation').optional().isIn(['parent', 'child', 'spouse', 'sibling', 'other']),
  validate,
  handleAddFamilyMember,
);
familyRouter.patch(
  '/invitations/:linkId',
  body('accept').isBoolean().withMessage('accept must be true or false'),
  validate,
  handleRespondFamilyInvitation,
);
familyRouter.delete('/:userId', handleRemoveFamilyMember);

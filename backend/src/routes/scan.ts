import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import {
  handleGetMyDigest,
  handleGetPatientDigest,
  handleGetScan,
  handleListScans,
  handleScanImage,
} from '../controllers/scanController.js';

export const scanRouter = Router();

scanRouter.use(requireAuth);

scanRouter.get('/digest', requireRoles('patient'), handleGetMyDigest);
scanRouter.get('/digest/:patientId', requireRoles('patient', 'doctor', 'admin'), handleGetPatientDigest);
scanRouter.get('/list', requireRoles('patient'), handleListScans);
scanRouter.get('/:id', handleGetScan);
scanRouter.post(
  '/',
  requireRoles('patient'),
  body('image_base64').notEmpty().withMessage('image_base64 is required'),
  validate,
  handleScanImage,
);

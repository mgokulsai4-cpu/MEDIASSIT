import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import {
  handleCreateAppointment,
  handleDeleteAppointment,
  handleListAppointments,
  handleListDoctorAppointments,
  handleListMyAppointments,
  handleUpdateAppointment,
} from '../controllers/appointmentController.js';

export const appointmentRouter = Router();

appointmentRouter.use(requireAuth);

appointmentRouter.post(
  '/',
  body('doctor_id').notEmpty().withMessage('doctor_id is required'),
  body('date').isDate().withMessage('A valid date (YYYY-MM-DD) is required'),
  body('time').notEmpty().withMessage('time is required'),
  body('hospital').optional().trim().isLength({ max: 160 }).withMessage('Hospital name is too long'),
  body('urgency').optional().isIn(['green', 'yellow', 'orange', 'red']),
  validate,
  handleCreateAppointment,
);

appointmentRouter.get('/', handleListMyAppointments);

appointmentRouter.get('/doctor/:doctorId', requireRoles('doctor', 'admin'), handleListDoctorAppointments);

appointmentRouter.get('/patient/:patientId', handleListAppointments);
appointmentRouter.patch('/:id', handleUpdateAppointment);
appointmentRouter.delete('/:id', handleDeleteAppointment);

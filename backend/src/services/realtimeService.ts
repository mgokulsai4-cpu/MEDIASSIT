import { Server, Socket } from 'socket.io';
import type { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Queue } from '../models/Queue.js';
import { Doctor } from '../models/Doctor.js';
import { Patient } from '../models/Patient.js';
import { FamilyLink } from '../models/FamilyLink.js';
import type { AuthUser, Role } from '../types/auth.js';

let io: Server | null = null;

export interface QueueUpdatePayload {
  queue_id: string;
  position?: number;
  waiting_time?: number;
  status?: string;
  eta_minutes?: number;
  timestamp: number;
}

function bearerToken(socket: Socket): string {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken) return authToken;
  const header = socket.handshake.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

async function authenticateSocket(socket: Socket): Promise<AuthUser> {
  const token = bearerToken(socket);
  if (!token) throw new Error('Authentication required');
  const payload = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
  const userId = payload.sub as string | undefined;
  if (!userId) throw new Error('Invalid token payload');
  const user = await User.findOne({ user_id: userId }).select('user_id role email name').lean();
  if (!user) throw new Error('Account no longer exists');
  return {
    user_id: user.user_id,
    role: user.role as Role,
    email: user.email,
    name: user.name,
  };
}

async function canSubscribeToQueue(user: AuthUser, queueId: string): Promise<boolean> {
  if (!queueId) return false;
  if (user.role === 'admin') return true;

  const queue = await Queue.findOne({ queue_id: queueId }).select('patient_id doctor_id').lean();
  if (!queue) return false;

  if (user.role === 'doctor') {
    const doctor = await Doctor.findOne({ doctor_id: queue.doctor_id, user_id: user.user_id })
      .select('doctor_id')
      .lean();
    return !!doctor;
  }

  if (user.role === 'patient') {
    const patient = await Patient.findOne({ patient_id: queue.patient_id }).select('user_id').lean();
    if (!patient) return false;
    if (patient.user_id === user.user_id) return true;
    const link = await FamilyLink.findOne({
      guardian_user_id: user.user_id,
      member_user_id: patient.user_id,
      status: 'active',
    }).lean();
    return !!link;
  }

  return false;
}

export function initRealtime(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: env.corsOrigins.includes('*') ? true : env.corsOrigins,
      methods: ['GET', 'POST'],
      credentials: false,
    },
  });

  io.use(async (socket, next) => {
    try {
      socket.data.user = await authenticateSocket(socket);
      next();
    } catch (err) {
      next(new Error((err as Error).message || 'Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as AuthUser;

    socket.on('queue:subscribe', async (queueId: string, ack?: (result: { ok: boolean; error?: string }) => void) => {
      try {
        const allowed = await canSubscribeToQueue(user, typeof queueId === 'string' ? queueId : '');
        if (!allowed) {
          ack?.({ ok: false, error: 'You do not have access to this queue entry' });
          return;
        }
        socket.join('queue:' + queueId);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'Could not subscribe to queue updates' });
      }
    });

    socket.on('queue:unsubscribe', (queueId: string) => {
      if (typeof queueId === 'string' && queueId) socket.leave('queue:' + queueId);
    });
  });

  return io;
}

export function emitQueueUpdate(queueId: string, payload: Omit<QueueUpdatePayload, 'timestamp'>) {
  if (!io) return;
  io.to('queue:' + queueId).emit('queue:update', { ...payload, timestamp: Date.now() });
}

export function getIO(): Server | null {
  return io;
}

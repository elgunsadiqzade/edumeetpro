import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { signToken } from '../utils/token.js';
import { requireAuth } from '../middleware/auth.js';
import type { AuthedRequest, Role } from '../types.js';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['student', 'teacher', 'admin']).default('student')
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Məlumatlar düzgün deyil', issues: parsed.error.issues });
  const exists = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (exists) return res.status(409).json({ message: 'Bu email artıq qeydiyyatdan keçib' });
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const user = await User.create({ ...parsed.data, passwordHash });
  const authUser = { id: user.id, name: user.name, email: user.email, role: user.role as Role };
  res.status(201).json({ user: authUser, token: signToken(authUser) });
});

authRouter.post('/login', async (req, res) => {
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Email və şifrə lazımdır' });
  const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (!user) return res.status(401).json({ message: 'Email və ya şifrə yanlışdır' });
  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash as string);
  if (!ok) return res.status(401).json({ message: 'Email və ya şifrə yanlışdır' });
  const authUser = { id: user.id, name: user.name, email: user.email, role: user.role as Role };
  res.json({ user: authUser, token: signToken(authUser) });
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => res.json({ user: req.user }));

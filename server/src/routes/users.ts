import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { User } from '../models/User.js';

export const usersRouter = Router();
usersRouter.use(requireAuth, requireRole('admin'));

usersRouter.get('/', async (_req, res) => {
  const users = await User.find().select('-passwordHash').sort({ createdAt: -1 });
  res.json(users);
});

usersRouter.patch('/:id/role', async (req, res) => {
  const schema = z.object({ role: z.enum(['student', 'teacher', 'admin']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Rol düzgün deyil' });
  const user = await User.findByIdAndUpdate(req.params.id, { role: parsed.data.role }, { new: true }).select('-passwordHash');
  if (!user) return res.status(404).json({ message: 'İstifadəçi tapılmadı' });
  res.json(user);
});

usersRouter.delete('/:id', async (req, res) => {
  await User.findByIdAndDelete(req.params.id);
  res.json({ message: 'İstifadəçi silindi' });
});

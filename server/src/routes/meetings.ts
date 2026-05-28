import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { Meeting } from '../models/Meeting.js';
import { createMeetingCode } from '../utils/code.js';
import type { AuthedRequest } from '../types.js';

export const meetingsRouter = Router();
meetingsRouter.use(requireAuth);

meetingsRouter.post('/', async (req: AuthedRequest, res) => {
  const schema = z.object({ title: z.string().min(2).max(100) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Başlıq düzgün deyil' });
  const meeting = await Meeting.create({ title: parsed.data.title, code: createMeetingCode(), owner: req.user!.id, participants: [req.user!.id] });
  res.status(201).json(meeting);
});

meetingsRouter.get('/', async (req: AuthedRequest, res) => {
  const query = req.user!.role === 'admin' ? {} : { $or: [{ owner: req.user!.id }, { participants: req.user!.id }] };
  const meetings = await Meeting.find(query).populate('owner', 'name email role').sort({ createdAt: -1 });
  res.json(meetings);
});

meetingsRouter.get('/:id', async (req, res) => {
  const key = req.params.id.trim();
  const or: Record<string, string>[] = [{ code: key.toUpperCase() }];
  if (/^[a-f\d]{24}$/i.test(key)) or.push({ _id: key });
  const meeting = await Meeting.findOne({ $or: or }).populate('owner', 'name email role');
  if (!meeting) return res.status(404).json({ message: 'Görüş tapılmadı' });
  res.json(meeting);
});

meetingsRouter.delete('/:id', async (req: AuthedRequest, res) => {
  const meeting = await Meeting.findById(req.params.id);
  if (!meeting) return res.status(404).json({ message: 'Görüş tapılmadı' });
  if (String(meeting.owner) !== req.user!.id && req.user!.role !== 'admin') return res.status(403).json({ message: 'İcazə yoxdur' });
  await meeting.deleteOne();
  res.json({ message: 'Görüş silindi' });
});

import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { requireAuth } from '../middleware/auth.js';
import { modelUpload } from '../middleware/upload.js';
import { Upload } from '../models/Upload.js';
import type { AuthedRequest } from '../types.js';

export const uploadsRouter = Router();
uploadsRouter.use(requireAuth);

uploadsRouter.post('/model', modelUpload.single('model'), async (req: AuthedRequest, res) => {
  if (!req.file) return res.status(400).json({ message: 'Fayl seçilməyib' });
  const item = await Upload.create({
    originalName: req.file.originalname,
    filename: req.file.filename,
    path: `/uploads/models/${req.file.filename}`,
    mimetype: req.file.mimetype || 'model/unknown',
    size: req.file.size,
    extension: path.extname(req.file.originalname).toLowerCase(),
    kind: ['.png', '.jpg', '.jpeg', '.webp'].includes(path.extname(req.file.originalname).toLowerCase()) ? 'image3d' : 'model',
    uploadedBy: req.user!.id,
    sharedInMeeting: req.body.meetingId || undefined
  });
  res.status(201).json(item);
});

uploadsRouter.get('/', async (req: AuthedRequest, res) => {
  const query = req.user!.role === 'admin' ? {} : { uploadedBy: req.user!.id };
  const uploads = await Upload.find(query).populate('uploadedBy', 'name email role').sort({ createdAt: -1 });
  res.json(uploads);
});

uploadsRouter.delete('/:id', async (req: AuthedRequest, res) => {
  const upload = await Upload.findById(req.params.id);
  if (!upload) return res.status(404).json({ message: 'Fayl tapılmadı' });
  if (String(upload.uploadedBy) !== req.user!.id && req.user!.role !== 'admin') return res.status(403).json({ message: 'İcazə yoxdur' });
  const diskPath = path.resolve(`.${upload.path}`);
  if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
  await upload.deleteOne();
  res.json({ message: 'Fayl silindi' });
});

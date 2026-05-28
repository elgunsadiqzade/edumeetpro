import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { Meeting } from '../models/Meeting.js';
import { Upload } from '../models/Upload.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/stats', async (_req, res) => {
  const [totalUsers, totalMeetings, totalUploadedModels, activeMeetings] = await Promise.all([
    User.countDocuments(),
    Meeting.countDocuments(),
    Upload.countDocuments(),
    Meeting.countDocuments({ active: true })
  ]);
  res.json({ totalUsers, totalMeetings, totalUploadedModels, activeMeetings });
});

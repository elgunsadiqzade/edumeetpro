import mongoose from 'mongoose';

const uploadSchema = new mongoose.Schema({
  originalName: { type: String, required: true },
  filename: { type: String, required: true },
  path: { type: String, required: true },
  mimetype: { type: String, required: true },
  size: { type: Number, required: true },
  extension: { type: String, required: true },
  kind: { type: String, enum: ['model', 'image3d'], default: 'model' },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sharedInMeeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting' }
}, { timestamps: true });

export const Upload = mongoose.model('Upload', uploadSchema);

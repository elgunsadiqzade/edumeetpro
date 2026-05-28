import mongoose from 'mongoose';

const meetingSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  active: { type: Boolean, default: true },
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  drawingAllowed: { type: Boolean, default: false },
  allowedDrawUserIds: [{ type: String }],
  sharedModel: {
    path: String,
    extension: String,
    name: String,
    kind: String
  },
  modelTransform: {
    scale: { type: Number, default: 1 },
    position: { type: [Number], default: [0, 0, 0] },
    rotation: { type: [Number], default: [0, 0, 0] }
  }
}, { timestamps: true });

export const Meeting = mongoose.model('Meeting', meetingSchema);

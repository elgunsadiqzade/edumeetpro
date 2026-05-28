import dotenv from 'dotenv';
dotenv.config();

export const env = {
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || '*',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edu_meet_pro',
  jwtSecret: process.env.JWT_SECRET || 'local_education_project_secret_change_in_production',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 75)
};

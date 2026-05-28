import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { Server } from 'socket.io';
import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { authRouter } from './routes/auth.js';
import { usersRouter } from './routes/users.js';
import { meetingsRouter } from './routes/meetings.js';
import { uploadsRouter } from './routes/uploads.js';
import { adminRouter } from './routes/admin.js';
import { setupSockets } from './socket/index.js';

const app = express();
const server = http.createServer(app);
const allowedOrigins = env.clientUrl === '*' ? true : env.clientUrl.split(',').map(v => v.trim());
const io = new Server(server, { cors: { origin: allowedOrigins, credentials: true } });

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 400 }));
app.use('/uploads', express.static(path.resolve('uploads')));

app.get('/health', (_req, res) => res.json({ ok: true, network: true }));
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/meetings', meetingsRouter);
app.use('/api/uploads', uploadsRouter);
app.use('/api/admin', adminRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(400).json({ message: err.message || 'Server xətası' });
});

setupSockets(io);

connectDb().then(() => {
  server.listen(env.port, '0.0.0.0', () => console.log(`Server ready on http://0.0.0.0:${env.port}`));
}).catch((err) => {
  console.error('MongoDB bağlantı xətası:', err);
  process.exit(1);
});

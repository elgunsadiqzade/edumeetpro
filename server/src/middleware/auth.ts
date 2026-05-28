import type { NextFunction, Response } from 'express';
import { verifyToken } from '../utils/token.js';
import type { AuthedRequest, Role } from '../types.js';

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return res.status(401).json({ message: 'Token yoxdur' });
  try {
    req.user = verifyToken(token);
    next();
  } catch {
    res.status(401).json({ message: 'Token yanlışdır və ya vaxtı bitib' });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ message: 'Giriş tələb olunur' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'Bu əməliyyat üçün icazəniz yoxdur' });
    next();
  };
}

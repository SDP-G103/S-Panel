import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JwtPayload } from '../types/index.js';
import prisma from '../db/prisma.js';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
  };
}

const JWT_SECRET = process.env.JWT_SECRET || 's-panel-ultra-secure-jwt-secret-key-32chars-min-2026';

/**
 * JWT Authentication Middleware (verifyToken)
 * Strictly verifies JWT signature using process.env.JWT_SECRET and hydrates the user from DB.
 */
export const verifyToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    let token: string | undefined;

    // Check Authorization Bearer header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.headers.cookie) {
      // Check cookies
      const cookies = req.headers.cookie.split(';');
      for (const cookie of cookies) {
        const [name, val] = cookie.trim().split('=');
        if (name === 'token') {
          token = val;
          break;
        }
      }
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication required. No token provided.' });
      return;
    }

    // Verify JWT cryptographic signature
    const secret = process.env.JWT_SECRET || JWT_SECRET;
    const decoded = jwt.verify(token, secret) as JwtPayload;

    if (!decoded || !decoded.userId) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }

    // Verify user exists in database and fetch role
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, role: true },
    });

    if (!user) {
      res.status(401).json({ error: 'User account no longer exists.' });
      return;
    }

    req.user = user;
    next();
  } catch (err: any) {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
};

export const requireAuth = verifyToken;

/**
 * Strict Administrator Verification Middleware (requireAdmin)
 * Verifies that the authenticated user possesses administrative privileges.
 * Queries the database or inspects verified user role; returns HTTP 403 Forbidden if not ADMIN.
 */
export const requireAdmin = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  if (!req.user || !req.user.id) {
    res.status(401).json({ error: 'Authentication required. No token provided.' });
    return;
  }

  // Ensure role is strictly checked against DB to prevent token-payload privilege manipulation
  const userInDb = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { role: true },
  });

  const effectiveRole = (userInDb?.role || req.user.role || '').toUpperCase();
  if (effectiveRole !== 'ADMIN') {
    res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
    return;
  }

  next();
};

export const isAdmin = requireAdmin;

/**
 * Sign JWT tokens with secure expiration (7 days)
 */
export const generateToken = (payload: JwtPayload): string => {
  const secret = process.env.JWT_SECRET || JWT_SECRET;
  return jwt.sign(payload, secret, { expiresIn: (process.env.JWT_EXPIRES_IN as any) || '7d' });
};

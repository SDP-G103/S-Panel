import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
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

let googleOAuthClient: OAuth2Client | null = null;
const getGoogleOAuthClient = (): OAuth2Client => {
  if (!googleOAuthClient) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    googleOAuthClient = new OAuth2Client(clientId);
  }
  return googleOAuthClient;
};

/**
 * JWT Authentication Middleware (verifyToken)
 * Strictly verifies JWT signature using process.env.JWT_SECRET or Google SSO ID token,
 * then hydrates the user record from the Neon database.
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

    // 1. Primary verification: Verify system JWT signature
    const secret = process.env.JWT_SECRET || JWT_SECRET;
    try {
      const decoded = jwt.verify(token, secret) as JwtPayload;

      if (decoded && decoded.userId) {
        const user = await prisma.user.findUnique({
          where: { id: decoded.userId },
          select: { id: true, email: true, role: true },
        });

        if (user) {
          req.user = user;
          return next();
        }
      }
    } catch (_jwtErr) {
      // 2. Fallback: Check if client provided a raw Google SSO ID Token / JWT
      try {
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const client = getGoogleOAuthClient();
        const ticket = await client.verifyIdToken({
          idToken: token,
          audience: clientId || undefined,
        });

        const payload = ticket.getPayload();
        if (payload && payload.email) {
          const email = payload.email.toLowerCase().trim();
          const user = await prisma.user.findUnique({
            where: { email },
            select: { id: true, email: true, role: true },
          });

          if (user) {
            req.user = user;
            return next();
          }
        }
      } catch (_gErr) {
        // Both verification attempts failed
      }
    }

    res.status(401).json({ error: 'Invalid or expired authentication token.' });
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

/**
 * Middleware to enforce verified origin on state-modifying mutation routes (POST, PUT, DELETE, PATCH).
 * Rejects requests with unverified Origin headers (Cross-Origin Exploit & CSRF Protection).
 */
export const verifyMutationOrigin = (req: Request, res: Response, next: NextFunction): void => {
  const origin = req.headers.origin;
  // Non-browser or direct server-to-server requests without Origin header proceed if authenticated
  if (!origin) {
    return next();
  }

  const configuredOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean);

  const allowedSet = new Set([
    ...configuredOrigins,
    'https://s-panel-omega.vercel.app',
    'https://s-panel.vercel.app',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
  ]);

  if (!allowedSet.has(origin.toLowerCase())) {
    res.status(403).json({
      error: 'Access denied: Mutation request rejected from unverified origin.',
    });
    return;
  }

  next();
};

export const enforceVerifiedOrigin = verifyMutationOrigin;


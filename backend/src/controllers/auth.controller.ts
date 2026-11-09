import { Request, Response } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { OAuth2Client } from 'google-auth-library';
import prisma from '../db/prisma.js';
import { generateToken } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';

let googleClient: OAuth2Client | null = null;
const getGoogleClient = () => {
  if (!googleClient) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    googleClient = new OAuth2Client(clientId);
  }
  return googleClient;
};

const setAuthCookie = (res: Response, token: string) => {
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days secure expiration
    path: '/',
  });
};

/**
 * POST /api/auth/google
 * Google One-Click / OAuth 2.0 Identity Token Verification (Exclusive SSO)
 * 1. Verify Google ID token using OAuth2Client.verifyIdToken() with process.env.GOOGLE_CLIENT_ID
 * 2. Extract verified payload: email, name, sub (Google User ID)
 * 3. Look up user by email in Neon Database:
 *    - If exists: Issue secure system JWT token and return HTTP 200.
 *    - If does NOT exist (first time Google user):
 *      - Register user with email, role: 'USER', balance: 0.0
 *      - Generate cryptographically secure random dummy hash for passwordHash (e.g. bcrypt(crypto.randomUUID()))
 *      - Generate apiKey ('usr_...')
 *      - Issue system JWT token and return HTTP 201.
 */
export const googleLogin = async (req: Request, res: Response): Promise<void> => {
  try {
    const { credential, id_token, token } = req.body || {};
    const rawToken = credential || id_token || token;

    if (!rawToken || typeof rawToken !== 'string') {
      res.status(400).json({ error: 'Google ID token or credential is required.' });
      return;
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;

    // Verify the Google ID token
    let ticket;
    try {
      const client = getGoogleClient();
      ticket = await client.verifyIdToken({
        idToken: rawToken,
        audience: clientId || undefined,
      });
    } catch (verifyErr: any) {
      console.error('[Google verifyIdToken Error]', verifyErr?.message);
      res.status(401).json({
        error: 'Google authentication failed: ' + (verifyErr?.message || 'Invalid or expired ID token'),
      });
      return;
    }

    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      res.status(400).json({ error: 'Failed to extract verified email from Google identity token.' });
      return;
    }

    const email = payload.email.toLowerCase().trim();
    const name = payload.name;
    const sub = payload.sub; // Google User ID

    // Look up the user in database by email
    let user = await prisma.user.findUnique({
      where: { email },
    });

    let isNewUser = false;
    if (!user) {
      // First-time Google user: automatically create account
      const dummySecret = crypto.randomUUID ? crypto.randomUUID() : uuidv4();
      const passwordHash = await bcrypt.hash(dummySecret, 10);
      const apiKey = 'usr_' + uuidv4().replace(/-/g, '');

      user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          role: 'USER',
          balance: 0.0,
          apiKey,
        },
      });
      isNewUser = true;
    }

    // Issue our secure system JWT token
    const systemToken = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    setAuthCookie(res, systemToken);
    await logSystemAction(req, isNewUser ? 'USER_REGISTER_GOOGLE' : 'USER_LOGIN_GOOGLE', user.id, {
      email: user.email,
      googleSub: sub,
      name,
    });

    // HTTP 201 for new registrations, HTTP 200 for existing logins
    res.status(isNewUser ? 201 : 200).json({
      message: isNewUser
        ? 'Account successfully registered and verified via Google'
        : 'Google login successful',
      token: systemToken,
      user: {
        id: user.id,
        email: user.email,
        balance: user.balance,
        role: user.role,
        apiKey: user.apiKey,
        telegramUsername: user.telegramUsername,
        createdAt: user.createdAt,
      },
    });
  } catch (err: any) {
    console.error('[Google Auth Error]', err);
    res.status(500).json({ error: err.message || 'Internal server error during Google authentication' });
  }
};

export const googleAuth = googleLogin;

// ==============================================================================
// Safely Deprecated Legacy Endpoints (Retired in favor of Google One-Click SSO)
// Preserved for backward API signature compatibility.
// ==============================================================================

/**
 * Deprecated: POST /api/auth/register
 */
export const registerUser = async (req: Request, res: Response): Promise<void> => {
  res.status(410).json({
    error: 'Traditional email/password registration has been retired. Please use Google One-Click Sign In.',
    authMethod: 'GOOGLE_SSO',
    loginEndpoint: '/api/auth/google',
  });
};

export const register = registerUser;

/**
 * Deprecated: POST /api/auth/login
 */
export const loginUser = async (req: Request, res: Response): Promise<void> => {
  res.status(410).json({
    error: 'Traditional password login has been retired. Please use Google One-Click Sign In.',
    authMethod: 'GOOGLE_SSO',
    loginEndpoint: '/api/auth/google',
  });
};

export const login = loginUser;

/**
 * Deprecated: POST /api/auth/send-otp
 */
export const sendVerificationCode = async (req: Request, res: Response): Promise<void> => {
  res.status(410).json({
    error: 'Email OTP verification is retired. Authentication is handled exclusively via Google OAuth.',
    authMethod: 'GOOGLE_SSO',
  });
};

export const sendOtp = sendVerificationCode;

import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { generateToken, requireAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { validateEmailAddress } from '../utils/emailValidator.js';

const router = Router();

const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

const registerSchema = z
  .object({
    email: z.string().min(1, 'Email address is required'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .regex(passwordRegex, 'Password must contain at least one letter and one number'),
    confirmPassword: z.string().optional(),
    confirm_password: z.string().optional(),
    otp: z.string().optional(),
    verificationCode: z.string().optional(),
    telegramUsername: z.string().optional().nullable(),
    telegram_username: z.string().optional().nullable(),
  })
  .refine(
    (data) => {
      const code = data.otp || data.verificationCode;
      return Boolean(code && /^\d{6}$/.test(code.trim()));
    },
    {
      message: 'លេខកូដផ្ទៀងផ្ទាត់ ៦ ខ្ទង់ត្រូវបានទាមទារ (A 6-digit verification code is required)',
      path: ['otp'],
    }
  )
  .refine(
    (data) => {
      const confirm = data.confirmPassword || data.confirm_password;
      return !confirm || data.password === confirm;
    },
    {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }
  );

const loginSchema = z.object({
  email: z.string().min(1, 'Email address is required'),
  password: z.string().min(1, 'Password is required'),
});

// Cookie helper
const setAuthCookie = (res: Response, token: string) => {
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 24 * 60 * 60 * 1000, // 1 day
    path: '/',
  });
};

import { sendVerificationCode } from '../controllers/authController.js';

// POST /api/auth/send-otp (Standard endpoint)
router.post('/send-otp', sendVerificationCode);

// POST /api/auth/send-verification-code (Backward-compatible alias)
router.post('/send-verification-code', sendVerificationCode);

// POST /api/auth/register - User Registration with 6-Digit Email OTP Verification
router.post('/register', async (req, res: Response): Promise<void> => {
  try {
    const parseResult = registerSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { email, password, otp, verificationCode, telegramUsername, telegram_username } = parseResult.data;
    const submittedOtp = (otp || verificationCode || '').trim();
    const finalTelegram = telegramUsername || telegram_username;

    // 1. Strict RFC validation and disposable check
    const validation = validateEmailAddress(email);
    if (!validation.valid || !validation.normalizedEmail) {
      res.status(400).json({ error: validation.error || 'Invalid email address.' });
      return;
    }

    const normalizedEmail = validation.normalizedEmail;

    // 2. Check if email already registered in DB
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      res.status(400).json({ error: 'Email already exists. Please Sign In.' });
      return;
    }

    // 3. Check if OTP matches and has not expired in Database
    const verificationRecord = await prisma.emailVerification.findFirst({
      where: { email: normalizedEmail },
      orderBy: { createdAt: 'desc' },
    });

    if (!verificationRecord) {
      res.status(400).json({
        error: 'លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ',
      });
      return;
    }

    // Check expiration (5-minute expiry)
    if (new Date() > verificationRecord.expiresAt) {
      // Clean expired record
      await prisma.emailVerification.deleteMany({ where: { email: normalizedEmail } });
      res.status(400).json({
        error: 'លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ',
      });
      return;
    }

    // Check OTP match
    if (verificationRecord.otp !== submittedOtp) {
      res.status(400).json({
        error: 'លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ',
      });
      return;
    }

    // 4. Valid OTP: Delete OTP record(s)
    await prisma.emailVerification.deleteMany({ where: { email: normalizedEmail } });

    // 5. Hash password with bcrypt 12 rounds
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        balance: 0.0, // Default 0.00 balance
        role: 'user',
        apiKey: 'usr_' + uuidv4().replace(/-/g, ''),
        telegramUsername: finalTelegram ? finalTelegram.replace('@', '').trim() : null,
      },
      select: {
        id: true,
        email: true,
        balance: true,
        role: true,
        apiKey: true,
        telegramUsername: true,
        createdAt: true,
      },
    });

    const token = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role as 'user' | 'admin',
    });

    setAuthCookie(res, token);
    await logSystemAction(req, 'USER_REGISTER_PRODUCTION', user.id, { email: normalizedEmail });

    res.status(201).json({
      message: 'Account created and verified successfully.',
      token,
      user,
    });
  } catch (err: any) {
    console.error('[Register Error]', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

// POST /api/auth/login - Real User Login
router.post('/login', async (req, res: Response): Promise<void> => {
  try {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { email, password } = parseResult.data;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    const token = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role as 'user' | 'admin',
    });

    setAuthCookie(res, token);
    await logSystemAction(req, 'USER_LOGIN', user.id, { email: normalizedEmail });

    res.json({
      message: 'Login successful',
      token,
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
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

// POST /api/auth/logout - Session Termination
router.post('/logout', (req, res: Response): void => {
  res.clearCookie('token', { path: '/' });
  res.json({ message: 'Logged out successfully' });
});

// GET /api/auth/me - Global User Session Hydration
router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        balance: true,
        role: true,
        apiKey: true,
        telegramUsername: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({ error: 'User account not found' });
      return;
    }

    res.json({ user });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/api-key/regenerate
router.post('/api-key/regenerate', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const newApiKey = (req.user!.role === 'admin' ? 'adm_' : 'usr_') + uuidv4().replace(/-/g, '');
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { apiKey: newApiKey },
      select: { apiKey: true },
    });

    await logSystemAction(req, 'API_KEY_REGENERATE', req.user!.id);
    res.json({ message: 'API key successfully regenerated', apiKey: user.apiKey });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

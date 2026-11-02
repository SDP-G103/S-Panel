import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { generateToken } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { validateEmailWithMx } from '../utils/emailValidator.js';

// Enforce strong password complexity (min 8 chars, uppercase, lowercase, numbers)
const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

const sanitizeInput = (val?: string | null) => (val ? val.trim().replace(/[<>'"\\]/g, '') : undefined);

const registerSchema = z
  .object({
    email: z.string().min(1, 'Email address is required').trim(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .regex(
        strongPasswordRegex,
        'Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, and one number'
      ),
    confirmPassword: z.string().optional(),
    confirm_password: z.string().optional(),
    telegram: z.string().optional().nullable(),
    telegramUsername: z.string().optional().nullable(),
    telegram_username: z.string().optional().nullable(),
  })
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
  email: z.string().min(1, 'Email address is required').trim(),
  password: z.string().min(1, 'Password is required'),
});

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
 * Register a new user:
 * 1. Strictly ignores any client 'role' input and forces role = 'USER' at the database level.
 * 2. Enforces strong password complexity (min 8 chars, uppercase, lowercase, numbers) and hashes with bcrypt (rounds = 10).
 * 3. Disallows temporary / disposable emails and verifies real domain MX records via dns.promises.resolveMx.
 * 4. Checks duplicate email in DB.
 * 5. Generates secure 7-day JWT token.
 */
export const registerUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = registerSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { email, password, telegram, telegramUsername, telegram_username } = parseResult.data;
    const finalTelegramRaw = telegram || telegramUsername || telegram_username;
    const finalTelegram = sanitizeInput(finalTelegramRaw);

    // Strict validation: RFC syntax, typo detection, disposable blocker, and DNS MX resolution
    const validation = await validateEmailWithMx(email);
    if (!validation.valid || !validation.normalizedEmail) {
      res.status(400).json({ error: validation.error || 'Invalid email address.' });
      return;
    }

    const normalizedEmail = validation.normalizedEmail;

    // Check duplicate email
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      res.status(400).json({ error: 'Email already exists. Please Sign In.' });
      return;
    }

    // Hash password with bcrypt salt rounds = 10
    const passwordHash = await bcrypt.hash(password, 10);

    // Strictly force role = 'USER' at the database level; client inputs can NEVER set role
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        balance: 0.0,
        role: 'USER', // FORCED ROLE: Prevents privilege escalation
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
      role: user.role,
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
};

export const register = registerUser;

/**
 * Real User Login
 */
export const loginUser = async (req: Request, res: Response): Promise<void> => {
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
      role: user.role,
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
};

export const login = loginUser;

/**
 * Backward compatibility: sendVerificationCode (no longer required for registration)
 */
export const sendVerificationCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body || {};
    if (!email) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }

    const validation = await validateEmailWithMx(email);
    if (!validation.valid || !validation.normalizedEmail) {
      res.status(400).json({ error: validation.error || 'Invalid email address.' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Email verified. OTP verification is no longer required for registration.',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Server error' });
  }
};

export const sendOtp = sendVerificationCode;

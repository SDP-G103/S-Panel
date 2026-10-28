import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { generateToken } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { validateEmailAddress } from '../utils/emailValidator.js';
import { sendOtpEmail } from '../utils/mailer.js';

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

/**
 * Handle sending 6-digit OTP verification email
 */
export const sendVerificationCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body || {};
    if (!email) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }

    // 1. Strict RFC validation and disposable check
    const validation = validateEmailAddress(email);
    if (!validation.valid || !validation.normalizedEmail) {
      res.status(400).json({ error: validation.error || 'Invalid email address.' });
      return;
    }

    const normalizedEmail = validation.normalizedEmail;

    // 2. Check if email is already registered in User table
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      res.status(400).json({ error: 'Email already exists. Please Sign In instead.' });
      return;
    }

    // 3. Rate limit: maximum 1 OTP request per email per 60 seconds
    const latestVerification = await prisma.emailVerification.findFirst({
      where: { email: normalizedEmail },
      orderBy: { createdAt: 'desc' },
    });

    if (latestVerification) {
      const timeSinceLastOtp = Date.now() - latestVerification.createdAt.getTime();
      const COOLDOWN_MS = 60 * 1000; // 60 seconds
      if (timeSinceLastOtp < COOLDOWN_MS) {
        const remainingSeconds = Math.ceil((COOLDOWN_MS - timeSinceLastOtp) / 1000);
        res.status(429).json({
          error: `សូមរង់ចាំ ${remainingSeconds} វិនាទី មុននឹងស្នើសុំលេខកូដថ្មី (Please wait ${remainingSeconds}s before requesting a new code).`,
          remainingSeconds,
        });
        return;
      }
    }

    // 4. Generate a 6-digit random number
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5-minute expiry

    // 5. Save OTP to DB
    await prisma.emailVerification.deleteMany({ where: { email: normalizedEmail } });
    await prisma.emailVerification.create({
      data: {
        email: normalizedEmail,
        otp: otpCode,
        expiresAt,
      },
    });

    console.log(`[Email OTP] Generated code ${otpCode} for ${normalizedEmail} (expires in 5 minutes at ${expiresAt.toISOString()})`);

    // 6. Send real email via mailer utility
    const sent = await sendOtpEmail(normalizedEmail, otpCode);
    if (!sent) {
      res.status(500).json({ error: 'Failed to dispatch email. Please check server logs.' });
      return;
    }

    const responsePayload: Record<string, any> = {
      success: true,
      message: 'Verification code sent to your email (កូដផ្ទៀងផ្ទាត់ត្រូវបានផ្ញើរួចរាល់)',
      expiresInSeconds: 300,
      cooldownSeconds: 60,
    };

    // Return devCode only during local non-production development for rapid automated testing
    if (process.env.NODE_ENV !== 'production') {
      responsePayload.devCode = otpCode;
    }

    res.status(200).json(responsePayload);
  } catch (error: any) {
    console.error('Send Code Error:', error);
    res.status(500).json({ error: error.message || 'Server error' });
  }
};

/**
 * Handle user registration with 6-digit verification code
 */
export const registerUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = registerSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { email, password, otp, verificationCode, telegramUsername, telegram_username } = parseResult.data;
    const submittedOtp = (otp || verificationCode || '').trim();
    const finalTelegram = telegramUsername || telegram_username;

    const validation = validateEmailAddress(email);
    if (!validation.valid || !validation.normalizedEmail) {
      res.status(400).json({ error: validation.error || 'Invalid email address.' });
      return;
    }

    const normalizedEmail = validation.normalizedEmail;

    // Check duplicate
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      res.status(400).json({ error: 'Email already exists. Please Sign In.' });
      return;
    }

    // Verify OTP in Database
    const verificationRecord = await prisma.emailVerification.findFirst({
      where: { email: normalizedEmail },
      orderBy: { createdAt: 'desc' },
    });

    if (!verificationRecord) {
      res.status(400).json({ error: 'លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ' });
      return;
    }

    if (new Date() > verificationRecord.expiresAt) {
      await prisma.emailVerification.deleteMany({ where: { email: normalizedEmail } });
      res.status(400).json({ error: 'លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ' });
      return;
    }

    if (verificationRecord.otp !== submittedOtp) {
      res.status(400).json({ error: 'លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ' });
      return;
    }

    // Clean consumed OTP
    await prisma.emailVerification.deleteMany({ where: { email: normalizedEmail } });

    // Hash password with 12 rounds
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        balance: 0.0,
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

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000,
      path: '/',
    });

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

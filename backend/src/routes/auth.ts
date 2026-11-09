import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../db/prisma.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { registerUser, loginUser, sendVerificationCode, googleLogin } from '../controllers/authController.js';

const router = Router();

// POST /api/auth/register - Simplified user registration (No OTP required, with strict DNS MX validation)
router.post('/register', registerUser);

// POST /api/auth/login - User Login
router.post('/login', loginUser);

// POST /api/auth/google - Google OAuth 2.0 / One-Click Sign In
router.post('/google', googleLogin);

// Optional / backward-compatible endpoints
router.post('/send-otp', sendVerificationCode);
router.post('/send-verification-code', sendVerificationCode);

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
    const newApiKey = (req.user!.role?.toLowerCase() === 'admin' ? 'adm_' : 'usr_') + uuidv4().replace(/-/g, '');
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

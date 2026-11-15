import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import authRouter from './routes/auth.js';
import campaignsRouter from './routes/campaigns.js';
import walletRouter from './routes/wallet.js';
import adminRouter from './routes/admin.js';
import ticketsRouter from './routes/tickets.js';
import reportingRouter from './routes/reporting.js';
import prisma from './db/prisma.js';
import { verifyToken, requireAdmin } from './middleware/auth.js';

dotenv.config();

const app = express();

// Trust proxy for reverse proxies (Render, Vercel, Cloudflare, Nginx)
app.set('trust proxy', 1);

const isProduction = process.env.NODE_ENV === 'production';

// 1. Disable X-Powered-By Header to conceal server technology stack
app.disable('x-powered-by');

// 2. HTTP Security Headers (Helmet with strict Content-Security-Policy & Frame Protection)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https:'],
        frameAncestors: ["'none'"], // Disallow embedding in iframes (Anti-Clickjacking)
      },
    },
    frameguard: { action: 'deny' }, // X-Frame-Options: DENY
    noSniff: true, // X-Content-Type-Options: nosniff
    hidePoweredBy: true,
  })
);

// 3. Strict CORS Configuration: Allow ONLY verified production & local development origins
const verifiedOrigins = new Set([
  'https://s-panel-omega.vercel.app',
  'https://s-panel.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
]);

if (process.env.CORS_ORIGIN) {
  process.env.CORS_ORIGIN.split(',').forEach((url) => {
    const trimmed = url.trim();
    if (trimmed && trimmed !== '*') {
      verifiedOrigins.add(trimmed);
    }
  });
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow server-to-server or programmatic requests without Origin header (e.g. curl, webhooks)
      if (!origin) {
        return callback(null, true);
      }

      // Strictly allow verified origins; disallow wildcard '*'
      if (verifiedOrigins.has(origin) || (origin.endsWith('.vercel.app') && origin.includes('s-panel'))) {
        return callback(null, true);
      }

      return callback(new Error(`CORS Error: Origin ${origin} is not authorized.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  })
);

// Body Parsing Middlewares with strict payload size limits
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 4. Rate Limiting & Anti-Brute Force / DDoS Defenses
// Global API Limiter: Max 100 requests per 15 minutes per IP
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again after 15 minutes.' },
});
app.use('/api/', globalLimiter);

// Auth Limiter: Max 5 attempts per minute per IP to block brute-force cracking & bot account spam
export const authLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // max 5 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts from this IP. Please wait 1 minute before retrying.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/google', authLimiter);
app.use('/api/auth/send-verification-code', authLimiter);
app.use('/api/auth/send-otp', authLimiter);

// Payment / KHQR rate limiter to prevent invoice flooding & resource exhaustion
export const paymentQRLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: process.env.NODE_ENV === 'production' ? 10 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Payment invoice limit reached. Maximum 10 QR codes per 10 minutes.' },
});
app.use('/api/payments/khqr/generate', paymentQRLimiter);
app.use('/api/wallet/khqr/generate', paymentQRLimiter);

// 5. Secure Slip & Uploads Serving Hardening
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  },
  express.static(path.resolve(process.cwd(), 'uploads'), {
    dotfiles: 'ignore',
    etag: true,
    index: false,
  })
);

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'Project S-Panel Backend',
    version: '0.3.0',
    environment: isProduction ? 'production' : 'development',
    modules: ['CAMPAIGN-GROWTH-ENGINE', 'FB-REPORT'],
  });
});

// Primary REST Endpoints
app.use('/api/auth', authRouter);
app.use('/api/campaigns', campaignsRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/payments', walletRouter);
app.use('/api/deposit', walletRouter);
app.use('/api/deposits', walletRouter);
app.use('/api/user', walletRouter);

// ALL /api/admin/* endpoints strictly protected with verifyToken and requireAdmin
app.use('/api/admin', verifyToken, requireAdmin, adminRouter);

app.use('/api/tickets', ticketsRouter);
app.use('/api/reporting', reportingRouter);

// Centralized Express Error Handler
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const statusCode = err.status || err.statusCode || 500;
  console.error(`[Error] [${new Date().toISOString()}] ${req.method} ${req.url} - Status: ${statusCode}:`, err);

  if (isProduction) {
    res.status(statusCode).json({
      error: statusCode === 500 ? 'An unexpected error occurred. Please contact support.' : err.message || 'Request failed',
    });
  } else {
    res.status(statusCode).json({
      error: err.message || 'Server error',
      stack: err.stack,
    });
  }
});

export default app;

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import authRouter from './routes/auth.js';
import campaignsRouter from './routes/campaigns.js';
import servicesRouter from './routes/services.js';
import ordersRouter from './routes/orders.js';
import walletRouter from './routes/wallet.js';
import adminRouter from './routes/admin.js';
import ticketsRouter from './routes/tickets.js';
import reportingRouter from './routes/reporting.js';
import prisma from './db/prisma.js';
import { orderQueueDispatcher } from './workers/dispatcher.js';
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
    version: '1.0.0',
    environment: isProduction ? 'production' : 'development',
    modules: ['SMM-CORE', 'FB-REPORT'],
  });
});

// Primary REST Endpoints
app.use('/api/auth', authRouter);
app.use('/api/campaigns', campaignsRouter);
app.use('/api/services', servicesRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/payments', walletRouter);
app.use('/api/deposit', walletRouter);
app.use('/api/deposits', walletRouter);
app.use('/api/user', walletRouter);

// ALL /api/admin/* endpoints strictly protected with verifyToken and requireAdmin
app.use('/api/admin', verifyToken, requireAdmin, adminRouter);

app.use('/api/tickets', ticketsRouter);
app.use('/api/reporting', reportingRouter);

/**
 * Standard SMM API v2 Public Gateway (/api/v2)
 */
app.post('/api/v2', async (req, res): Promise<void> => {
  try {
    const { key, action } = req.body;

    if (!key) {
      res.status(400).json({ error: 'Missing API key' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { apiKey: String(key) } });
    if (!user) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    if (action === 'balance') {
      res.json({ balance: user.balance.toFixed(4), currency: 'USD' });
      return;
    }

    if (action === 'services') {
      const services = await prisma.service.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          category: true,
          ratePer1k: true,
          minQuantity: true,
          maxQuantity: true,
        },
      });

      const formatted = services.map((s) => ({
        service: s.id,
        name: s.name,
        type: 'Default',
        category: s.category,
        rate: s.ratePer1k.toFixed(4),
        min: String(s.minQuantity),
        max: String(s.maxQuantity),
      }));

      res.json(formatted);
      return;
    }

    if (action === 'add') {
      const { service: serviceId, link, quantity } = req.body;
      const qty = parseInt(quantity, 10);

      if (isNaN(qty) || qty <= 0) {
        res.status(400).json({ error: 'Quantity must be a positive integer.' });
        return;
      }

      const service = await prisma.service.findUnique({
        where: { id: String(serviceId) },
        include: { provider: true },
      });

      if (!service || !service.isActive) {
        res.status(400).json({ error: 'Service not found or inactive' });
        return;
      }

      if (qty < service.minQuantity || qty > service.maxQuantity) {
        res.status(400).json({ error: `Quantity must be between ${service.minQuantity} and ${service.maxQuantity}` });
        return;
      }

      const charge = parseFloat(((service.ratePer1k / 1000) * qty).toFixed(4));
      const cost = parseFloat(((service.costPer1k / 1000) * qty).toFixed(4));

      if (user.balance < charge) {
        res.status(400).json({ error: 'Insufficient funds' });
        return;
      }

      // Atomic transaction
      const order = await prisma.$transaction(async (tx) => {
        const u = await tx.user.findUnique({ where: { id: user.id } });
        if (!u || u.balance < charge) {
          throw new Error('Insufficient funds.');
        }

        await tx.user.update({
          where: { id: user.id },
          data: { balance: { decrement: charge } },
        });

        return tx.order.create({
          data: {
            userId: user.id,
            serviceId: service.id,
            link: String(link).trim().replace(/[<>'"\\]/g, ''),
            quantity: qty,
            charge,
            cost,
            remains: qty,
            status: 'Pending',
          },
        });
      });

      orderQueueDispatcher.dispatch(order.id);
      res.json({ order: order.id });
      return;
    }

    if (action === 'status') {
      const { order: orderId } = req.body;
      const order = await prisma.order.findFirst({
        where: {
          id: String(orderId),
          userId: user.id,
        },
      });

      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      res.json({
        charge: order.charge.toFixed(4),
        start_count: String(order.startCount),
        status: order.status,
        remains: String(order.remains),
        currency: 'USD',
      });
      return;
    }

    res.status(400).json({ error: 'Invalid action requested' });
  } catch (err: any) {
    res.status(500).json({ error: isProduction ? 'Internal server error' : err.message });
  }
});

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

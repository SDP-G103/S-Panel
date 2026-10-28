import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import authRouter from './routes/auth.js';
import servicesRouter from './routes/services.js';
import ordersRouter from './routes/orders.js';
import walletRouter from './routes/wallet.js';
import adminRouter from './routes/admin.js';
import ticketsRouter from './routes/tickets.js';
import reportingRouter from './routes/reporting.js';
import japRouter from './routes/japRoutes.js';
import smmRouter from './routes/smmRoutes.js';
import prisma from './db/prisma.js';
import { initBackgroundWorkers, orderQueueDispatcher } from './workers/dispatcher.js';
import initOrderSyncJob from './jobs/orderSyncJob.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;
const isProduction = process.env.NODE_ENV === 'production';

// 1. HTTP Security Headers (Helmet with Strict CSP & Anti-Clickjacking)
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
        frameAncestors: ["'none'"], // Disallow embedding in iframes
      },
    },
    frameguard: { action: 'deny' }, // X-Frame-Options: DENY
    noSniff: true, // X-Content-Type-Options: nosniff
    hidePoweredBy: true,
  })
);

// 2. Strict CORS & Environment Isolation
const defaultOrigins = ['https://s-panel-omega.vercel.app', 'http://localhost:3000', 'http://localhost:5173'];
const configuredOrigins = process.env.CORS_ORIGIN
  ? [...new Set([...process.env.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/+$/, '')), ...defaultOrigins])]
  : defaultOrigins;

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, internal jobs)
      if (!origin) return callback(null, true);

      if (isProduction) {
        // In production, reject wildcards and strictly match whitelist
        if (configuredOrigins.length > 0 && configuredOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked: Origin ${origin} is not allowed by CORS_ORIGIN.`));
      }

      // Non-production: allow localhost and common dev ports
      return callback(null, true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  })
);

// Body Parsing Middlewares with strict size limits
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 3. Advanced Rate Limiting & DoS Protection
// Global rate limiter across all /api/ routes
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again after 15 minutes.' },
});
app.use('/api/', globalLimiter);

// Auth rate limiter on /api/auth/ to prevent brute-force attacks
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 10 : 100, // Strict 10 in prod, 100 in dev test
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes before retrying.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/send-verification-code', authLimiter);
app.use('/api/auth/send-otp', authLimiter);

// Payment / KHQR rate limiter to prevent invoice flooding & resource exhaustion
const paymentQRLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: process.env.NODE_ENV === 'production' ? 10 : 100, // Strict 10 in prod, 100 in dev test
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Payment invoice limit reached. Maximum 10 QR codes per 10 minutes.' },
});
app.use('/api/payments/khqr/generate', paymentQRLimiter);
app.use('/api/wallet/khqr/generate', paymentQRLimiter);

// 4. Secure Slip & Uploads Serving Hardening
// Serve static uploads with nosniff, frame denial, and script execution prevention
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
app.use('/api/services', servicesRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/payments', walletRouter);
app.use('/api/user', walletRouter);
app.use('/api/admin', adminRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/reporting', reportingRouter);
app.use('/api/smm', smmRouter);
app.use('/api/smmspeed', smmRouter);
app.use('/api/jap', japRouter);

/**
 * Standard SMM API v2 Public Gateway (/api/v2)
 * Allows external resellers and automated scripts to call standard SMM API commands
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

    // Action: balance
    if (action === 'balance') {
      res.json({ balance: user.balance.toFixed(4), currency: 'USD' });
      return;
    }

    // Action: services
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

    // Action: add
    if (action === 'add') {
      const { service: serviceId, link, quantity } = req.body;
      const qty = parseInt(quantity, 10);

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
            link: String(link),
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

    // Action: status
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

// Centralized Express Error Handler (Conceals internal stacks and DB details in production)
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

app.listen(PORT, () => {
  console.log(`[Project S-Panel] Backend server listening at http://localhost:${PORT}`);
  initBackgroundWorkers();
  initOrderSyncJob();
});

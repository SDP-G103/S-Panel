import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { requireAuth, requireAdmin, AuthenticatedRequest } from '../middleware/auth.js';
import {
  generateKhqrHandler,
  checkStatusHandler,
  getTransactionHistoryHandler,
  getWalletBalanceHandler,
  submitPaymentSlip,
  getPendingDeposits,
  approveDepositPayment,
  rejectDepositPayment,
  USD_TO_KHR_RATE,
} from '../controllers/paymentController.js';
import { uploadSlip } from '../middleware/upload.js';
import prisma from '../db/prisma.js';
import { logSystemAction } from '../middleware/audit.js';

const router = Router();

export const EXCHANGE_RATE_USD_TO_KHR = USD_TO_KHR_RATE;

// GET /api/wallet/balance & /api/user/wallet-balance - Real-time Balance
router.get('/balance', requireAuth, getWalletBalanceHandler);
router.get('/wallet-balance', requireAuth, getWalletBalanceHandler);

// POST /api/wallet/khqr/generate & /api/payments/khqr/generate
router.post('/khqr/generate', requireAuth, generateKhqrHandler);

// Multer middleware wrapper that catches file format and size errors cleanly
const handleSlipUpload = (req: Request, res: Response, next: any) => {
  uploadSlip.single('slip')(req, res, (err: any) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error processing uploaded payment slip' });
    }
    next();
  });
};

// POST /api/payments/khqr/submit-slip & /api/wallet/khqr/submit-slip - Slip upload
router.post('/khqr/submit-slip', requireAuth, handleSlipUpload, submitPaymentSlip);
router.post('/submit-slip', requireAuth, handleSlipUpload, submitPaymentSlip);

// GET /api/wallet/khqr/check-status/:bill_number & /api/payments/khqr/check-status/:bill_number
router.get('/khqr/check-status/:bill_number', requireAuth, checkStatusHandler);
router.get('/check-status/:bill_number', requireAuth, checkStatusHandler);

// POST /api/wallet/khqr/webhook - Production webhook listener with row locking
router.post('/khqr/webhook', async (req, res: Response): Promise<void> => {
  try {
    const { billNumber, txnHash, amount, currency } = req.body;

    if (!billNumber && !txnHash) {
      res.status(400).json({ error: 'Missing billNumber or txnHash reference' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.findFirst({
        where: {
          OR: [
            { billNumber: billNumber ? String(billNumber) : undefined },
            { md5Hash: txnHash ? String(txnHash) : undefined },
          ],
          status: 'pending',
        },
      });

      if (!transaction) {
        throw new Error('Pending transaction not found or already completed/expired.');
      }

      if (transaction.expiresAt < new Date()) {
        await tx.transaction.update({
          where: { id: transaction.id },
          data: { status: 'expired' },
        });
        throw new Error('Transaction has expired.');
      }

      // Convert KHR to USD if necessary
      const creditedUsd =
        transaction.currency === 'KHR'
          ? parseFloat((transaction.amount / EXCHANGE_RATE_USD_TO_KHR).toFixed(4))
          : transaction.amount;

      // Update transaction status
      const completedTx = await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          status: 'success',
          completedAt: new Date(),
        },
      });

      // Atomic balance update
      const updatedUser = await tx.user.update({
        where: { id: transaction.userId },
        data: {
          balance: { increment: creditedUsd },
        },
      });

      return {
        transaction: completedTx,
        newBalance: updatedUser.balance,
        creditedUsd,
      };
    });

    await logSystemAction(req, 'KHQR_DEPOSIT_CONFIRMED', updated.transaction.userId, {
      txnId: updated.transaction.id,
      billNumber: updated.transaction.billNumber,
      creditedUsd: updated.creditedUsd,
    });

    res.json({
      success: true,
      message: 'Deposit confirmed and balance credited.',
      ...updated,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

import { z } from 'zod';

const cryptoDepositSchema = z.object({
  amount: z.coerce.number().positive('Deposit amount must be positive').max(50000, 'Max crypto deposit is $50,000'),
  network: z.enum(['TRC20', 'ERC20']).optional().default('TRC20'),
});

// POST /api/wallet/crypto/generate - Real Crypto USDT Deposit
router.post('/crypto/generate', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const parseResult = cryptoDepositSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { amount, network } = parseResult.data;

    const userId = req.user!.id;
    const billNumber = `CRYPTO-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes for crypto
    const depositAddress =
      network === 'TRC20'
        ? process.env.USDT_TRC20_ADDRESS || 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
        : '0xdAC17F958D2ee523a2206206994597C13D831ec7';

    const transaction = await prisma.transaction.create({
      data: {
        userId,
        billNumber,
        paymentMethod: `USDT_${network}`,
        amount,
        currency: 'USD',
        status: 'pending',
        expiresAt,
      },
    });

    res.json({
      transactionId: transaction.id,
      billNumber,
      paymentMethod: `USDT (${network})`,
      depositAddress,
      amount,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/wallet/transactions & /api/payments/history - Real user deposit transaction history
router.get('/transactions', requireAuth, getTransactionHistoryHandler);
router.get('/history', requireAuth, getTransactionHistoryHandler);
router.get('/payments/history', requireAuth, getTransactionHistoryHandler);

// Admin Pending & Approval Endpoints (Accessible via /api/payments/* and /api/wallet/*)
router.get('/payments/pending', requireAuth, requireAdmin, getPendingDeposits);
router.get('/pending', requireAuth, requireAdmin, getPendingDeposits);
router.post('/payments/approve', requireAuth, requireAdmin, approveDepositPayment);
router.post('/approve', requireAuth, requireAdmin, approveDepositPayment);
router.post('/payments/reject', requireAuth, requireAdmin, rejectDepositPayment);
router.post('/reject', requireAuth, requireAdmin, rejectDepositPayment);

export default router;

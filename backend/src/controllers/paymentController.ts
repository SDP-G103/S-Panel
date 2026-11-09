import { Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { generateAcledaDynamicQR } from '../services/khqrService.js';
import { sendDepositAlert } from '../services/telegramService.js';
import { logSystemAction } from '../middleware/audit.js';

export const USD_TO_KHR_RATE = 4100;

const depositSchema = z.object({
  amount: z.coerce.number().positive('ចំនួនទឹកប្រាក់ត្រូវតែជាលេខវិជ្ជមាន (Deposit amount must be positive)').max(10000, 'ចំនួនទឹកប្រាក់អតិបរមាក្នុងមួយលើកគឺ $10,000'),
  currency: z.enum(['USD', 'KHR']).optional().default('USD'),
});

/**
 * POST /api/payments/khqr/generate
 * Creates dynamic ACLEDA KHQR with 3-minute expiration.
 * Reuses existing active pending bill within 5 minutes to prevent duplicate bill creation.
 */
export const createDepositQR = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const parseResult = depositSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { amount: parsedAmount, currency: cur } = parseResult.data;

    // Check if an active pending transaction already exists within the last 5 minutes for this user and amount
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const existingPending = await prisma.transaction.findFirst({
      where: {
        userId,
        status: 'pending',
        amount: parsedAmount,
        currency: cur,
        createdAt: { gte: fiveMinutesAgo },
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    let billNumber: string;
    let expiresAt: Date;
    let qrData: any;

    if (existingPending) {
      // Reuse existing active pending bill instead of generating duplicate bills in the database
      billNumber = existingPending.billNumber;
      expiresAt = existingPending.expiresAt;

      qrData = await generateAcledaDynamicQR({
        amount: parsedAmount,
        billNumber,
        currency: cur,
      });
    } else {
      // Generate unique bill number (format: BILL-${Date.now()}-${randomBytes})
      const randomHex = crypto.randomBytes(2).toString('hex').toUpperCase();
      billNumber = `BILL-${Date.now()}-${randomHex}`;

      // Call ACLEDA Dynamic QR Generator with 85587236766@aclb
      qrData = await generateAcledaDynamicQR({
        amount: parsedAmount,
        billNumber,
        currency: cur,
      });

      expiresAt = new Date(qrData.expires_at);

      // Save pending transaction with 3-minute expiration
      const transaction = await prisma.transaction.create({
        data: {
          userId,
          billNumber,
          paymentMethod: 'KHQR',
          amount: parsedAmount,
          currency: cur,
          md5Hash: qrData.md5,
          status: 'pending',
          expiresAt,
        },
      });

      await logSystemAction(req, 'KHQR_DEPOSIT_INITIATED', userId, {
        txnId: transaction.id,
        billNumber,
        amount: parsedAmount,
        currency: cur,
        expiresAt: expiresAt.toISOString(),
        merchantName: qrData.merchant_name,
        accountId: qrData.account_id,
      });
    }

    res.status(200).json({
      success: true,
      data: {
        ...qrData,
        expires_at: expiresAt.toISOString(),
      },
      // Root-level fields for multi-consumer compatibility
      raw_qr: qrData.raw_qr,
      qr_string: qrData.qr_string,
      qrString: qrData.qr_string,
      qr_image: qrData.qr_image,
      qrImage: qrData.qr_image,
      md5: qrData.md5,
      md5Hash: qrData.md5,
      bill_number: billNumber,
      billNumber: billNumber,
      amount: parsedAmount,
      currency: cur,
      merchant_name: qrData.merchant_name,
      account_id: qrData.account_id,
      standee_image: qrData.standee_image || '/images/acleda_khqr_panha.jpg',
      standeeImage: qrData.standee_image || '/images/acleda_khqr_panha.jpg',
      expires_at: expiresAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err: any) {
    console.error('Error generating deposit QR:', err);
    res.status(500).json({ error: err.message || 'Server error generating KHQR' });
  }
};

// Alias
export const generateKhqrHandler = createDepositQR;

/**
 * GET /api/payments/khqr/check-status/:bill_number
 * Checks transaction status in DB with 4.5s race timeout protection against Render backend 504 timeouts.
 * If 3 minutes passed and still pending, updates to expired.
 */
export const checkPaymentStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { bill_number } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!bill_number) {
      res.status(400).json({ error: 'Bill number is required' });
      return;
    }

    // Execute query with 4.5-second timeout guard to ensure Render backend never times out
    const queryPromise = (async () => {
      const transaction = await prisma.transaction.findFirst({
        where: {
          billNumber: String(bill_number),
          userId,
        },
      });

      if (!transaction) {
        return { notFound: true };
      }

      const now = new Date();

      // Auto-expire transaction if 3 minutes passed and still pending, but ONLY if no slip was uploaded
      if (transaction.status === 'pending' && !transaction.slipUrl && now > transaction.expiresAt) {
        await prisma.transaction.update({
          where: { id: transaction.id },
          data: { status: 'expired' },
        });

        return {
          status: 'expired',
          bill_number: transaction.billNumber,
          billNumber: transaction.billNumber,
        };
      }

      if (transaction.status === 'success') {
        return {
          status: 'success',
          bill_number: transaction.billNumber,
          billNumber: transaction.billNumber,
          amount: transaction.amount,
          currency: transaction.currency,
          completed_at: transaction.completedAt,
        };
      }

      const remainingSeconds = Math.max(0, Math.floor((transaction.expiresAt.getTime() - now.getTime()) / 1000));

      return {
        status: transaction.status,
        bill_number: transaction.billNumber,
        billNumber: transaction.billNumber,
        remainingSeconds,
      };
    })();

    const timeoutPromise = new Promise<{ timeout: true }>((resolve) =>
      setTimeout(() => resolve({ timeout: true }), 4500)
    );

    const result = await Promise.race([queryPromise, timeoutPromise]);

    if ('timeout' in result) {
      // In case of database / network latency, respond HTTP 200 with pending status so client polling stays silent
      res.status(200).json({
        status: 'pending',
        bill_number,
        billNumber: bill_number,
        notice: 'Verifying transaction status in background',
      });
      return;
    }

    if ('notFound' in result) {
      res.status(404).json({ error: 'រកមិនឃើញវិក្កយបត្រនេះទេ' });
      return;
    }

    res.status(200).json(result);
  } catch (err: any) {
    console.error('Error checking status:', err);
    // Respond with 200 pending to prevent polling crash loops on unexpected backend hiccups
    res.status(200).json({
      status: 'pending',
      error: 'Temporary error checking status. Will retry automatically.',
    });
  }
};

// Alias
export const checkStatusHandler = checkPaymentStatus;

/**
 * GET /api/payments/history & /api/user/transactions
 * Returns user deposit transactions ordered by createdAt DESC (no mock data)
 */
export const getTransactionHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const transactions = await prisma.transaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        billNumber: true,
        amount: true,
        currency: true,
        paymentMethod: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        completedAt: true,
      },
    });

    res.status(200).json({
      success: true,
      transactions,
    });
  } catch (err: any) {
    console.error('Error retrieving history:', err);
    res.status(500).json({ error: 'Server error retrieving history' });
  }
};

// Alias
export const getTransactionHistoryHandler = getTransactionHistory;

/**
 * GET /api/user/wallet-balance & /api/wallet/balance
 * Returns live user balance from DB
 */
export const getWalletBalanceHandler = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { balance: true },
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const balanceUSD = user.balance;
    const balanceKHR = Math.round(balanceUSD * USD_TO_KHR_RATE);

    res.status(200).json({
      success: true,
      balance: balanceUSD,
      balanceUSD,
      balanceKHR,
      exchangeRate: USD_TO_KHR_RATE,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * POST /api/payments/khqr/submit-slip
 * Accepts multipart/form-data: bill_number and slip image
 * Encapsulated in try/catch with clean error reporting to prevent unhandled 500 crashes.
 */
export const submitPaymentSlip = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    const userEmail = req.user?.email || 'user@s-panel.com';
    const billNumber = req.body?.bill_number || req.body?.billNumber;

    if (!userId) {
      res.status(401).json({ error: 'User must be authenticated to submit a payment slip' });
      return;
    }

    if (!billNumber) {
      res.status(400).json({ error: 'សូមបញ្ជាក់លេខវិក្កយបត្រ (Bill number is required)' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'សូមជ្រើសរើសរូបភាពវិក្កយបត្រ (Slip image is required)' });
      return;
    }

    let transaction;
    try {
      transaction = await prisma.transaction.findFirst({
        where: {
          billNumber: String(billNumber),
          userId,
        },
      });
    } catch (dbFindErr: any) {
      console.error('[Slip Upload] Database lookup error:', dbFindErr?.message);
      res.status(500).json({ error: 'Database error retrieving transaction' });
      return;
    }

    if (!transaction) {
      res.status(404).json({ error: 'រកមិនឃើញវិក្កយបត្រនេះទេ (Transaction not found)' });
      return;
    }

    if (transaction.status === 'success') {
      res.status(400).json({ error: 'ប្រតិបត្តិការនេះត្រូវបានអនុម័តរួចរាល់ហើយ (Transaction already approved)' });
      return;
    }

    const slipUrl = `/uploads/slips/${req.file.filename}`;

    let updatedTx;
    try {
      updatedTx = await prisma.transaction.update({
        where: { id: transaction.id },
        data: {
          slipUrl,
          status: 'pending', // Ensure status is pending for admin review queue
        },
      });
    } catch (dbUpdateErr: any) {
      console.error('[Slip Upload] Database update error:', dbUpdateErr?.message);
      res.status(500).json({ error: 'Failed to update transaction with payment slip' });
      return;
    }

    try {
      await logSystemAction(req, 'PAYMENT_SLIP_SUBMITTED', userId, {
        billNumber: transaction.billNumber,
        amount: transaction.amount,
        currency: transaction.currency,
        slipUrl,
      });
    } catch (auditErr) {
      console.warn('[Slip Upload] Audit log error:', auditErr);
    }

    // Dispatch Telegram alert asynchronously to admin (non-blocking)
    if (req.file?.path) {
      sendDepositAlert({
        billNumber: transaction.billNumber,
        amount: transaction.amount,
        currency: transaction.currency,
        userEmail,
        slipPath: req.file.path,
      }).catch((err) => console.error('[Telegram] Dispatch error:', err));
    }

    res.status(200).json({
      success: true,
      message: 'វិក្កយបត្រត្រូវបានបញ្ជូនរួចរាល់ សូមរង់ចាំការពិនិត្យ',
      slip_url: slipUrl,
      transaction: updatedTx,
    });
  } catch (err: any) {
    console.error('Error submitting payment slip:', err);
    res.status(500).json({ error: err.message || 'Server error submitting payment slip' });
  }
};

/**
 * POST /api/admin/payments/approve
 * Requires admin role. Atomically credits user balance and marks transaction as success.
 */
export const approveDepositPayment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const adminId = req.user!.id;
    const { bill_number, billNumber, note } = req.body || {};
    const idParam = req.params?.id;
    const targetBill = idParam || bill_number || billNumber;

    if (!targetBill) {
      res.status(400).json({ error: 'Missing bill_number or deposit ID parameter' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.findFirst({
        where: {
          OR: [
            { id: String(targetBill) },
            { billNumber: String(targetBill) },
          ],
        },
        include: { user: true },
      });

      if (!transaction) {
        throw new Error('Transaction not found');
      }

      if (transaction.status === 'success') {
        throw new Error('Transaction has already been approved and credited.');
      }

      const creditedUsd =
        transaction.currency === 'KHR'
          ? parseFloat((transaction.amount / USD_TO_KHR_RATE).toFixed(4))
          : transaction.amount;

      // Update transaction
      const updatedTx = await tx.transaction.update({
        where: { id: transaction.id },
        data: {
          status: 'success',
          approvedBy: adminId,
          approvedAt: new Date(),
          completedAt: new Date(),
          reviewerNote: note || 'Approved by Admin',
        },
      });

      // Credit user balance
      const updatedUser = await tx.user.update({
        where: { id: transaction.userId },
        data: {
          balance: { increment: creditedUsd },
        },
      });

      return { updatedTx, updatedUser, creditedUsd };
    });

    await logSystemAction(req, 'ADMIN_PAYMENT_APPROVED', adminId, {
      billNumber: targetBill,
      creditedUsd: result.creditedUsd,
      newBalance: result.updatedUser.balance,
      note,
    });

    res.status(200).json({
      success: true,
      message: 'អនុម័តជោគជ័យ សមតុល្យត្រូវបានបញ្ចូល',
      transaction: result.updatedTx,
      new_balance: result.updatedUser.balance,
    });
  } catch (err: any) {
    console.error('Error approving deposit:', err);
    res.status(400).json({ error: err.message || 'Failed to approve deposit' });
  }
};

/**
 * POST /api/admin/payments/reject
 * Admin rejects pending transaction with reason
 */
export const rejectDepositPayment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const adminId = req.user!.id;
    const { bill_number, billNumber, reason } = req.body || {};
    const idParam = req.params?.id;
    const targetBill = idParam || bill_number || billNumber;

    if (!targetBill) {
      res.status(400).json({ error: 'Missing bill_number or transaction ID parameter' });
      return;
    }

    const transaction = await prisma.transaction.findFirst({
      where: {
        OR: [
          { id: String(targetBill) },
          { billNumber: String(targetBill) },
        ],
      },
    });

    if (!transaction) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }

    if (transaction.status === 'success') {
      res.status(400).json({ error: 'Cannot reject an already successful deposit' });
      return;
    }

    const updatedTx = await prisma.transaction.update({
      where: { id: transaction.id },
      data: {
        status: 'failed',
        reviewerNote: reason || 'Rejected by Admin',
      },
    });

    await logSystemAction(req, 'ADMIN_PAYMENT_REJECTED', adminId, {
      billNumber: transaction.billNumber,
      reason,
    });

    res.status(200).json({
      success: true,
      message: 'បានបដិសេធសំណើ',
      transaction: updatedTx,
    });
  } catch (err: any) {
    console.error('Error rejecting deposit:', err);
    res.status(500).json({ error: err.message || 'Failed to reject deposit' });
  }
};

/**
 * GET /api/admin/payments/pending or GET /api/admin/deposits
 * Returns pending deposits or all transactions for admin approval queue
 */
export const getPendingDeposits = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const statusParam = req.query.status as string | undefined;
    const showAll = req.query.all === 'true' || statusParam === 'all';
    
    let whereClause: any;
    if (statusParam && statusParam !== 'all') {
      whereClause = { status: statusParam };
    } else if (showAll) {
      whereClause = {};
    } else {
      whereClause = {
        OR: [
          { status: 'pending' },
          { slipUrl: { not: null }, status: { in: ['pending', 'expired'] } },
        ],
      };
    }

    const deposits = await prisma.transaction.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            telegramUsername: true,
            balance: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      pending_deposits: deposits,
      deposits,
      count: deposits.length,
    });
  } catch (err: any) {
    console.error('Error fetching pending deposits:', err);
    res.status(500).json({ error: err.message || 'Server error fetching pending deposits' });
  }
};

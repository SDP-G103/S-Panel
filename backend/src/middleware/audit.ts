import { Request } from 'express';
import prisma from '../db/prisma.js';

export async function logSystemAction(
  req: Request,
  action: string,
  userId?: string | null,
  payload?: any
): Promise<void> {
  try {
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    // Mask sensitive keys from payload if present
    const sanitizedPayload = payload ? { ...payload } : {};
    if (sanitizedPayload.password) sanitizedPayload.password = '[REDACTED]';
    if (sanitizedPayload.apiKey) sanitizedPayload.apiKey = '[REDACTED]';

    await prisma.systemLog.create({
      data: {
        userId: userId || null,
        action,
        ipAddress: typeof ipAddress === 'string' ? ipAddress.split(',')[0].trim() : 'unknown',
        userAgent: userAgent.substring(0, 255),
        payload: JSON.stringify(sanitizedPayload),
      },
    });
  } catch (err: any) {
    console.error('[Audit Logger] Failed to record system log:', err.message);
  }
}

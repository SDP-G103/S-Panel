import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

const ticketSchema = z.object({
  subject: z.string().min(3),
  message: z.string().min(5),
});

// GET /api/tickets - List user tickets (or all for admin)
router.get('/', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const isAdmin = req.user!.role === 'admin';
    const tickets = await prisma.ticket.findMany({
      where: isAdmin ? {} : { userId: req.user!.id },
      include: {
        user: { select: { email: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({ tickets });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/tickets - Create new ticket
router.post('/', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { subject, message } = ticketSchema.parse(req.body);
    const ticket = await prisma.ticket.create({
      data: {
        userId: req.user!.id,
        subject,
        messages: {
          create: {
            sender: req.user!.role,
            message,
          },
        },
      },
      include: { messages: true },
    });

    res.status(201).json({ message: 'Ticket opened successfully', ticket });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/tickets/:id/reply - Reply to a ticket
router.post('/:id/reply', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { message } = z.object({ message: z.string().min(1) }).parse(req.body);

    const ticket = await prisma.ticket.findUnique({ where: { id } });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    if (req.user!.role !== 'admin' && ticket.userId !== req.user!.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const reply = await prisma.ticketMessage.create({
      data: {
        ticketId: id,
        sender: req.user!.role,
        message,
      },
    });

    await prisma.ticket.update({
      where: { id },
      data: {
        status: req.user!.role === 'admin' ? 'Answered' : 'Open',
        updatedAt: new Date(),
      },
    });

    res.status(201).json({ message: 'Reply added', reply });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;

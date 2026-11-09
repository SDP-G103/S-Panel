import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createCampaign,
  getUserCampaigns,
  getCampaignById,
} from '../controllers/campaign.controller.js';

const router = Router();

// All campaign routes strictly require authentication
router.use(requireAuth);

// POST /api/campaigns/create & POST /api/campaigns
router.post('/create', createCampaign);
router.post('/', createCampaign);

// GET /api/campaigns
router.get('/', getUserCampaigns);

// GET /api/campaigns/:id
router.get('/:id', getCampaignById);

export default router;

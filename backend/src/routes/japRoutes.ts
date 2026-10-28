import { Router } from 'express';
import {
  handlePlaceSmmOrder,
  handleGetSmmServices,
  handleGetSmmOrderStatus,
  handleGetSmmBalance,
} from '../controllers/japController.js';

const router = Router();

/**
 * @route   POST /api/smm/order
 * @desc    Validate request, check user balance, place order to JAP, deduct balance and save order
 */
router.post('/order', handlePlaceSmmOrder);

/**
 * @route   GET /api/smm/services
 * @desc    Fetch and return service list from JustAnotherPanel
 */
router.get('/services', handleGetSmmServices);

/**
 * @route   GET /api/smm/order-status/:orderId
 * @desc    Fetch live status of an order from JustAnotherPanel
 */
router.get('/order-status/:orderId', handleGetSmmOrderStatus);

/**
 * @route   GET /api/smm/balance
 * @desc    Fetch current JustAnotherPanel account balance
 */
router.get('/balance', handleGetSmmBalance);

export default router;

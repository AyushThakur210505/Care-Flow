import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { createSupportRequest } from '../controllers/supportController.js';

const router = express.Router();
router.post('/', protect, createSupportRequest);

export default router;

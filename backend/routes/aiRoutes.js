import express from 'express';
import { consultAi } from '../controllers/aiController.js';

const router = express.Router();

// Public / Patient accessible triage route
router.post('/triage', consultAi);

export default router;

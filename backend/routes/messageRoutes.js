import express from 'express';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  listConversations,
  listContacts,
  listMessages,
  sendMessage,
  unreadCount,
  markAsRead,
} from '../controllers/messageController.js';

const router = express.Router();
router.use(protect, authorizeRoles('patient', 'doctor'));

router.get('/conversations', listConversations);
router.get('/unread-count', unreadCount);
router.get('/contacts', listContacts);
router.get('/:participantId', listMessages);
router.post('/:participantId', sendMessage);
router.patch('/:participantId/read', markAsRead);

export default router;


import express from 'express';
import {
  createReview,
  getDoctorReviews,
  getReviewableConsultations,
  getMyReviews,
} from '../controllers/reviewController.js';
import { getDoctorRatingSummary } from '../controllers/recordsController.js';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/', protect, authorizeRoles('patient'), createReview);
router.get('/reviewable', protect, authorizeRoles('patient'), getReviewableConsultations);
router.get('/my-reviews', protect, authorizeRoles('doctor'), getMyReviews);
router.get('/my-rating', protect, authorizeRoles('doctor'), getDoctorRatingSummary);
router.get('/doctor/:doctorId', getDoctorReviews);

export default router;

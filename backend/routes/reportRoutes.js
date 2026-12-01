import express from 'express';
import multer from 'multer';
import {
  uploadMedicalReport,
  getMyReports,
  getReport,
  reanalyzeReport,
  deleteReport,
} from '../controllers/reportController.js';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

// Memory storage so the same buffer can be used for AI analysis and storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB per report
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'application/pdf', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WebP and PDF report files are allowed.'));
    }
  },
});

router.use(protect);

router.post('/', authorizeRoles('patient'), upload.single('reportFile'), uploadMedicalReport);
router.get('/', authorizeRoles('patient'), getMyReports);
router.get('/:id', getReport);
router.post('/:id/analyze', authorizeRoles('patient'), reanalyzeReport);
router.delete('/:id', authorizeRoles('patient'), deleteReport);

export default router;

import express from 'express';
import {
  getPatientHealthRecord,
  getPatientRecordForDoctor,
} from '../controllers/recordsController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

// Doctor must ask for a specific patient's record
router.get('/doctor/patient/:patientId', getPatientRecordForDoctor);

// The logged-in user's own record
router.get('/my', getPatientHealthRecord);
router.get('/:patientId', getPatientHealthRecord);

export default router;

import express from 'express';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';
import { listMedicines, createMedicine, updateMedicine, deleteMedicine, updateMedicineStatus } from '../controllers/medicineController.js';

const router = express.Router();
router.use(protect, authorizeRoles('patient'));
router.route('/').get(listMedicines).post(createMedicine);
router.route('/:id').put(updateMedicine).patch(updateMedicine).delete(deleteMedicine);
router.patch('/:id/status', updateMedicineStatus);
export default router;

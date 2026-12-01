import mongoose from 'mongoose';

const medicineSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    prescribedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', default: null },
    name: { type: String, required: true, trim: true },
    dosage: { type: String, required: true, trim: true },
    frequency: { type: String, required: true, trim: true },
    time: { type: String, required: true, trim: true },
    instructions: { type: String, default: '', trim: true },
    startDate: { type: String, required: true },
    endDate: { type: String, default: '' },
    reminderEnabled: { type: Boolean, default: true },
    takenDates: [{ date: String, taken: Boolean }],
  },
  { timestamps: true }
);

medicineSchema.index({ patientId: 1, startDate: 1 });
const Medicine = mongoose.model('Medicine', medicineSchema);
export default Medicine;

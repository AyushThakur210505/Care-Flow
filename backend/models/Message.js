import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    doctorId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Doctor' },
    senderId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    recipientId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    text: { type: String, required: true, trim: true, maxlength: 4000 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

messageSchema.index({ patientId: 1, doctorId: 1, createdAt: 1 });
const Message = mongoose.model('Message', messageSchema);
export default Message;

import SupportRequest from '../models/SupportRequest.js';

export const createSupportRequest = async (req, res) => {
  try {
    const subject = req.body.subject?.trim();
    const message = req.body.message?.trim();
    if (!subject || !message) {
      return res.status(400).json({ message: 'Subject and message are required.' });
    }
    if (subject.length > 160 || message.length > 4000) {
      return res.status(400).json({ message: 'Support request is too long.' });
    }
    const request = await SupportRequest.create({ userId: req.user._id, subject, message });
    res.status(201).json({ id: request._id, status: request.status, message: 'Support request submitted.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

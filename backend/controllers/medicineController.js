import Medicine from '../models/Medicine.js';

const today = () => new Date().toISOString().slice(0, 10);

const medicinePayload = (body) => ({
  name: body.name?.trim(),
  dosage: body.dosage?.trim(),
  frequency: body.frequency?.trim(),
  time: body.time?.trim(),
  instructions: body.instructions?.trim() || '',
  startDate: body.startDate,
  endDate: body.endDate || '',
  reminderEnabled: body.reminderEnabled !== false,
});

const validate = (payload) =>
  ['name', 'dosage', 'frequency', 'time', 'startDate'].find((field) => !payload[field]);

export const listMedicines = async (req, res) => {
  try {
    const medicines = await Medicine.find({ patientId: req.user._id })
      .populate({ path: 'prescribedBy', populate: { path: 'userId', select: 'name' } })
      .sort({ startDate: -1, createdAt: -1 })
      .lean();

    const currentDate = today();
    const formatted = medicines.map((medicine) => {
      const isTaken = Boolean(
        medicine.takenDates?.find((entry) => entry.date === currentDate)?.taken
      );
      return {
        ...medicine,
        taken: isTaken,
        takenToday: isTaken,
        prescribedByName: medicine.prescribedBy?.userId?.name || '',
      };
    });

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createMedicine = async (req, res) => {
  const payload = medicinePayload(req.body);
  const missing = validate(payload);
  if (missing) return res.status(400).json({ message: `${missing} is required.` });

  try {
    const medicine = await Medicine.create({ ...payload, patientId: req.user._id });
    const formatted = {
      ...medicine.toObject(),
      taken: false,
      takenToday: false,
      prescribedByName: '',
    };
    res.status(201).json(formatted);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

export const updateMedicine = async (req, res) => {
  const payload = medicinePayload(req.body);
  const missing = validate(payload);
  if (missing) return res.status(400).json({ message: `${missing} is required.` });

  try {
    const medicine = await Medicine.findOneAndUpdate(
      { _id: req.params.id, patientId: req.user._id },
      { $set: payload },
      { returnDocument: 'after', runValidators: true }
    ).populate({ path: 'prescribedBy', populate: { path: 'userId', select: 'name' } });

    if (!medicine) return res.status(404).json({ message: 'Medicine not found.' });

    const currentDate = today();
    const isTaken = Boolean(
      medicine.takenDates?.find((entry) => entry.date === currentDate)?.taken
    );

    const formatted = {
      ...medicine.toObject(),
      taken: isTaken,
      takenToday: isTaken,
      prescribedByName: medicine.prescribedBy?.userId?.name || '',
    };
    res.json(formatted);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

export const deleteMedicine = async (req, res) => {
  try {
    const result = await Medicine.deleteOne({ _id: req.params.id, patientId: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: 'Medicine not found.' });
    res.json({ message: 'Medicine removed successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateMedicineStatus = async (req, res) => {
  const { taken } = req.body;
  if (typeof taken !== 'boolean') {
    return res.status(400).json({ message: 'Taken status must be a boolean.' });
  }

  try {
    const date = req.body.date || today();
    const medicine = await Medicine.findOne({ _id: req.params.id, patientId: req.user._id });
    if (!medicine) return res.status(404).json({ message: 'Medicine not found.' });

    if (!medicine.takenDates) medicine.takenDates = [];
    const entry = medicine.takenDates.find((item) => item.date === date);
    if (entry) {
      entry.taken = taken;
    } else {
      medicine.takenDates.push({ date, taken });
    }

    await medicine.save();
    res.json({
      _id: medicine._id,
      id: medicine._id,
      date,
      taken,
      takenToday: taken,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};



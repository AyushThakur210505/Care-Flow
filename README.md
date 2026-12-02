# 🩺 CareFlow — AI-Powered Healthcare & Smart Appointment Platform

**CareFlow** (formerly HealthConnect) is a full-stack MERN healthcare platform that connects patients with verified doctors through AI-assisted clinical triage, smart slot-based appointment scheduling, real-time messaging, emergency WebRTC video consultations, and prescription management.

---

## 🚀 Features

### 🤖 AI Doctor & Clinical Triage
- **3-Tier AI Engine**: Routes symptom analysis through **FreeLLM** → **Google Gemini** (`gemini-3.5-flash`) → **local clinical rule engine fallback** so triage never goes offline.
- **Immediate Precautions & Urgency Indicators**: Provides structured clinical precautions, lifestyle guidance, and emergency red-flag alerts.
- **Specialist Matching & Direct Booking**: Maps symptoms to medical specialties (Cardiology, Dermatology, Neurology, Oncology, Gastroenterology, etc.) and lets patients book verified CareFlow doctors directly from the assistant.
- **Nearby Clinic & Hospital Discovery**: Integrates with Google Maps to locate nearby clinics and hospitals with turn-by-turn directions.

### 🚨 Emergency Care & WebRTC Video Consultations
- **Real-Time Emergency Alerts**: Patients can trigger urgent consultations with live status tracking.
- **Peer-to-Peer Video Calls**: WebRTC signaling over **Socket.io** with configurable **Metered.ca** or custom **coturn** TURN relay support for cross-network reliability.

### 👤 Authentication, Verification & Role-Based Access
- **Roles**: Patient, Doctor, and Admin portals with JWT-based stateless authentication.
- **Google Sign-In & Email Verification**: Supports Google One-Tap/Sign-In and email OTP/verification via Resend API (HTTPS) or Gmail SMTP.
- **Doctor KYC Workflow**: Doctors submit credentials/documents (Cloudinary or local `/uploads` fallback); Admins review and set status (`Pending`, `Approved`, `Rejected`). Only approved doctors appear in patient search.

### 📅 Smart Appointment Scheduling & Checkout
- Dynamic doctor availability and slot-based booking with double-booking prevention.
- Slot reservation during simulated payment checkout (UPI / Card / Net Banking / Cash at Clinic) and payment status tracking.

### 💬 Real-Time Messaging, Records & Prescriptions
- Live patient–doctor chat powered by **Socket.io**.
- Doctors issue digital prescriptions and medical reports; patients track active medicines and visit records.
- Doctor ratings, reviews, and Help Center / support requests.

### 📱 Responsive UI
- Desktop sticky sidebar with independent scroll and collapsible menu toggle, plus a compact mobile drawer with backdrop overlay.

---

## 🏗 Tech Stack

### Frontend
- **React 19** & **Vite 8**
- **React Router DOM 7**
- **Axios** & **Socket.io Client**
- **Lucide React** & **date-fns**

### Backend
- **Node.js** & **Express 5**
- **MongoDB** & **Mongoose 9**
- **Socket.io 4** (real-time chat & WebRTC signaling)
- **JWT (`jsonwebtoken`)** & **bcryptjs**
- **Multer** & **Cloudinary** (document/photo uploads)
- **Nodemailer** / **Resend API** (transactional emails)

---

## 📂 Project Structure

```text
ip 4thyear/
├── backend/
│   ├── config/          # db.js, cloudinary.js, socket.js, iceConfig.js
│   ├── controllers/     # auth, ai, appointment, doctor, admin, emergency,
│   │                    # message, medicine, records, report, review, support
│   ├── middleware/      # JWT auth & Multer upload middleware
│   ├── models/          # Mongoose schemas (User, Doctor, Appointment, etc.)
│   ├── routes/          # Express API routes
│   ├── .env.example     # Environment variable template
│   ├── seeder.js        # Database seed script
│   └── server.js        # Express + Socket.io entrypoint
└── frontend/
    ├── src/
    │   ├── components/  # AI Doctor Assistant, Modals, Emergency UI, etc.
    │   ├── context/     # AuthContext
    │   ├── pages/       # Portal views
    │   ├── App.jsx      # Main shell, navigation & portals
    │   └── App.css      # Responsive styling
    └── package.json
```

---

## ⚙️ Local Setup

### 1. Clone & Configure Environment
```bash
git clone https://github.com/aakash414c/Health.Connect.git
cd Health.Connect
```

Copy `backend/.env.example` to `backend/.env` and fill in your credentials:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority
JWT_SECRET=change-me-to-a-long-random-string
FRONTEND_URL=http://localhost:5173

# AI Triage (optional tiers — falls back to local rule engine if empty)
FREELLM_API_KEY=
FREELLM_BASE_URL=http://127.0.0.1:31415/v1
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash

# Email (Resend HTTPS API or Gmail SMTP)
RESEND_API_KEY=
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=

# Cloudinary (optional — falls back to local /uploads)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# WebRTC TURN Relay (optional)
METERED_APP_NAME=
METERED_API_KEY=
```

### 2. Start Backend
```bash
cd backend
npm install
npm run seed   # Optional: seed sample data
npm start      # Runs server.js on http://localhost:5000
```

### 3. Start Frontend
```bash
cd frontend
npm install
npm run dev    # Runs Vite dev server on http://localhost:5173
```

---

## 👨‍💻 Author
**Aakash Rana**  
GitHub: [https://github.com/aakash414c/Health.Connect](https://github.com/aakash414c/Health.Connect)

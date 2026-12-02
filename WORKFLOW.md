# CareFlow — End-to-End Project Workflow

This document explains how **CareFlow** works step by step across the React frontend, Express + Socket.io backend, MongoDB database, AI triage pipeline, and WebRTC signaling layer.

---

## 1. High-Level System Architecture

```mermaid
flowchart TD
    UI["React 19 + Vite Frontend (App.jsx)"] -->|REST API /api/*| API["Express 5 Server (backend/server.js)"]
    UI <-->|WebSocket Signaling & Chat| IO["Socket.io Server (config/socket.js)"]
    API --> DB["MongoDB + Mongoose (config/db.js)"]
    API --> CLOUD["Cloudinary / Local /uploads (config/cloudinary.js)"]
    API --> MAIL["Resend API / Gmail SMTP"]
    API --> AI["3-Tier AI Triage (controllers/aiController.js)"]
    AI --> T1["Tier 1: FreeLLM Gateway"]
    T1 -->|Timeout / Unavailable| T2["Tier 2: Google Gemini"]
    T2 -->|Timeout / Unavailable| T3["Tier 3: Local Clinical Rule Engine"]
    IO <-->|ICE / TURN Relay| RTC["WebRTC Peer-to-Peer Video (config/iceConfig.js)"]
```

### Server Startup & Request Lifecycle (`backend/server.js`)
1. Loads environment variables via `dotenv/config` and verifies `JWT_SECRET` is configured.
2. Initiates a cached MongoDB connection (`connectDB()`) and mounts static file serving on `/uploads`.
3. For every `/api/*` request, middleware ensures `JWT_SECRET` and MongoDB are ready before routing to the 13 route modules (`/api/auth`, `/api/doctors`, `/api/appointments`, `/api/admin`, `/api/availability`, `/api/support`, `/api/medicines`, `/api/messages`, `/api/ai`, `/api/emergency`, `/api/reports`, `/api/reviews`, `/api/records`).
4. When running outside Vercel serverless (`!process.env.VERCEL`), attaches **Socket.io** (`initSocket(server)`) to the HTTP server and starts the background reminder/cleanup scheduler (`startScheduler()`).

---

## 2. Step-by-Step User & Data Workflows

### Step 1: Authentication & Role-Based Portal Entry (`/api/auth`)
- **Registration & Login**: Patients and doctors register or sign in with email/password (`bcryptjs` hashing) or Google Sign-In. Email verification codes are tracked in `EmailVerification.js` and dispatched via Resend HTTPS API or Gmail SMTP (`Nodemailer`).
- **JWT Issuance**: `authController.js` issues a signed JWT containing the user ID and role (`patient`, `doctor`, or `admin`).
- **Frontend Routing (`frontend/src/App.jsx`)**:
  - `AuthContext` stores the token/user and attaches `Authorization: Bearer <token>` to Axios requests.
  - `App.jsx` renders either the **Patient Portal**, **Doctor Portal** (or `DoctorApplicationStatus` if KYC is still pending/rejected), or **Admin Portal**.

### Step 2: Doctor Onboarding & Admin KYC Verification (`/api/doctors`, `/api/admin`)
1. A newly registered doctor submits their specialty, experience, fee, and verification documents via `uploadMiddleware.js` (stored in Cloudinary via `cloudinary.js` or local `/uploads` fallback).
2. The `Doctor` record (`models/Doctor.js`) is created with `verificationStatus: "pending"`.
3. An **Admin** reviews pending applications in the Admin Portal and approves or rejects them via `/api/admin` (`adminController.js`).
4. Only doctors with `verificationStatus: "approved"` appear in patient search (`Find Doctors`) and AI specialist recommendations.

### Step 3: AI Doctor & Clinical Triage (`/api/ai`)
1. A patient opens the **AI Doctor & Triage** assistant (`AiDoctorAssistant.jsx`) and describes symptoms (optionally sharing city/coordinates).
2. `aiController.js` evaluates symptoms through a **3-tier fallback pipeline**:
   - **Tier 1**: Local FreeLLM gateway (`FREELLM_BASE_URL`, `FREELLM_API_KEY`).
   - **Tier 2**: Google Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL`).
   - **Tier 3**: Deterministic local clinical rule engine fallback (always available offline).
3. The response returns:
   - Urgency level, immediate clinical precautions, and lifestyle guidance.
   - Recommended medical specialty.
   - Matching approved CareFlow doctors for direct in-chat booking.
   - Nearby offline clinics/hospitals with Google Maps links.

### Step 4: Smart Availability, Slot Reservation & Checkout (`/api/availability`, `/api/appointments`)
1. Doctors configure weekly/date-based availability slots via `availabilityController.js`.
2. When a patient selects a verified doctor and an open slot:
   - `appointmentController.js` checks slot availability and **prevents double booking**.
   - Creates an `Appointment` (`models/Appointment.js`) in a reserved/pending state while the patient completes the mock checkout (`UPI`, `Card`, `Net Banking`, or `Cash at Clinic`).
3. Once payment is confirmed, the appointment transitions to confirmed and appears in both Patient and Doctor dashboards.

### Step 5: Consultation, Prescriptions, Medicines & Medical Records (`/api/records`, `/api/medicines`, `/api/reports`)
- **Prescriptions & Medicines**: Doctors issue prescriptions and medicine schedules (`models/Medicine.js`, `medicineController.js`), which patients track in the **Medicines** view.
- **Medical Reports & Records**: Visit summaries and uploaded lab/diagnostic reports (`models/MedicalReport.js`, `reportController.js`, `recordsController.js`) are linked to the patient's record for ongoing access.

### Step 6: Real-Time Messaging & Emergency WebRTC Video Calls (`/api/messages`, `/api/emergency`, `config/socket.js`)
- **Chat Messaging**: `messageController.js` persists messages in `models/Message.js`, while `socket.js` delivers real-time message notifications and unread badge counts to the sidebar.
- **Emergency Care & Video Consultations**:
  1. A patient triggers an emergency request (`emergencyController.js`, `models/EmergencyCall.js`).
  2. Available doctors receive real-time alerts over Socket.io.
  3. When a doctor accepts, both peers exchange WebRTC SDP offers/answers and ICE candidates via Socket.io, using STUN + optional TURN relay credentials from `config/iceConfig.js` (Metered.ca or custom coturn) for cross-network video/audio streaming.

### Step 7: Reviews, Help Center & Background Scheduler (`/api/reviews`, `/api/support`, `utils/scheduler.js`)
- **Reviews**: After consultations, patients submit ratings and feedback (`models/Review.js`, `reviewController.js`).
- **Help Center**: Users submit support tickets (`models/SupportRequest.js`, `supportController.js`) accessible from the sidebar's **Need a hand?** card or **Help Center** tab.
- **Background Scheduler**: `utils/scheduler.js` runs periodic maintenance/reminder tasks on the persistent Node server.

import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Route, Routes, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  CreditCard,
  FileText,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Pill,
  Plus,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  UserRound,
  Users,
  Video,
  WalletCards,
  X,
  Zap,
  Briefcase,
} from "lucide-react";
import "./App.css";
import "./Interaction.css";
import "./PatientDashboard.css";
import "./HelpCenter.css";
import "./MedicinesMessages.css";
import { useAuth } from "./context/AuthContext";
import api from "./utils/api";
import { connectSocket } from "./utils/socket";
import DoctorProfile from "./pages/DoctorProfile";
import PaymentPage from "./pages/PaymentPage";
import PatientDashboardLegacy from "./pages/PatientDashboard";
import DoctorDashboardLegacy from "./pages/DoctorDashboard";
import AdminDashboardLegacy from "./pages/AdminDashboard";
import ProtectedRoute from "./components/ProtectedRoute";
import MedicinesPage from "./pages/MedicinesPage";
import MessagesPage from "./pages/MessagesPage";
import AiDoctorAssistant from "./components/AiDoctorAssistant";
import DoctorApplicationModal from "./components/DoctorApplicationModal";
import DoctorApplicationStatus from "./components/DoctorApplicationStatus";
import ForgotPasswordModal from "./components/ForgotPasswordModal";
import EmergencyCarePage from "./components/EmergencyCarePage";
import DoctorWorkProfile from "./components/DoctorWorkProfile";
import DoctorIncomingEmergencyModal from "./components/DoctorIncomingEmergencyModal";
import HealthRecordsPage from "./components/HealthRecordsPage";

const patientNav = [
  ["Dashboard", LayoutDashboard],
  ["Emergency Care", Zap],
  ["Find Doctors", Stethoscope],
  ["Appointments", CalendarDays],
  ["Medical Records", FileText],
  ["Medicines", Pill],
  ["Messages", MessageCircle],
  ["Profile", UserRound],
  ["Settings", Settings],
  ["Help Center", Sparkles],
];
const doctorNav = [
  ["Dashboard", LayoutDashboard],
  ["Work Profile & Duty", Briefcase],
  ["Appointments", CalendarDays],
  ["Patients", Users],
  ["Calendar", CalendarDays],
  ["Consultations", Video],
  ["Prescriptions", ClipboardList],
  ["Messages", MessageCircle],
  ["Profile", UserRound],
  ["Settings", Settings],
];
const doctors = [
  {
    name: "Dr. Maya Patel",
    specialty: "Cardiology",
    rating: "4.9",
    experience: "12 yrs",
    color: "mint",
    image:
      "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=160&h=160&fit=crop&crop=faces",
  },
  {
    name: "Dr. Noah Williams",
    specialty: "Dermatology",
    rating: "4.8",
    experience: "9 yrs",
    color: "blue",
    image:
      "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=160&h=160&fit=crop&crop=faces",
  },
  {
    name: "Dr. Aisha Rahman",
    specialty: "Pediatrics",
    rating: "4.9",
    experience: "15 yrs",
    color: "peach",
    image:
      "https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=160&h=160&fit=crop&crop=faces",
  },
  {
    name: "Dr. Ethan Brooks",
    specialty: "Neurology",
    rating: "4.7",
    experience: "11 yrs",
    color: "lavender",
    image:
      "https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=160&h=160&fit=crop&crop=faces",
  },
];
const messages = [
  {
    name: "Dr. Maya Patel",
    text: "Your latest results look good. Keep up the daily walks!",
    time: "09:42 AM",
    unread: 2,
    image: doctors[0].image,
  },
  {
    name: "Dr. Noah Williams",
    text: "I have shared your updated care plan.",
    time: "Yesterday",
    unread: 0,
    image: doctors[1].image,
  },
  {
    name: "Dr. Aisha Rahman",
    text: "How is Emma feeling today?",
    time: "Mon",
    unread: 0,
    image: doctors[2].image,
  },
];
const doctorPatients = [
  {
    name: "Olivia Bennett",
    detail: "Last visit 18 Sep",
    initials: "OB",
    tone: "mint",
    condition: "Hypertension",
    status: "Stable",
  },
  {
    name: "Liam Anderson",
    detail: "Last visit 14 Sep",
    initials: "LA",
    tone: "blue",
    condition: "Diabetes type 2",
    status: "Review",
  },
  {
    name: "Emma Thompson",
    detail: "Last visit 09 Sep",
    initials: "ET",
    tone: "peach",
    condition: "Migraine",
    status: "Stable",
  },
  {
    name: "James Wilson",
    detail: "Last visit 07 Sep",
    initials: "JW",
    tone: "lavender",
    condition: "Arrhythmia",
    status: "Follow-up",
  },
];

const Avatar = ({ name, image, tone = "mint", size = "medium" }) =>
  image ? (
    <img className={`avatar avatar-${size}`} src={image} alt={name} />
  ) : (
    <span className={`avatar avatar-${size} avatar-${tone}`}>
      {name
        .split(" ")
        .map((part) => part[0])
        .join("")
        .slice(0, 2)}
    </span>
  );
const StatusPill = ({ children, tone = "green" }) => (
  <span className={`status-pill status-${tone}`}>
    <span />
    {children}
  </span>
);
const PageHeader = ({ eyebrow, title, subtitle, action, onAction }) => (
  <div className="page-header">
    <div>
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {action && (
      <button className="button button-primary" onClick={onAction}>
        {action.icon}
        <span>{action.label}</span>
      </button>
    )}
  </div>
);
const StatCard = ({ icon, label, value, trend, tone = "blue" }) => (
  <div className={`stat-card stat-${tone}`}>
    <div className="stat-card-top">
      <span className="stat-icon">{icon}</span>
      <span className="trend">{trend}</span>
    </div>
    <strong>{value}</strong>
    <span>{label}</span>
  </div>
);

function MiniBars() {
  return (
    <div className="mini-bars">
      {[45, 58, 38, 72, 54, 88, 66, 78, 60, 82, 72, 94].map((height, index) => (
        <i
          key={index}
          style={{ height: `${height}%` }}
          className={index === 11 ? "bar-highlight" : ""}
        />
      ))}
    </div>
  );
}
function WeekCalendar({ doctor = false }) {
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState(doctor ? 24 : 18);
  const month = new Date(2024, 8 + monthOffset, 1);
  const monthLabel = month.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="calendar-widget">
      <div className="calendar-head">
        <button
          className="icon-button"
          onClick={() => setMonthOffset((value) => value - 1)}
          aria-label="Previous month"
        >
          <ChevronLeft size={16} />
        </button>
        <b>{monthLabel}</b>
        <button
          className="icon-button"
          onClick={() => setMonthOffset((value) => value + 1)}
          aria-label="Next month"
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="week-labels">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="calendar-grid">
        {Array.from({ length: 35 }, (_, index) => {
          const day = index - 6;
          return (
            <span
              key={index}
              className={`${day === selectedDay ? "calendar-selected" : ""} ${[5, 6, 12, 13, 19, 20, 26, 27].includes(index) ? "calendar-muted" : ""}`}
              onClick={() => day > 0 && day < 31 && setSelectedDay(day)}
            >
              {day > 0 && day < 31 ? day : ""}
              {[11, 16, 24].includes(day) && <i />}
            </span>
          );
        })}
      </div>
    </div>
  );
}
function Topbar({ role, user, onMenu, onNotifications, onSearch, onLogout, onNavigate }) {
  const [profileOpen, setProfileOpen] = useState(false);
  const profileName = user?.name?.trim() || (role === "doctor" ? "Doctor" : "there");
  const profileRole = user?.role ? user.role[0].toUpperCase() + user.role.slice(1) : role;
  const profileRef = useRef(null);

  useEffect(() => {
    const close = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <header className="topbar">
      <button
        className="mobile-menu icon-button"
        onClick={onMenu}
        aria-label="Open navigation"
      >
        <Menu size={21} />
      </button>
      <div className="topbar-search">
        <Search size={18} />
        <input
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Search anything..."
        />
        <span className="search-shortcut">⌘ K</span>
      </div>
      <div className="topbar-actions">
        <button
          className="icon-button notification-button"
          onClick={onNotifications}
          aria-label="Notifications"
        >
          <Bell size={19} />
          <i />
        </button>
        <div className="topbar-divider" />
        <div className="profile-menu" ref={profileRef}>
          <button className="user-menu" onClick={() => setProfileOpen((open) => !open)} aria-expanded={profileOpen}>
            <Avatar name={profileName} image={user?.profilePhoto || undefined} />
            <span><b>{profileName}</b><small>{profileRole}</small></span>
            <ChevronDown size={15} />
          </button>
          {profileOpen && <div className="profile-dropdown">
            <button onClick={() => { onNavigate("Profile"); setProfileOpen(false); }}><UserRound size={15} /> My Profile</button>
            <button onClick={() => { onNavigate("Settings"); setProfileOpen(false); }}><Settings size={15} /> Settings</button>
            <div />
            <button className="profile-logout" onClick={onLogout}><LogOut size={15} /> Logout</button>
          </div>}
        </div>
      </div>
    </header>
  );
}
function Sidebar({ role, active, onNavigate, open, collapsed, onClose, onLogout, onHelp, unreadCount = 0 }) {
  const nav = role === "patient" ? patientNav : doctorNav;
  return (
    <aside className={`sidebar ${open ? "sidebar-open" : ""} ${collapsed ? "sidebar-collapsed" : ""}`}>
      <div className="brand">
        <span className="brand-mark">
          <HeartPulse size={21} />
        </span>
        <span>
          care<span>flow</span>
        </span>
        <button className="sidebar-close icon-button" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      <div className="workspace-switcher">
        <span className="workspace-icon">
          {role === "patient" ? (
            <UserRound size={17} />
          ) : (
            <Stethoscope size={17} />
          )}
        </span>
        <div>
          <small>Workspace</small>
          <b>{role === "patient" ? "Patient portal" : "Clinical workspace"}</b>
        </div>
        <ChevronDown size={14} />
      </div>
      <div className="nav-label">Workspace</div>
      <nav>
        {nav.slice(0, role === "patient" ? 6 : 7).map(([label, NavIcon]) => (
          <button
            key={label}
            className={`nav-item ${active === label ? "nav-active" : ""}`}
            onClick={() => {
              onNavigate(label);
              onClose();
            }}
          >
            {createElement(NavIcon, { size: 18, strokeWidth: 1.8 })}
            <span>{label}</span>
            {label === "Messages" && unreadCount > 0 && <em>{unreadCount}</em>}
          </button>
        ))}
      </nav>
      <div className="nav-label nav-label-lower">Account</div>
      <nav>
        {nav.slice(role === "patient" ? 6 : 7).map(([label, NavIcon]) => (
          <button
            key={label}
            className={`nav-item ${active === label ? "nav-active" : ""}`}
            onClick={() => {
              onNavigate(label);
              onClose();
            }}
          >
            {createElement(NavIcon, { size: 18, strokeWidth: 1.8 })}
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="help-card">
          <Sparkles size={18} />
          <b>Need a hand?</b>
          <p>Our care team is here for you.</p>
          <button onClick={onHelp}>
            Visit help center <ArrowRight size={14} />
          </button>
        </div>
        <button className="role-switch" onClick={onLogout}>
          <LogOut size={15} /> Log out
        </button>
      </div>
    </aside>
  );
}

function AppointmentCard({ appointment, onCancel, onPay }) {
  const dateStr = appointment.date || "";
  let formattedDate = dateStr;
  try {
    if (dateStr.includes("-")) {
      const [y, m, d] = dateStr.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      formattedDate = dt.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    }
  } catch (e) {
    formattedDate = dateStr;
  }

  const isPendingUnpaid = (appointment.rawStatus === "pending" || appointment.status === "Pending") && appointment.paymentStatus === "unpaid";

  return (
    <div className="appointment-card surface" style={{ position: "relative", marginBottom: "1rem" }}>
      <div className="appointment-date">
        <span>{formattedDate.split(",")[0] || appointment.date}</span>
        <b>{formattedDate.split(",")[1] || appointment.time}</b>
      </div>
      <div className="appointment-main">
        <div className="appointment-person">
          <Avatar
            name={appointment.doctor.name}
            image={appointment.doctor.image}
          />
          <div>
            <b>{appointment.doctor.name}</b>
            <span>{appointment.doctor.specialty}</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", flexWrap: "wrap" }}>
          <StatusPill
            tone={appointment.rawStatus === "confirmed" || appointment.status === "Confirmed" ? "green" : appointment.rawStatus === "cancelled" || appointment.status === "Cancelled" ? "orange" : "blue"}
          >
            {appointment.status}
          </StatusPill>
          {appointment.paymentStatus && (
            <span
              style={{
                fontSize: "0.75rem",
                padding: "0.2rem 0.5rem",
                borderRadius: "999px",
                fontWeight: 600,
                background: appointment.paymentStatus === "paid" ? "#dcfce7" : appointment.paymentStatus === "pay_at_clinic" ? "#fef9c3" : appointment.paymentStatus === "unpaid" ? "#fee2e2" : "#f1f5f9",
                color: appointment.paymentStatus === "paid" ? "#166534" : appointment.paymentStatus === "pay_at_clinic" ? "#854d0e" : appointment.paymentStatus === "unpaid" ? "#991b1b" : "#64748b",
              }}
            >
              {appointment.paymentStatus === "paid" ? "Paid ✓" : appointment.paymentStatus === "pay_at_clinic" ? "Pay at Clinic" : appointment.paymentStatus === "unpaid" ? "Payment Pending" : appointment.paymentStatus}
            </span>
          )}
        </div>
        <div className="appointment-meta">
          <span>
            <Clock3 size={15} />
            {appointment.time}
          </span>
          <span>{appointment.type}</span>
        </div>
        {isPendingUnpaid && onPay && (
          <button
            className="button button-primary button-sm"
            style={{ marginTop: "0.4rem", alignSelf: "flex-start" }}
            onClick={() => onPay(appointment)}
          >
            <CreditCard size={14} /> Complete Payment
          </button>
        )}
      </div>
      {["pending", "confirmed"].includes(appointment.rawStatus) && onCancel && (
        <button
          className="button button-soft button-sm"
          style={{ color: "#ef4444", borderColor: "#fecaca", margin: "auto 0" }}
          onClick={() => onCancel(appointment._id)}
        >
          Cancel
        </button>
      )}
    </div>
  );
}

function PatientDashboard({ navigate, user }) {
  const [appointments, setAppointments] = useState(null);
  const [medications, setMedications] = useState(null);
  const [careTeam, setCareTeam] = useState(null);

  const fetchDashboardData = () => {
    api.get("/appointments/myappointments")
      .then(({ data }) => setAppointments(Array.isArray(data) ? data : []))
      .catch(() => setAppointments([]));
    api.get("/medicines")
      .then(({ data }) => setMedications(Array.isArray(data) ? data : []))
      .catch(() => setMedications([]));
    api.get("/doctors")
      .then(({ data }) => setCareTeam(Array.isArray(data) ? data : []))
      .catch(() => setCareTeam([]));
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";
  const takenCount = medications?.filter((medicine) => medicine.taken || medicine.takenToday).length || 0;

  const toggleMedication = async (medicine) => {
    const isCurrentlyTaken = Boolean(medicine.taken || medicine.takenToday);
    const nextTaken = !isCurrentlyTaken;
    const medId = medicine._id || medicine.id || medicine.key;

    // Optimistic UI update
    setMedications((current) =>
      current?.map((item) =>
        (item._id || item.id || item.key) === medId
          ? { ...item, taken: nextTaken, takenToday: nextTaken }
          : item
      )
    );

    try {
      await api.patch(`/medicines/${medicine._id || medicine.id}/status`, { taken: nextTaken });
    } catch (err) {
      console.error("Failed to update medication status from dashboard:", err);
      // Rollback
      setMedications((current) =>
        current?.map((item) =>
          (item._id || item.id || item.key) === medId
            ? { ...item, taken: isCurrentlyTaken, takenToday: isCurrentlyTaken }
            : item
        )
      );
    }
  };

  const nextAppointment = appointments?.find((appointment) => !["cancelled", "completed"].includes(appointment.status));
  const nextDoctor = nextAppointment?.doctorId;

  const todayFullStr = new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const todayShortStr = new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="page page-enter">
      <PageHeader
        eyebrow={todayFullStr}
        title={`Good morning, ${firstName}`}
        subtitle="Here is your health overview for today."
        action={{ label: "Book an appointment", icon: <Plus size={17} /> }}
        onAction={() => navigate("Find Doctors")}
      />
      <div
        style={{
          background: "linear-gradient(135deg, #991b1b, #dc2626)",
          color: "#ffffff",
          borderRadius: "14px",
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          marginBottom: "18px",
          boxShadow: "0 8px 24px rgba(220, 38, 38, 0.22)",
          cursor: "pointer",
        }}
        onClick={() => navigate("Emergency Care")}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div style={{ width: 40, height: 40, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "grid", placeItems: "center", flexShrink: 0 }}>
            <Zap size={20} color="#ffffff" />
          </div>
          <div>
            <b style={{ fontSize: "14px", display: "block", color: "#ffffff" }}>🚨 Need Urgent Medical Attention?</b>
            <span style={{ fontSize: "12px", color: "#fecaca" }}>Connect directly to an on-duty emergency doctor via live video call. Pay after consultation ends.</span>
          </div>
        </div>
        <button
          className="button"
          style={{ background: "#ffffff", color: "#991b1b", fontWeight: 800, padding: "8px 18px", borderRadius: "8px", border: "none", display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }}
          onClick={(e) => { e.stopPropagation(); navigate("Emergency Care"); }}
        >
          <Video size={16} /> Instant Call <ArrowRight size={14} />
        </button>
      </div>
      <section className="welcome-strip">
        <div className="welcome-copy">
          <span className="welcome-icon">
            <HeartPulse size={20} />
          </span>
          <div>
            <b>Your health journey, beautifully organized.</b>
            <p>Keep your appointments, records, and care team in one place.</p>
          </div>
        </div>
        <button className="text-button" onClick={() => navigate("Appointments")}>
          View health insights <ArrowRight size={15} />
        </button>
      </section>
      <div className="stats-grid">
        <StatCard
          icon={<CalendarDays size={19} />}
          label="Upcoming appointments"
          value={appointments === null ? "—" : String(appointments.filter((appointment) => appointment.status !== "cancelled").length).padStart(2, "0")}
          trend="This month"
          tone="blue"
        />
        <StatCard
          icon={<HeartPulse size={19} />}
          label="Health score"
          value="—"
          trend="Good condition"
          tone="mint"
        />
        <StatCard
          icon={<Pill size={19} />}
          label="Active medicines"
          value={medications === null ? "—" : String(medications.length).padStart(2, "0")}
          trend={medications === null ? "Loading" : medications.length ? `${takenCount} taken today` : "No prescriptions"}
          tone="peach"
        />
        <StatCard
          icon={<FileText size={19} />}
          label="Medical records"
          value={appointments === null ? "—" : String(appointments.filter((appointment) => appointment.prescription || appointment.medicines?.length).length).padStart(2, "0")}
          trend="Stored prescriptions"
          tone="lavender"
        />
      </div>
      <div className="dashboard-grid">
        <div className="content-stack">
          <section className="surface">
            <div className="section-heading">
              <div>
                <h2>Upcoming appointment</h2>
                <p>{nextAppointment ? `Next visit on ${nextAppointment.date}` : "No upcoming visits yet"}</p>
              </div>
              <button className="icon-button" onClick={() => navigate("Appointments")}>
                <MoreHorizontal size={19} />
              </button>
            </div>
            <div className="feature-appointment">
              <div className="feature-doctor">
                <Avatar
                  name={nextDoctor?.userId?.name ? `Dr. ${nextDoctor.userId.name}` : "Your care team"}
                  size="large"
                />
                <div>
                  <div className="verified">
                    <ShieldCheck size={14} /> Verified provider
                  </div>
                  <h3>{nextDoctor?.userId?.name ? `Dr. ${nextDoctor.userId.name}` : "No appointment booked"}</h3>
                  <p>{nextDoctor?.specialization || "Book a specialist to see your next visit here."}</p>
                  <div className="feature-rating">
                    {nextAppointment ? `${nextAppointment.status} appointment` : "Your schedule is clear"}
                  </div>
                </div>
              </div>
              <div className="feature-details">
                <div>
                  <CalendarDays size={17} />
                  <span>
                    <b>{nextAppointment?.date || "No date selected"}</b>
                    <small>{nextAppointment?.time || "Choose a time when booking"}</small>
                  </span>
                </div>
                <div>
                  <Video size={17} />
                  <span>
                    <b>{nextAppointment?.paymentStatus === "paid" ? "Video consultation" : nextAppointment?.paymentStatus === "pay_at_clinic" ? "Clinic visit confirmed" : nextAppointment ? "Payment required" : "Video consultation"}</b>
                    <small>{nextAppointment ? nextAppointment.reason : "Appointments appear after booking"}</small>
                  </span>
                </div>
              </div>
              <button
                className="button button-primary button-wide"
                onClick={() => {
                  if (!nextAppointment) return navigate("Find Doctors");
                  navigate("Appointments");
                }}
              >
                {nextAppointment?.paymentStatus === "unpaid" ? (
                  <><CreditCard size={16} /> Complete Payment <ArrowRight size={16} /></>
                ) : (
                  <><Video size={16} /> {nextAppointment ? "View appointment" : "Book appointment"} <ArrowRight size={16} /></>
                )}
              </button>
            </div>
          </section>
          <section className="surface">
            <div className="section-heading">
              <div>
                <h2>Recent medical records</h2>
                <p>Your latest documents and visit summaries</p>
              </div>
              <button
                className="text-button"
                onClick={() => navigate("Medical Records")}
              >
                View all <ArrowRight size={15} />
              </button>
            </div>
            <div className="record-list">
              {(appointments || [])
                .filter((appointment) => appointment.prescription || appointment.medicines?.length)
                .slice(0, 3)
                .map((appointment) => (
                  <div className="record-row" key={appointment._id}>
                    <span className="record-icon"><ClipboardList size={18} /></span>
                    <div>
                      <b>Prescription from {appointment.doctorId?.userId?.name || "your doctor"}</b>
                      <span>{appointment.date} · {appointment.time}</span>
                    </div>
                    <span className="record-type">Prescription</span>
                    <button className="icon-button" onClick={() => navigate("Medical Records")}><ArrowRight size={16} /></button>
                  </div>
                ))}
              {appointments !== null && !appointments.some((appointment) => appointment.prescription || appointment.medicines?.length) && <div className="empty-state">No medical records yet.</div>}
            </div>
          </section>
        </div>
        <aside className="side-stack">
          <section className="surface medication-card">
            <div className="section-heading">
              <div>
                <h2>Medication reminders</h2>
                <p>{todayShortStr}</p>
              </div>
              <button className="icon-button" onClick={() => navigate("Medicines")} title="Open Medicines">
                <MoreHorizontal size={18} />
              </button>
            </div>
            <div className="med-progress">
              <div>
                <strong>{medications === null ? "—" : `${takenCount} of ${medications.length}`}</strong>
                <span>taken today</span>
              </div>
              <div className="progress-ring">
                <b>{medications?.length ? `${Math.round((takenCount / medications.length) * 100)}%` : "0%"}</b>
              </div>
            </div>
            {medications?.map((medicine) => {
              const isTaken = Boolean(medicine.taken || medicine.takenToday);
              const medId = medicine._id || medicine.id || medicine.name;
              return (
                <div className={`med-row ${isTaken ? "med-done" : ""}`} key={medId}>
                  <span className="med-dot">
                    <Pill size={14} />
                  </span>
                  <div>
                    <b>{medicine.name} {medicine.dosage}</b>
                    <small>{medicine.frequency} · {medicine.time}</small>
                  </div>
                  <button
                    className={`check-button ${isTaken ? "checked" : ""}`}
                    onClick={() => toggleMedication(medicine)}
                    aria-label={`Mark ${medicine.name} ${isTaken ? "not taken" : "taken"}`}
                    title={isTaken ? "Mark not taken" : "Mark taken"}
                  >
                    {isTaken ? <Check size={14} /> : ""}
                  </button>
                </div>
              );
            })}
            {medications !== null && !medications.length && (
              <div className="medication-empty">
                No prescribed medications to track yet.
              </div>
            )}
            <button
              className="button button-soft button-wide"
              style={{ marginTop: '10px' }}
              onClick={() => navigate("Medicines")}
            >
              Manage medication plan <ArrowRight size={15} />
            </button>
          </section>
          <section className="surface care-team">
            <div className="section-heading">
              <div>
                <h2>Your care team</h2>
                <p>{careTeam === null ? "Loading specialists" : `${careTeam.length} verified specialist${careTeam.length === 1 ? "" : "s"}`}</p>
              </div>
              <button className="text-button" onClick={() => navigate("Find Doctors")}>Find More</button>
            </div>
            {careTeam?.slice(0, 3).map((doctor) => (
              <div className="team-row" key={doctor._id}>
                <Avatar name={doctor.userId?.name || "Doctor"} />
                <div>
                  <b>Dr. {doctor.userId?.name || "Doctor"}</b>
                  <span>{doctor.specialization}</span>
                </div>
                <button
                  className="icon-button"
                  title={`Message Dr. ${doctor.userId?.name || "Doctor"}`}
                  onClick={() => navigate("Messages", { doctorId: doctor._id })}
                >
                  <MessageCircle size={16} />
                </button>
              </div>
            ))}
            {careTeam !== null && !careTeam.length && <div className="medication-empty">No verified doctors available yet.</div>}
          </section>
        </aside>
      </div>
    </div>
  );
}

function DoctorDashboard({ navigate }) {
  const [appointments, setAppointments] = useState(null);
  useEffect(() => {
    api.get("/appointments/doctorappointments")
      .then(({ data }) => setAppointments(Array.isArray(data) ? data : []))
      .catch(() => setAppointments([]));
  }, []);
  const completed = appointments?.filter((appointment) => appointment.status === "completed").length || 0;

  return (
    <div className="page page-enter">
      <PageHeader
        eyebrow="Tuesday, 24 September 2024"
        title="Good morning, Maya"
        subtitle="Here is what is happening in your practice today."
        action={{ label: "Start consultation", icon: <Video size={17} /> }}
        onAction={() => navigate("Consultations")}
      />
      <div
        style={{
          background: "linear-gradient(135deg, #0f766e, #14b8a6)",
          color: "#ffffff",
          borderRadius: "14px",
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          marginBottom: "18px",
          boxShadow: "0 8px 24px rgba(15, 118, 110, 0.2)",
          cursor: "pointer",
        }}
        onClick={() => navigate("Work Profile & Duty")}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div style={{ width: 40, height: 40, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "grid", placeItems: "center", flexShrink: 0 }}>
            <Zap size={20} color="#ffffff" />
          </div>
          <div>
            <b style={{ fontSize: "14px", display: "block", color: "#ffffff" }}>⚡ Emergency Duty & Day Leave Management</b>
            <span style={{ fontSize: "12px", color: "#ccfbf1" }}>Toggle active emergency duty for incoming calls or mark unavailable days with automated patient rescheduling.</span>
          </div>
        </div>
        <button
          className="button"
          style={{ background: "#ffffff", color: "#0f766e", fontWeight: 700, padding: "8px 18px", borderRadius: "8px", border: "none", display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }}
          onClick={(e) => { e.stopPropagation(); navigate("Work Profile & Duty"); }}
        >
          Work Profile & Duty <ArrowRight size={14} />
        </button>
      </div>
      <div className="stats-grid doctor-stats">
        <StatCard
          icon={<CalendarDays size={19} />}
          label="Today's appointments"
          value={appointments === null ? "—" : appointments.length}
          trend="Live schedule"
          tone="blue"
        />
        <StatCard
          icon={<Users size={19} />}
          label="Total patients"
          value={appointments === null ? "—" : new Set(appointments.map((appointment) => appointment.userId?._id)).size}
          trend="Active patients"
          tone="mint"
        />
        <StatCard
          icon={<Check size={19} />}
          label="Completed visits"
          value={appointments === null ? "—" : completed}
          trend="Completed visits"
          tone="peach"
        />
        <StatCard
          icon={<WalletCards size={19} />}
          label="This month revenue"
          value="—"
          trend="Not tracked yet"
          tone="lavender"
        />
      </div>
      <div className="doctor-dashboard-grid">
        <div className="content-stack">
          <section className="surface">
            <div className="section-heading">
              <div>
                <h2>Today's appointments</h2>
                <p>Live appointments from your clinical workspace</p>
              </div>
              <button
                className="text-button"
                onClick={() => navigate("Appointments")}
              >
                View schedule <ArrowRight size={15} />
              </button>
            </div>
            <div className="doctor-appointment-list">
              {(appointments || []).map((appointment) => (
                <div className="doctor-appointment" key={appointment._id}>
                  <span className="appointment-time">
                    <b>{appointment.time}</b>
                    <small>{appointment.date}</small>
                  </span>
                  <div className="patient-avatar avatar-blue">
                    {(appointment.userId?.name || "Patient")
                      .split(" ")
                      .map((part) => part[0])
                      .join("")}
                  </div>
                  <div className="doctor-appointment-info">
                    <b>{appointment.userId?.name || "Patient"}</b>
                    <span>{appointment.reason}</span>
                  </div>
                  <span className="appointment-mode">
                    <Video size={15} /> Video call
                  </span>
                  <button
                    className="button button-soft button-sm"
                    onClick={() => navigate("Consultations")}
                  >
                    Open chart
                  </button>
                </div>
              ))}
              {appointments?.length === 0 && <div className="empty-state">No appointments scheduled yet.</div>}
            </div>
          </section>
          <section className="surface">
            <div className="section-heading">
              <div>
                <h2>Patient activity</h2>
                <p>Consultations completed this month</p>
              </div>
              <div className="chart-legend">
                <span>
                  <i /> Completed
                </span>
                <span>
                  <i className="legend-muted" /> Scheduled
                </span>
              </div>
            </div>
            <div className="activity-chart">
              <div className="chart-y">
                <span>40</span>
                <span>30</span>
                <span>20</span>
                <span>10</span>
                <span>0</span>
              </div>
              <div className="chart-main">
                <div className="chart-lines">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <MiniBars />
                <div className="chart-x">
                  {["1 Sep", "7 Sep", "14 Sep", "21 Sep", "28 Sep"].map(
                    (date) => (
                      <span key={date}>{date}</span>
                    ),
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
        <aside className="side-stack">
          <section className="surface">
            <div className="section-heading">
              <div>
                <h2>September calendar</h2>
                <p>8 appointments today</p>
              </div>
              <button className="icon-button">
                <MoreHorizontal size={18} />
              </button>
            </div>
            <WeekCalendar doctor />
          </section>
          <section className="surface">
            <div className="section-heading">
              <div>
                <h2>Recent patients</h2>
                <p>Latest patient activity</p>
              </div>
              <button
                className="text-button"
                onClick={() => navigate("Patients")}
              >
                See all
              </button>
            </div>
            {doctorPatients.slice(0, 3).map((patient) => (
              <div className="team-row" key={patient.name}>
                <Avatar name={patient.name} tone={patient.tone} />
                <div>
                  <b>{patient.name}</b>
                  <span>{patient.condition}</span>
                </div>
                <StatusPill
                  tone={patient.status === "Stable" ? "green" : "orange"}
                >
                  {patient.status}
                </StatusPill>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}

function FindDoctors({ onBook }) {
  const reactNavigate = useNavigate();
  const [doctorData, setDoctorData] = useState(null);
  const [query, setQuery] = useState("");
  const [specialty, setSpecialty] = useState("All specialists");
  const [favorites, setFavorites] = useState([]);
  useEffect(() => {
    let activeRequest = true;
    api.get("/doctors")
      .then(({ data }) => {
        if (activeRequest) setDoctorData(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (activeRequest) setDoctorData([]);
      });
    return () => { activeRequest = false; };
  }, []);

  const providerCards = (doctorData || []).map((doctor) => ({
    ...doctor,
    name: `Dr. ${doctor.userId?.name || "Unnamed doctor"}`,
    specialty: doctor.specialization,
    experience: `${doctor.experience || 0} yrs`,
    rating: "4.9",
    color: "mint",
  }));
  const visibleDoctors = providerCards.filter((doctor) => {
    const matchesSpecialty = specialty === "All specialists" || doctor.specialty === specialty;
    const searchText = `${doctor.name} ${doctor.specialty}`.toLowerCase();
    return matchesSpecialty && searchText.includes(query.toLowerCase());
  });

  return (
    <div className="page page-enter">
      <PageHeader
        eyebrow="Care directory"
        title="Find your care team"
        subtitle="Connect with trusted specialists who understand your needs."
      />
      <div className="directory-toolbar">
        <div className="directory-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by doctor, specialty, or condition"
          />
        </div>
        <button className="button button-soft">
          <SlidersHorizontal size={16} /> Filters
        </button>
        <div className="sort-control">
          Sort by <b>Recommended</b>
          <ChevronDown size={15} />
        </div>
      </div>
      <div className="specialty-tabs">
        <button
          className={specialty === "All specialists" ? "specialty-active" : ""}
          onClick={() => setSpecialty("All specialists")}
        >
          All specialists
        </button>
        {["Cardiology", "Dermatology", "Pediatrics", "Neurology", "General Medicine"].map(
          (specialtyOption) => (
            <button
              key={specialtyOption}
              className={specialty === specialtyOption ? "specialty-active" : ""}
              onClick={() => setSpecialty(specialtyOption)}
            >
              {specialtyOption}
            </button>
          ),
        )}
      </div>
      <div className="doctor-directory-grid">
        {doctorData === null && <div className="empty-state surface">Loading verified specialists...</div>}
        {visibleDoctors.map((doctor) => (
          <article className="doctor-directory-card surface" key={doctor._id || doctor.name}>
            <div className={`doctor-cover cover-${doctor.color}`}>
              <span className="available-dot">
                <i /> Available
              </span>
              <button
                className={`favorite-button ${favorites.includes(doctor.name) ? "favorite-active" : ""}`}
                onClick={() => setFavorites((current) => current.includes(doctor.name)
                  ? current.filter((name) => name !== doctor.name)
                  : [...current, doctor.name])}
                aria-label={`Favorite ${doctor.name}`}
              >
                {favorites.includes(doctor.name) ? "♥" : "♡"}
              </button>
            </div>
            <div className="doctor-card-body">
              <Avatar name={doctor.name} image={doctor.image} size="large" />
              <div className="doctor-card-rating">
                ★ <b>{doctor.rating}</b>{" "}
                <span>({doctor.rating === "4.9" ? "128" : "86"} reviews)</span>
              </div>
              <h3>{doctor.name}</h3>
              <p>
                {doctor.specialty} <span>•</span> {doctor.experience}
              </p>
              <div className="doctor-tags">
                <span>Video visit</span>
                <span>In clinic</span>
              </div>
              <div className="doctor-card-footer">
                <span>
                  Fee: <b>₹{doctor.consultationFee || 500}</b>
                </span>
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <button
                    className="button button-soft button-sm"
                    onClick={() => reactNavigate(`/doctors/${doctor._id}`)}
                  >
                    Profile
                  </button>
                  <button
                    className="button button-primary button-sm"
                    onClick={() => onBook(doctor)}
                  >
                    Book Slot
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
        {doctorData !== null && !visibleDoctors.length && <div className="empty-state surface">No specialists match your search.</div>}
      </div>
    </div>
  );
}

function ListPage({ screen, role, navigate }) {
  const reactNavigate = useNavigate();
  const isRecords = screen === "Medical Records";
  const isPrescriptions = screen === "Prescriptions";
  const isMeds = screen === "Medicines";
  const isPatients = screen === "Patients";

  if (isMeds) {
    return <MedicinesPage navigate={navigate} />;
  }
  if (screen === "Messages") {
    return <MessagesPage />;
  }

  const needsAppointmentData = screen === "Appointments" || isRecords || isPrescriptions;
  const [appointmentData, setAppointmentData] = useState(needsAppointmentData ? null : []);
  
  const fetchAppointments = () => {
    if (!needsAppointmentData) return;
    const endpoint = role === "doctor" ? "/appointments/doctorappointments" : "/appointments/myappointments";
    api.get(endpoint)
      .then(({ data }) => setAppointmentData(Array.isArray(data) ? data : []))
      .catch(() => setAppointmentData([]));
  };

  useEffect(() => {
    fetchAppointments();
  }, [needsAppointmentData, role, screen]);

  const handleCancelAppointment = async (id) => {
    if (!window.confirm("Are you sure you want to cancel this appointment?")) return;
    try {
      await api.put(`/appointments/${id}/status`, { status: "cancelled" });
      setAppointmentData((prev) => prev?.map((a) => (a._id === id ? { ...a, status: "cancelled" } : a)));
    } catch (err) {
      alert("Failed to cancel appointment.");
    }
  };

  const handlePayAppointment = (apt) => {
    reactNavigate(`/payment/${apt._id}`, {
      state: {
        doctorName:           apt.doctor?.name?.replace(/^Dr\.\s*/, ""),
        specialization:       apt.doctor?.specialty,
        consultationFee:      apt.consultationFee || 500,
        date:                 apt.date,
        time:                 apt.time,
        reservationExpiresAt: apt.reservationExpiresAt,
      },
    });
  };

  const liveAppointments = (appointmentData || []).map((appointment) => ({
    _id: appointment._id,
    doctorId: appointment.doctorId,
    consultationFee: appointment.doctorId?.consultationFee,
    doctor: role === "doctor"
      ? { name: appointment.userId?.name || "Patient", specialty: appointment.reason }
      : { name: `Dr. ${appointment.doctorId?.userId?.name || "Unknown"}`, specialty: appointment.doctorId?.specialization || "Specialist" },
    date: appointment.date,
    time: appointment.time,
    type: appointment.reason || "Consultation",
    status: appointment.status ? appointment.status[0].toUpperCase() + appointment.status.slice(1) : "Pending",
    rawStatus: appointment.status,
    paymentStatus: appointment.paymentStatus,
    reservationExpiresAt: appointment.reservationExpiresAt,
    prescription: appointment.prescription,
    medicines: appointment.medicines,
  }));

  const title =
    screen === "Appointments"
      ? role === "patient"
        ? "My appointments"
        : "Appointments"
      : screen;
  const subtitle = isRecords
    ? "Your health documents, organized and ready when you need them."
    : isPatients
      ? "Manage your patients and their ongoing care."
      : "Keep track of your care schedule and upcoming visits.";
  return (
    <div className="page page-enter">
      <PageHeader
        eyebrow={role === "doctor" ? "Clinical workspace" : "Your care"}
        title={title}
        subtitle={subtitle}
        action={
          screen === "Appointments" && role === "patient"
            ? { label: "Book appointment", icon: <Plus size={17} /> }
            : isRecords
              ? { label: "Upload record", icon: <Plus size={17} /> }
              : undefined
        }
        onAction={() =>
          navigate(role === "patient" ? "Find Doctors" : "Appointments")
        }
      />
      <div className="filter-row">
        <div className="directory-search">
          <Search size={17} />
          <input
            placeholder={`Search ${isPatients ? "patients" : screen.toLowerCase()}...`}
          />
        </div>
        <button className="button button-soft">
          <SlidersHorizontal size={16} /> Filter
        </button>
        <div className="view-toggle">
          <button className="toggle-active">
            <LayoutDashboard size={16} />
          </button>
          <button>
            <ClipboardList size={16} />
          </button>
        </div>
      </div>
      {isPatients ? (
        <div className="patient-table surface">
          <div className="table-header">
            <span>Patient</span>
            <span>Condition</span>
            <span>Last visit</span>
            <span>Status</span>
            <span />
          </div>
          {doctorPatients.map((patient) => (
            <div className="table-row" key={patient.name}>
              <div className="table-person">
                <Avatar name={patient.name} tone={patient.tone} />
                <span>
                  <b>{patient.name}</b>
                  <small>{patient.detail}</small>
                </span>
              </div>
              <span>{patient.condition}</span>
              <span>{patient.detail.replace("Last visit ", "")}</span>
              <StatusPill
                tone={patient.status === "Stable" ? "green" : "orange"}
              >
                {patient.status}
              </StatusPill>
              <button className="icon-button">
                <MoreHorizontal size={18} />
              </button>
            </div>
          ))}
        </div>
      ) : isRecords || isPrescriptions ? (
        <div className="record-grid">
          {appointmentData === null && <div className="empty-state surface">Loading records...</div>}
          {(appointmentData || [])
            .filter((appointment) => appointment.prescription || appointment.medicines?.length)
            .map((appointment) => (
              <div className="surface record-card" key={appointment._id}>
                <span className="record-icon">
                  {createElement(isPrescriptions ? ClipboardList : FileText, { size: 19 })}
                </span>
                <span className="record-type">{isPrescriptions ? "Prescription" : "Visit record"}</span>
                <h3>{isPrescriptions ? `Prescription from ${role === "doctor" ? appointment.userId?.name || "patient" : appointment.doctorId?.userId?.name || "doctor"}` : `Visit on ${appointment.date}`}</h3>
                <p>{appointment.prescription || "Medicines prescribed during this visit."}</p>
                <small>{appointment.date} · {appointment.time}</small>
              </div>
            ))}
          {appointmentData !== null && !(appointmentData || []).some((appointment) => appointment.prescription || appointment.medicines?.length) && <div className="empty-state surface">No medical records or prescriptions are available yet.</div>}
        </div>
      ) : (
        <div className="appointment-list-page">
          {appointmentData === null && <div className="empty-state surface">Loading appointments...</div>}
          {liveAppointments.map((appointment) => (
              <AppointmentCard
                appointment={appointment}
                onCancel={role === "patient" ? handleCancelAppointment : undefined}
                onPay={role === "patient" ? handlePayAppointment : undefined}
                key={appointment._id || `${appointment.doctor.name}-${appointment.date}-${appointment.time}`}
              />
            ))}
          {appointmentData !== null && !liveAppointments.length && <div className="empty-state surface">No appointments found.</div>}
        </div>
      )}
    </div>
  );
}

function ProfilePageLegacy({ role }) {
  const isDoctor = role === "doctor";
  return (
    <div className="page page-enter">
      <PageHeader
        eyebrow="Account settings"
        title={isDoctor ? "Doctor profile" : "Your profile"}
        subtitle="Manage your personal details and preferences."
        action={{ label: "Edit profile", icon: <Settings size={16} /> }}
      />
      <section className="profile-hero surface">
        <div className="profile-cover" />
        <div className="profile-hero-content">
          <Avatar
            name={isDoctor ? "Maya Patel" : "Olivia Bennett"}
            image={isDoctor ? doctors[0].image : undefined}
            size="xlarge"
          />
          <div>
            <span className="verified">
              <ShieldCheck size={14} /> Verified{" "}
              {isDoctor ? "provider" : "member"}
            </span>
            <h2>{isDoctor ? "Dr. Maya Patel" : "Olivia Bennett"}</h2>
            <p>
              {isDoctor
                ? "Cardiology · Heart & vascular care"
                : "Patient since March 2023 · New York, NY"}
            </p>
          </div>
          <div className="profile-hero-actions">
            <button className="button button-soft">Share profile</button>
            <button className="button button-primary">Edit details</button>
          </div>
        </div>
      </section>
      <div className="profile-columns">
        <section className="surface details-card">
          <div className="section-heading">
            <div>
              <h2>Personal information</h2>
              <p>Private details only visible to your care team</p>
            </div>
            <button className="icon-button">
              <MoreHorizontal size={18} />
            </button>
          </div>
          {[
            ["Full name", isDoctor ? "Dr. Maya Patel" : "Olivia Bennett"],
            [
              "Email address",
              isDoctor ? "maya.patel@careflow.com" : "olivia.bennett@email.com",
            ],
            ["Phone number", "+1 (212) 555-0182"],
            ["Date of birth", isDoctor ? "14 March 1982" : "24 June 1991"],
            ["Location", "New York, United States"],
          ].map(([label, value]) => (
            <div className="detail-row" key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </div>
          ))}
        </section>
        <section className="surface details-card">
          <div className="section-heading">
            <div>
              <h2>{isDoctor ? "Practice details" : "Health preferences"}</h2>
              <p>
                {isDoctor
                  ? "Information shared with patients"
                  : "Help us personalize your experience"}
              </p>
            </div>
          </div>
          {(isDoctor
            ? [
                ["Specialty", "Cardiology"],
                ["License number", "MD-482910"],
                ["Experience", "12 years"],
                ["Consultation fee", "$120 / visit"],
              ]
            : [
                ["Primary physician", "Dr. Maya Patel"],
                ["Blood type", "O positive"],
                ["Emergency contact", "James Bennett"],
                ["Insurance", "Aetna Health"],
              ]
          ).map(([label, value]) => (
            <div className="detail-row" key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

function ProfilePage({ role, user, onUserUpdate }) {
  const isDoctor = role === "doctor";
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    dateOfBirth: user?.dateOfBirth || "",
    gender: user?.gender || "",
    address: user?.address || "",
  });

  useEffect(() => {
    setForm({
      name: user?.name || "",
      phone: user?.phone || "",
      dateOfBirth: user?.dateOfBirth || "",
      gender: user?.gender || "",
      address: user?.address || "",
    });
  }, [user]);

  const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return setError("Name is required.");
    setSaving(true);
    setError("");
    try {
      const { data } = await api.put("/auth/profile", form);
      onUserUpdate(data);
      setEditing(false);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  };
  const displayName = user?.name?.trim() || "there";

  return (
    <div className="page page-enter">
      <PageHeader eyebrow="Account settings" title={isDoctor ? "Doctor profile" : "Your profile"} subtitle="Manage your personal details and preferences." action={{ label: editing ? "Cancel editing" : "Edit profile", icon: <Settings size={16} /> }} onAction={() => { setEditing((current) => !current); setError(""); }} />
      <section className="profile-hero surface">
        <div className="profile-cover" />
        <div className="profile-hero-content">
          <Avatar name={displayName} image={user?.profilePhoto || undefined} size="xlarge" />
          <div><span className="verified"><ShieldCheck size={14} /> Verified {isDoctor ? "provider" : "member"}</span><h2>{displayName}</h2><p>{user?.email || "No email address"}</p></div>
          <div className="profile-hero-actions"><button className="button button-soft">Share profile</button><button className="button button-primary" onClick={() => setEditing(true)}>Edit details</button></div>
        </div>
      </section>
      <div className="profile-columns">
        <section className="surface details-card">
          <div className="section-heading"><div><h2>Personal information</h2><p>Changes are saved to your account.</p></div></div>
          {editing ? <form className="profile-edit-form" onSubmit={save}>
            {error && <div className="auth-error">{error}</div>}
            <div className="profile-edit-grid">
              <label>Full name<input className="form-input" value={form.name} onChange={(event) => updateField("name", event.target.value)} /></label>
              <label>Phone number<input className="form-input" value={form.phone} onChange={(event) => updateField("phone", event.target.value)} placeholder="+1 212 555 0182" /></label>
              <label>Date of birth<input className="form-input" type="date" value={form.dateOfBirth} onChange={(event) => updateField("dateOfBirth", event.target.value)} /></label>
              <label>Gender<select className="form-input" value={form.gender} onChange={(event) => updateField("gender", event.target.value)}><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="non-binary">Non-binary</option></select></label>
            </div>
            <label>Address<textarea className="form-input" rows="3" value={form.address} onChange={(event) => updateField("address", event.target.value)} placeholder="Your address" /></label>
            <div className="profile-save-actions"><button type="button" className="button button-soft" onClick={() => setEditing(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button></div>
          </form> : [
            ["Full name", displayName], ["Email address", user?.email || "—"], ["Phone number", user?.phone || "Not added"], ["Date of birth", user?.dateOfBirth || "Not added"], ["Address", user?.address || "Not added"],
          ].map(([label, value]) => <div className="detail-row" key={label}><span>{label}</span><b>{value}</b></div>)}
        </section>
        <section className="surface details-card"><div className="section-heading"><div><h2>{isDoctor ? "Practice details" : "Account details"}</h2><p>Information from your current account.</p></div></div><div className="detail-row"><span>Role</span><b>{user?.role || "—"}</b></div><div className="detail-row"><span>Gender</span><b>{user?.gender || "Not added"}</b></div><div className="detail-row"><span>Member since</span><b>Active account</b></div></section>
      </div>
    </div>
  );
}
function LoginScreen({ onEnter, onGoogleAuth, onDoctorApplicationSuccess, error }) {
  const [role, setRole] = useState("patient");
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState("");
  const [customGoogleName, setCustomGoogleName] = useState("");
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [googleDoctorData, setGoogleDoctorData] = useState(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetSuccessNotice, setResetSuccessNotice] = useState("");

  // Patient registration email OTP verification state
  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpNotice, setOtpNotice] = useState("");
  const [otpError, setOtpError] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const toggleMode = (newMode) => {
    setMode(newMode);
    setEmailVerified(false);
    setVerificationToken("");
    setOtpSent(false);
    setOtp("");
    setOtpError("");
    setOtpNotice("");
    setConfirmPassword("");
    setLocalError("");
  };

  const handleSendOtp = async () => {
    setOtpError("");
    setOtpNotice("");
    setLocalError("");
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setOtpError("Please enter a valid email address first.");
      return;
    }
    setSendingOtp(true);
    try {
      const { data } = await api.post("/auth/send-registration-otp", { email: trimmedEmail });
      setOtpSent(true);
      setOtpNotice(data.message || `Verification code sent to ${trimmedEmail}!`);
      setResendTimer(45);
    } catch (err) {
      setOtpError(err.response?.data?.message || "Failed to send verification code. Please try again.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError("");
    setOtpNotice("");
    setLocalError("");
    if (!otp.trim() || otp.trim().length !== 6) {
      setOtpError("Please enter the 6-digit code sent to your email.");
      return;
    }
    setVerifyingOtp(true);
    try {
      const { data } = await api.post("/auth/verify-registration-otp", {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      setEmailVerified(true);
      setVerificationToken(data.verificationToken || "");
      setOtpNotice("Email verified successfully! You can now set your password.");
      setOtpSent(false);
    } catch (err) {
      setOtpError(err.response?.data?.message || "Incorrect verification code. Please try again.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleGoogleCallback = async (authPayload) => {
    if (!onGoogleAuth) return;
    const res = await onGoogleAuth(authPayload);
    if (res?.requiresDoctorApplication) {
      setGoogleDoctorData(res.googleData);
      setShowDoctorModal(true);
    }
  };

  // Automatically detect Chrome profile Google Account using Google One Tap
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    const setupGoogle = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) {
              handleGoogleCallback({ credential: response.credential, role, mode });
            }
          },
          auto_select: false,
          cancel_on_tap_outside: false,
        });

        // Trigger Google One Tap to detect active Chrome profile
        window.google.accounts.id.prompt();

        // Also render the official Google personalized button if container exists
        const targetBtn = document.getElementById("google-official-btn");
        if (targetBtn) {
          window.google.accounts.id.renderButton(targetBtn, {
            theme: "outline",
            size: "large",
            width: targetBtn.offsetWidth || 340,
            text: mode === "signin" ? "signin_with" : "signup_with",
            shape: "rectangular",
          });
        }
      }
    };

    if (window.google?.accounts?.id) {
      setupGoogle();
    } else {
      const timer = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(timer);
          setupGoogle();
        }
      }, 400);
      return () => clearInterval(timer);
    }
  }, [role, mode, onGoogleAuth]);

  const submit = async () => {
    setLocalError("");
    if (mode === "signup" && role === "patient") {
      if (!name.trim()) {
        setLocalError("Please enter your full name.");
        return;
      }
      if (!emailVerified) {
        setLocalError("Please click Verify and enter the OTP sent to your email before setting a password.");
        return;
      }
      if (!password || password.length < 6) {
        setLocalError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setLocalError("Passwords do not match.");
        return;
      }
    }
    setSubmitting(true);
    try {
      await onEnter({ mode, role, name, email, password, verificationToken });
    } finally {
      setSubmitting(false);
    }
  };

  const triggerGoogleSignIn = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (clientId && window.google?.accounts?.id) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          handleGoogleCallback({ credential: response.credential, role, mode });
        },
      });
      window.google.accounts.id.prompt();
    } else {
      setShowGoogleModal(true);
    }
  };

  const handleSelectGoogleAccount = async (account) => {
    setShowGoogleModal(false);
    setSubmitting(true);
    try {
      if (onGoogleAuth) {
        const res = await onGoogleAuth({
          email: account.email,
          name: account.name,
          profilePhoto: account.photo || "",
          googleId: account.googleId,
          role,
          mode,
        });
        if (res?.requiresDoctorApplication) {
          setGoogleDoctorData(res.googleData);
          setShowDoctorModal(true);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-visual">
        <div className="login-brand">
          <span className="brand-mark">
            <HeartPulse size={21} />
          </span>
          care<span>flow</span>
        </div>
        <div className="login-quote">
          <Sparkles size={20} />
          <h1>Better care starts with a better experience.</h1>
          <p>
            One calm, connected place for every part of your healthcare journey.
          </p>
        </div>
        <div className="login-stat">
          <b>98.7%</b>
          <span>patient satisfaction</span>
          <div className="login-avatars">
            {doctors.slice(0, 3).map((doctor) => (
              <Avatar
                key={doctor.name}
                name={doctor.name}
                image={doctor.image}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="login-form-wrap">
        <div className="login-form">
          <div className="mobile-login-logo">
            <span className="brand-mark">
              <HeartPulse size={21} />
            </span>
            care<span>flow</span>
          </div>
          <span className="eyebrow">{mode === "signin" ? "Welcome back" : "Join careflow"}</span>
          <h2>{mode === "signin" ? "Sign in to careflow" : "Create your account"}</h2>
          <p className="login-subtitle">
            {mode === "signin"
              ? "Enter your details to continue your health journey."
              : "Start managing your care in one calm, connected place."}
          </p>
          {error && <div className="auth-error">{error}</div>}
          {localError && <div className="auth-error">{localError}</div>}
          {resetSuccessNotice && (
            <div style={{ padding: "10px 14px", background: "#f0fdf4", border: "1px solid #86efac", color: "#166534", borderRadius: "8px", fontSize: "13px", marginBottom: "14px", fontWeight: "500", display: "flex", alignItems: "center", gap: "8px" }}>
              <ShieldCheck size={16} />
              <span>{resetSuccessNotice}</span>
            </div>
          )}
          <div className="login-role">
            <button
              className={role === "patient" ? "selected" : ""}
              onClick={() => setRole("patient")}
            >
              <UserRound size={17} /> Patient
            </button>
            <button
              className={role === "doctor" ? "selected" : ""}
              onClick={() => setRole("doctor")}
            >
              <Stethoscope size={17} /> Doctor
            </button>
          </div>

          {mode === "signup" && role === "doctor" ? (
            <div style={{ marginTop: "10px", marginBottom: "14px" }}>
              <div style={{ padding: "14px 16px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "10px", marginBottom: "14px", fontSize: "12px", color: "#166534", lineHeight: "1.5" }}>
                <strong>🩺 Medical Board Application Required:</strong> Doctor accounts require administrative review of personal details, medical council registration, qualification certificates, and clinic details before activation.
              </div>
              <button
                type="button"
                className="button button-primary button-wide"
                onClick={() => setShowDoctorModal(true)}
                style={{ background: "#0f766e" }}
              >
                Complete Doctor Verification Application <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <>
              {mode === "signup" && (
                <label>
                  Full name
                  <input
                    className="form-input"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your full name"
                  />
                </label>
              )}

              <label>
                Email address
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    className="form-input"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (emailVerified) {
                        setEmailVerified(false);
                        setVerificationToken("");
                        setOtpSent(false);
                      }
                    }}
                    placeholder={role === "patient" ? "patient@example.com" : "doctor@example.com"}
                    disabled={emailVerified}
                    style={emailVerified ? { backgroundColor: "#f0fdf4", borderColor: "#86efac" } : {}}
                  />
                  {mode === "signup" && role === "patient" && (
                    emailVerified ? (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          background: "#dcfce7",
                          color: "#15803d",
                          padding: "8px 12px",
                          borderRadius: "8px",
                          fontSize: "12px",
                          fontWeight: "600",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <Check size={15} /> Verified
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="button button-soft"
                        onClick={handleSendOtp}
                        disabled={sendingOtp || !email.trim() || otpSent}
                        style={{ whiteSpace: "nowrap", padding: "8px 14px", height: "42px" }}
                      >
                        {sendingOtp ? "Sending..." : "Verify"}
                      </button>
                    )
                  )}
                </div>
              </label>

              {mode === "signup" && role === "patient" && otpSent && !emailVerified && (
                <div
                  style={{
                    background: "#f0fdfa",
                    border: "1px solid #99f6e4",
                    borderRadius: "10px",
                    padding: "14px",
                    marginBottom: "14px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span style={{ fontSize: "12px", fontWeight: "600", color: "#0f766e" }}>
                      Enter 6-digit OTP sent to {email}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtp("");
                        setOtpError("");
                        setOtpNotice("");
                      }}
                      style={{ background: "none", border: "none", color: "#64748b", fontSize: "11px", cursor: "pointer", textDecoration: "underline" }}
                    >
                      Change email
                    </button>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      className="form-input"
                      style={{ letterSpacing: "5px", fontSize: "16px", fontWeight: "bold", textAlign: "center", maxWidth: "160px" }}
                      maxLength={6}
                      placeholder="• • • • • •"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={handleVerifyOtp}
                      disabled={verifyingOtp || otp.length !== 6}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {verifyingOtp ? "Verifying..." : "Confirm OTP"}
                    </button>
                  </div>
                  {otpNotice && (
                    <div style={{ fontSize: "12px", color: "#166534", marginTop: "8px", fontWeight: "500" }}>
                      {otpNotice}
                    </div>
                  )}
                  {otpError && (
                    <div style={{ fontSize: "12px", color: "#dc2626", marginTop: "8px", fontWeight: "500" }}>
                      {otpError}
                    </div>
                  )}
                  <div style={{ marginTop: "10px", fontSize: "12px", color: "#64748b" }}>
                    Didn't receive the email?{" "}
                    <button
                      type="button"
                      disabled={resendTimer > 0 || sendingOtp}
                      onClick={handleSendOtp}
                      style={{
                        background: "none",
                        border: "none",
                        color: resendTimer > 0 ? "#94a3b8" : "#0f766e",
                        fontWeight: "600",
                        cursor: resendTimer > 0 ? "default" : "pointer",
                        padding: 0,
                      }}
                    >
                      {resendTimer > 0 ? `Resend code in ${resendTimer}s` : "Resend code"}
                    </button>
                  </div>
                </div>
              )}

              {mode === "signup" && role === "patient" && !emailVerified ? (
                <div
                  style={{
                    padding: "12px 14px",
                    background: "#f8fafc",
                    border: "1px dashed #cbd5e1",
                    borderRadius: "8px",
                    color: "#64748b",
                    fontSize: "12px",
                    lineHeight: "1.5",
                    margin: "10px 0 16px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <ShieldCheck size={18} style={{ color: "#0f766e", flexShrink: 0 }} />
                  <span>
                    Click <strong>Verify</strong> to receive a one-time code on your Gmail. Once verified, you can set your password.
                  </span>
                </div>
              ) : (
                <>
                  <label>
                    {mode === "signup" ? "Set password" : "Password"}
                    <div className="password-input">
                      <input
                        className="form-input"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Enter password (min 6 characters)"
                      />
                      <span
                        onClick={() => setShowPassword(!showPassword)}
                        style={{ cursor: "pointer", userSelect: "none" }}
                      >
                        {showPassword ? "Hide" : "Show"}
                      </span>
                    </div>
                  </label>

                  {mode === "signup" && (
                    <label>
                      Confirm password
                      <div className="password-input">
                        <input
                          className="form-input"
                          type={showConfirmPassword ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          placeholder="Re-enter your password"
                        />
                        <span
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          style={{ cursor: "pointer", userSelect: "none" }}
                        >
                          {showConfirmPassword ? "Hide" : "Show"}
                        </span>
                      </div>
                    </label>
                  )}
                </>
              )}

              {mode === "signin" && (
                <div className="login-options">
                  <label>
                    <input type="checkbox" defaultChecked /> Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    style={{ background: "none", border: "none", color: "#0284c7", fontWeight: "500", cursor: "pointer", padding: "0" }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                className="button button-primary button-wide"
                onClick={submit}
                disabled={submitting || (mode === "signup" && role === "patient" && !emailVerified)}
                style={{ marginTop: "10px" }}
              >
                {submitting ? "Please wait..." : mode === "signin" ? "Sign in" : "Create account"} <ArrowRight size={16} />
              </button>
            </>
          )}

          <div className="login-divider">
            <span>or</span>
          </div>

          <div id="google-official-btn" style={{ width: "100%", display: "flex", justifyContent: "center", minHeight: import.meta.env.VITE_GOOGLE_CLIENT_ID ? "42px" : "0" }}></div>

          {!import.meta.env.VITE_GOOGLE_CLIENT_ID && (
            <button
              type="button"
              className="button button-google button-wide"
              onClick={triggerGoogleSignIn}
              disabled={submitting}
            >
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              Continue with Google
            </button>
          )}

          <p className="signup-copy">
            {mode === "signin" ? "New to careflow?" : "Already have an account?"}{" "}
            <button onClick={() => toggleMode(mode === "signin" ? "signup" : "signin")}>
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
          <div className="secure-note">
            <ShieldCheck size={15} /> Your health data is protected and
            encrypted
          </div>
        </div>
      </div>

      <DoctorApplicationModal
        isOpen={showDoctorModal}
        onClose={() => {
          setShowDoctorModal(false);
          setGoogleDoctorData(null);
        }}
        onSuccess={(data) => {
          setShowDoctorModal(false);
          setGoogleDoctorData(null);
          if (onDoctorApplicationSuccess) onDoctorApplicationSuccess(data);
        }}
        initialGoogleData={googleDoctorData}
      />

      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        initialEmail={email}
        onPasswordResetSuccess={(resetEmail) => {
          setEmail(resetEmail);
          setResetSuccessNotice(`Password reset successfully for ${resetEmail}! You can now sign in.`);
          setTimeout(() => setResetSuccessNotice(""), 8000);
        }}
      />

      {showGoogleModal && (
        <div className="modal-backdrop" onClick={() => setShowGoogleModal(false)}>
          <div className="surface google-account-modal" onClick={(e) => e.stopPropagation()}>
            <div className="google-modal-header">
              <svg width="22" height="22" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <h3>Google Account</h3>
            </div>
            <p style={{ fontSize: "11px", color: "#64748b", margin: "0 0 12px" }}>
              Sign in to <b>CareFlow</b> as <b>{role === "doctor" ? "Doctor" : "Patient"}</b>
            </p>
            <div className="google-account-list">
              <button
                type="button"
                className="google-account-item"
                onClick={() =>
                  handleSelectGoogleAccount({
                    name: "Ayush Thakur",
                    email: "ayushthakur@gmail.com",
                    googleId: "google_ayush_12345",
                  })
                }
              >
                <div className="google-avatar">A</div>
                <div className="google-account-info">
                  <b>Ayush Thakur</b>
                  <small>ayushthakur@gmail.com</small>
                </div>
              </button>
              <button
                type="button"
                className="google-account-item"
                onClick={() =>
                  handleSelectGoogleAccount({
                    name: "Dr. Ananya Roy",
                    email: "ananya.roy.google@gmail.com",
                    googleId: "google_ananya_67890",
                  })
                }
              >
                <div className="google-avatar" style={{ background: "#0d9488" }}>D</div>
                <div className="google-account-info">
                  <b>Dr. Ananya Roy</b>
                  <small>ananya.roy.google@gmail.com</small>
                </div>
              </button>
            </div>
            <div className="google-custom-input">
              <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>Or enter your Google account:</span>
              <input
                type="text"
                placeholder="Full Name"
                value={customGoogleName}
                onChange={(e) => setCustomGoogleName(e.target.value)}
              />
              <input
                type="email"
                placeholder="Google email (e.g. user@gmail.com)"
                value={customGoogleEmail}
                onChange={(e) => setCustomGoogleEmail(e.target.value)}
              />
              <button
                type="button"
                className="button button-primary button-sm"
                style={{ marginTop: "6px" }}
                disabled={!customGoogleEmail.trim()}
                onClick={() =>
                  handleSelectGoogleAccount({
                    name: customGoogleName.trim() || customGoogleEmail.split("@")[0],
                    email: customGoogleEmail.trim(),
                    googleId: `google_${Date.now()}`,
                  })
                }
              >
                Continue with this account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BookingModal({ doctor, onClose, onSuccess }) {
  const reactNavigate = useNavigate();
  const toYMD = (d) => {
    const y  = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const dayStr = String(d.getDate()).padStart(2, "0");
    return `${y}-${mo}-${dayStr}`;
  };

  const normalizeWorkingDays = (daysList) => {
    const allDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    if (!daysList || !Array.isArray(daysList) || daysList.length === 0) return allDays;
    const isAll = daysList.some((d) => {
      if (!d || typeof d !== "string") return false;
      const s = d.trim().toLowerCase();
      return s.includes("all") || s.includes("every") || s.includes("daily");
    });
    if (isAll) return allDays;
    const DAY_MAP = {
      sun: "Sun", sunday: "Sun",
      mon: "Mon", monday: "Mon",
      tue: "Tue", tuesday: "Tue",
      wed: "Wed", wednesday: "Wed",
      thu: "Thu", thursday: "Thu",
      fri: "Fri", friday: "Fri",
      sat: "Sat", saturday: "Sat",
    };
    const parsed = new Set();
    for (const item of daysList) {
      if (!item || typeof item !== "string") continue;
      const parts = item.split(/[\s,]+/);
      for (const p of parts) {
        const clean = p.trim().toLowerCase();
        if (DAY_MAP[clean]) parsed.add(DAY_MAP[clean]);
        else if (clean.length >= 3 && DAY_MAP[clean.slice(0, 3)]) parsed.add(DAY_MAP[clean.slice(0, 3)]);
      }
    }
    return parsed.size > 0 ? Array.from(parsed) : allDays;
  };

  const workingDays = normalizeWorkingDays(doctor.availableDays);

  const [dates] = useState(() => Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + index);
    return date;
  }));

  const availableDate = (candidate) => {
    const ymd = toYMD(candidate);
    if (doctor.unavailableDates && doctor.unavailableDates.includes(ymd)) return false;
    const day = candidate.toLocaleDateString("en-US", { weekday: "short" });
    return workingDays.includes(day);
  };

  const availableDates = dates.filter(availableDate);
  const firstValidCandidate = availableDates[0];
  const [date, setDate] = useState(firstValidCandidate ? toYMD(firstValidCandidate) : "");
  const [slots, setSlots] = useState([]);
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (firstValidCandidate && !date) {
      setDate(toYMD(firstValidCandidate));
    }
  }, [doctor._id, firstValidCandidate]);

  useEffect(() => {
    if (!date) return;
    setLoading(true);
    setTime("");
    setError("");
    api.get(`/availability/${doctor._id}/slots?date=${date}`)
      .then(({ data }) => setSlots(data.available || []))
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to load available times."))
      .finally(() => setLoading(false));
  }, [date, doctor._id]);

  const confirm = async () => {
    if (!date || !time || !reason.trim()) {
      setError("Choose a date, time, and reason for the visit.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { data: appointment } = await api.post("/appointments", {
        doctorId: doctor._id,
        date,
        time,
        reason: reason.trim(),
      });
      onClose();
      reactNavigate(`/payment/${appointment._id}`, {
        state: {
          doctorName:           doctor.userId?.name || doctor.name?.replace(/^Dr\.\s*/, ""),
          specialization:       doctor.specialization || doctor.specialty,
          consultationFee:      doctor.consultationFee || 500,
          date,
          time,
          reservationExpiresAt: appointment.reservationExpiresAt,
        },
      });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "This appointment could not be booked.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="booking-modal surface" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close icon-button" onClick={onClose}><X size={19} /></button>
        <Avatar name={doctor.name} image={doctor.image} size="large" />
        <span className="verified"><ShieldCheck size={14} /> Verified provider</span>
        <h2>Book with {doctor.name}</h2>
        <p>{doctor.specialty} · {doctor.experience} experience</p>
        {error && <div className="auth-error">{error}</div>}
        <div className="booking-options">
          <b>Select a date</b>
          <div className="booking-dates-grid">
            {availableDates.slice(0, 6).map((candidate) => {
              const value = toYMD(candidate);
              return (
                <button
                  key={value}
                  type="button"
                  className={date === value ? "slot-selected" : ""}
                  onClick={() => setDate(value)}
                >
                  {candidate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                  <small>Available</small>
                </button>
              );
            })}
          </div>
          {availableDates.length === 0 && (
            <p className="text-muted" style={{ fontSize: "0.85rem", marginTop: "0.4rem" }}>
              No upcoming available days found for this doctor.
            </p>
          )}
        </div>
        <div className="booking-options">
          <b>{loading ? "Loading times..." : `Select a time (${slots.length} available)`}</b>
          <div className="booking-slots-container">
            {loading ? (
              <p className="text-muted" style={{ padding: "14px", textAlign: "center", margin: 0, fontSize: "0.85rem" }}>
                Loading available times...
              </p>
            ) : slots.length > 0 ? (
              <div className="booking-slots-grid">
                {slots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={time === slot ? "slot-selected" : ""}
                    onClick={() => setTime(slot)}
                  >
                    <span>{slot}</span>
                    <small>{time === slot ? "Selected" : "Available"}</small>
                  </button>
                ))}
              </div>
            ) : date ? (
              <p className="text-muted" style={{ fontSize: "0.85rem", padding: "14px", textAlign: "center", margin: 0 }}>
                No slots available on this date. Please try another day.
              </p>
            ) : (
              <p className="text-muted" style={{ fontSize: "0.85rem", padding: "14px", textAlign: "center", margin: 0 }}>
                Please select a date first.
              </p>
            )}
          </div>
        </div>
        <textarea
          className="form-input"
          rows="3"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Describe symptoms or reason for the visit"
        />
        <button
          className="button button-primary button-wide"
          onClick={confirm}
          disabled={saving || !date || !time}
        >
          {saving ? "Reserving slot..." : "Confirm & Proceed to Payment"} <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

const helpArticles = [
  { category: "Appointments", question: "How do I book an appointment?", answer: "Open Find Doctors, choose a verified specialist, select an available date and time, then confirm the reason for your visit." },
  { category: "Appointments", question: "How do I cancel an appointment?", answer: "Open Appointments from the sidebar, choose the appointment, and use its cancellation action when the appointment is still eligible for cancellation." },
  { category: "Appointments", question: "How do I reschedule an appointment?", answer: "Open the appointment details and choose another available slot. If rescheduling is not available for that appointment, contact support below." },
  { category: "Appointments", question: "Where can I see my upcoming appointments?", answer: "Your next visit appears on the Dashboard. You can see the complete history in Appointments." },
  { category: "Doctors & Specialists", question: "How do I find a specialist?", answer: "Use Find Doctors to search by name or specialty, then filter the directory to narrow your results." },
  { category: "Medical Records", question: "How can I view my medical records?", answer: "Open Medical Records from the sidebar. Prescriptions and visit records appear there when they have been added by your care team." },
  { category: "Medical Records", question: "How do I upload a medical document?", answer: "Document uploads are currently available to verified doctors for KYC review. Contact support if you need help with a patient document." },
  { category: "Medical Records", question: "How can I download a prescription?", answer: "Open the prescription from Medical Records and use the document link provided by your care team." },
  { category: "Medicines", question: "How do medication reminders work?", answer: "Prescribed medicines appear in Medication reminders. Use the check control when you take a medicine; the status is saved for today." },
  { category: "Medicines", question: "How do I mark a medicine as taken?", answer: "Click the check control beside the medicine on your Dashboard. The status is saved to your account and restored when you refresh." },
  { category: "Payments & Billing", question: "How do I complete payment?", answer: "Open the pending appointment and choose Complete Payment. The available payment methods are shown on the payment screen." },
  { category: "Account & Profile", question: "How do I edit my profile?", answer: "Open your profile from the top-right menu or sidebar, choose Edit profile, update your details, and save." },
  { category: "Account & Profile", question: "How do I log out?", answer: "Open the top-right profile menu and choose Logout. Your session is cleared and protected pages will return you to login." },
  { category: "Technical Support", question: "The application is not working", answer: "Refresh the page, check that the backend is running, and contact support with the page and action that failed." },
  { category: "Technical Support", question: "I am having trouble logging in", answer: "Check your email and password, then try again. If the problem continues, send support your account email without sharing your password." },
  { category: "Technical Support", question: "I am not receiving notifications", answer: "Check your browser notification permissions and review the Notifications panel in the top bar." },
];

function HelpCenter({ navigate }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All topics");
  const [openQuestion, setOpenQuestion] = useState(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitState, setSubmitState] = useState({ loading: false, error: "", success: "" });
  const categories = ["All topics", ...new Set(helpArticles.map((article) => article.category))];
  const visibleArticles = helpArticles.filter((article) => {
    const matchesCategory = category === "All topics" || article.category === category;
    const searchable = `${article.category} ${article.question} ${article.answer}`.toLowerCase();
    return matchesCategory && searchable.includes(query.toLowerCase());
  });
  const submitSupport = async (event) => {
    event.preventDefault();
    if (!subject.trim() || !message.trim()) {
      setSubmitState({ loading: false, error: "Add a subject and message before submitting.", success: "" });
      return;
    }
    setSubmitState({ loading: true, error: "", success: "" });
    try {
      await api.post("/support", { subject: subject.trim(), message: message.trim() });
      setSubject("");
      setMessage("");
      setSubmitState({ loading: false, error: "", success: "Your support request has been sent." });
    } catch (error) {
      setSubmitState({ loading: false, error: error.response?.data?.message || "Unable to send your request right now.", success: "" });
    }
  };
  return <div className="page page-enter help-center-page">
    <div className="help-center-top"><PageHeader eyebrow="Support center" title="How can we help?" subtitle="Find clear answers about appointments, medicines, records, and your account." /><button className="button button-soft" onClick={() => navigate("Dashboard")}><ChevronLeft size={16} /> Back to dashboard</button></div>
    <div className="help-search"><Search size={20} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search help articles..." /></div>
    <div className="help-layout"><aside className="surface help-categories"><h2>Topics</h2>{categories.map((item) => <button key={item} className={category === item ? "help-category-active" : ""} onClick={() => setCategory(item)}>{item}<ChevronRight size={15} /></button>)}</aside><section className="help-content"><div className="section-heading"><div><h2>{query ? `Search results for “${query}”` : category}</h2><p>{visibleArticles.length} helpful article{visibleArticles.length === 1 ? "" : "s"}</p></div></div><div className="faq-list">{visibleArticles.map((article) => <div className={`faq-item ${openQuestion === article.question ? "faq-open" : ""}`} key={article.question}><button onClick={() => setOpenQuestion(openQuestion === article.question ? null : article.question)}><span><small>{article.category}</small><b>{article.question}</b></span><Plus size={17} /></button>{openQuestion === article.question && <p>{article.answer}</p>}</div>)}{!visibleArticles.length && <div className="surface help-empty">No help articles match your search.</div>}</div></section></div>
    <section className="surface support-form-card"><div><span className="eyebrow">Still need help?</span><h2>Contact Support</h2><p>Tell us what happened and our care team will review your request.</p></div><form onSubmit={submitSupport}><label>Subject<input className="form-input" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="What can we help with?" /></label><label>Message<textarea className="form-input" rows="4" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Describe the issue or question" /></label>{submitState.error && <div className="auth-error">{submitState.error}</div>}{submitState.success && <div className="support-success"><Check size={15} /> {submitState.success}</div>}<button className="button button-primary" disabled={submitState.loading}>{submitState.loading ? "Sending..." : "Submit request"} <ArrowRight size={16} /></button></form></section>
  </div>;
}

function WorkspaceApp() {
  const { user, login, register, loginWithGoogle, submitDoctorApplication, logout, updateUser, loading: authLoading } = useAuth();
  const [authError, setAuthError] = useState("");
  const [active, setActive] = useState("Dashboard");
  const [activeDoctorId, setActiveDoctorId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [bookingDoctor, setBookingDoctor] = useState(null);
  const [toast, setToast] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [incomingEmergencyCall, setIncomingEmergencyCall] = useState(null);
  const dismissedCallIdsRef = useRef(new Set());
  const role = user?.role === "doctor" ? "doctor" : user?.role === "admin" ? "admin" : "patient";

  const handleGoogleAuth = async (googleData) => {
    setAuthError("");
    try {
      const res = await loginWithGoogle(googleData);
      if (res?.requiresDoctorApplication) {
        return res;
      }
      setActive("Dashboard");
      return res;
    } catch (error) {
      setAuthError(typeof error === "string" ? error : "Google authentication failed.");
    }
  };

  const handleDoctorApplicationSuccess = (doctorData) => {
    submitDoctorApplication(doctorData);
  };

  useEffect(() => {
    if (!user) return undefined;
    const refreshUnread = () =>
      api
        .get("/messages/unread-count")
        .then(({ data }) => setUnreadCount(data.count || 0))
        .catch(() => setUnreadCount(0));
    refreshUnread();
    const interval = setInterval(refreshUnread, 5000);
    return () => clearInterval(interval);
  }, [user, role]);

  const rememberDismissedCall = (callIdToDismiss) => {
    const id = String(callIdToDismiss || "");
    if (!id) return;
    if (dismissedCallIdsRef.current.size > 100) {
      dismissedCallIdsRef.current.clear();
    }
    dismissedCallIdsRef.current.add(id);
  };

  // Real-time emergency call handling for doctors:
  // Socket.io push for instant ringing + REST polling as a reliability fallback
  useEffect(() => {
    if (!user) return undefined;
    const socket = connectSocket();
    if (!socket) return undefined;

    if (user.role !== "doctor") return undefined;

    // A call pushed by socket is kept for a short grace window so polling
    // has time to see it in the database; after that, polling is the truth.
    let lastSocketPush = 0;

    const onIncoming = (msg) => {
      const id = String(msg?.callId || "");
      if (!id || dismissedCallIdsRef.current.has(id)) return;
      lastSocketPush = Date.now();
      setIncomingEmergencyCall((prev) =>
        prev && String(prev._id) === id
          ? prev
          : {
              _id: msg.callId,
              patient: msg.patient || {},
              symptoms: msg.symptoms || "Acute Emergency Medical Consultation",
              startTime: new Date().toISOString(),
              status: "calling",
            }
      );
    };

    const onEnded = (msg) => {
      const id = String(msg?.callId || "");
      if (!id) return;
      rememberDismissedCall(id);
      setIncomingEmergencyCall((prev) => {
        if (!prev) return null;
        return String(prev._id) === id ? null : prev;
      });
    };

    socket.on("emergency:incoming", onIncoming);
    socket.on("call:ended", onEnded);

    const checkIncomingCall = () => {
      api
        .get("/emergency/doctor/active-call")
        .then(({ data }) => {
          if (data?.hasIncomingCall && data?.call) {
            const id = String(data.call._id || "");
            if (!id || dismissedCallIdsRef.current.has(id)) {
              return;
            }
            setIncomingEmergencyCall((prev) => {
              if (prev && String(prev._id) === id && prev.status === data.call.status) {
                return prev;
              }
              return data.call;
            });
          } else {
            setIncomingEmergencyCall((prev) => {
              // Don't clear a call the socket just pushed if polling hasn't caught up
              if (
                prev &&
                prev._id &&
                !dismissedCallIdsRef.current.has(String(prev._id)) &&
                Date.now() - lastSocketPush < 10000
              ) {
                return prev;
              }
              return null;
            });
          }
        })
        .catch(() => {});
    };

    checkIncomingCall();
    const emergencyInterval = setInterval(checkIncomingCall, 4000);
    return () => {
      clearInterval(emergencyInterval);
      socket.off("emergency:incoming", onIncoming);
      socket.off("call:ended", onEnded);
    };
  }, [user]);

  const navigate = (screen, params = {}) => {
    setActive(screen);
    if (params?.doctorId) {
      setActiveDoctorId(params.doctorId);
    } else {
      setActiveDoctorId(null);
    }
    setSidebarOpen(false);
  };
  const handleAuth = async ({ mode, role: requestedRole, name, email, password, verificationToken }) => {
    setAuthError("");
    if (!email.trim() || !password.trim() || (mode === "signup" && !name.trim())) {
      setAuthError("Please complete all required fields.");
      return;
    }
    try {
      if (mode === "signin") {
        await login(email.trim(), password, requestedRole);
      } else {
        await register(name.trim(), email.trim(), password, requestedRole, verificationToken);
      }
      setActive("Dashboard");
    } catch (error) {
      setAuthError(typeof error === "string" ? error : "Unable to complete authentication.");
    }
  };
  const handleSearch = (query) => {
    const normalized = query.toLowerCase();
    if (normalized.includes("doctor") || normalized.includes("specialist")) {
      navigate("Find Doctors");
    } else if (normalized.includes("message") || normalized.includes("chat")) {
      navigate("Messages");
    } else if (normalized.includes("medicine") || normalized.includes("pill")) {
      navigate("Medicines");
    } else if (normalized.includes("appointment") || normalized.includes("visit")) {
      navigate("Appointments");
    }
  };
  const content = useMemo(() => {
    if (active === "Dashboard")
      return role === "patient" ? (
        <PatientDashboard navigate={navigate} user={user} />
      ) : (
        <DoctorDashboard navigate={navigate} />
      );
    if (active === "Emergency Care") return <EmergencyCarePage navigate={navigate} />;
    if (active === "Work Profile & Duty")
      return (
        <DoctorWorkProfile
          onToast={(msg) => {
            setToast(msg);
            setTimeout(() => setToast(""), 4000);
          }}
        />
      );
    if (active === "Find Doctors")
      return <FindDoctors onBook={setBookingDoctor} />;
    if (active === "Medicines") return <MedicinesPage navigate={navigate} />;
    if (active === "Messages")
      return (
        <MessagesPage
          initialDoctorId={activeDoctorId}
          onUnreadChange={setUnreadCount}
        />
      );
    if (active === "Profile") return <ProfilePage role={role} user={user} onUserUpdate={updateUser} />;
    if (active === "Help Center") return <HelpCenter navigate={navigate} />;
    if (active === "Medical Records") return <HealthRecordsPage />;
    return <ListPage screen={active} role={role} navigate={navigate} />;
  }, [active, activeDoctorId, role, updateUser, user]);
  if (authLoading)
    return <div className="auth-loading">Loading your care workspace...</div>;
  if (!user)
    return (
      <LoginScreen
        onEnter={handleAuth}
        onGoogleAuth={handleGoogleAuth}
        onDoctorApplicationSuccess={handleDoctorApplicationSuccess}
        error={authError}
      />
    );
  if (user.role === "admin") {
    return (
      <div className="admin-session">
        <button className="button button-primary admin-logout" onClick={logout}><LogOut size={16} /> Log out</button>
        <AdminDashboardLegacy />
      </div>
    );
  }
  if (user.role === "doctor" && (user.verificationStatus === "pending" || user.verificationStatus === "rejected")) {
    return (
      <DoctorApplicationStatus user={user} onLogout={logout} onRefreshUser={updateUser} />
    );
  }
  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <Sidebar
        role={role}
        active={active}
        onNavigate={navigate}
        open={sidebarOpen}
        collapsed={sidebarCollapsed}
        onClose={() => {
          setSidebarOpen(false);
          if (window.innerWidth > 840) setSidebarCollapsed(true);
        }}
        onLogout={logout}
        onHelp={() => navigate("Help Center")}
        unreadCount={unreadCount}
      />
      <main className="main-area">
        <Topbar
          role={role}
          user={user}
          onMenu={() => {
            if (window.innerWidth <= 840) {
              setSidebarOpen((prev) => !prev);
            } else {
              setSidebarCollapsed((prev) => !prev);
            }
          }}
          onNotifications={() => setNotifications(!notifications)}
          onSearch={handleSearch}
          onLogout={logout}
          onNavigate={navigate}
        />
        <div className="content-wrap">{content}</div>
      </main>
      {notifications && (
        <div className="notification-popover surface">
          <div className="section-heading">
            <div>
              <h3>Notifications</h3>
              <p>3 updates for you</p>
            </div>
            <button
              className="icon-button"
              onClick={() => setNotifications(false)}
            >
              <X size={17} />
            </button>
          </div>
          <button className="notification-item" onClick={() => { setNotifications(false); navigate("Appointments"); }}>
            <span className="notification-dot mint">
              <CalendarDays size={15} />
            </span>
            <p>
              <b>Appointment confirmed</b>
              <small>
                Your visit with Dr. Maya Patel is confirmed for Tuesday.
              </small>
            </p>
          </button>
          <button className="notification-item" onClick={() => { setNotifications(false); navigate("Medicines"); }}>
            <span className="notification-dot peach">
              <Pill size={15} />
            </span>
            <p>
              <b>Medication reminder</b>
              <small>It is time to take your Atorvastatin.</small>
            </p>
          </button>
          <button className="notification-item" onClick={() => { setNotifications(false); navigate("Medical Records"); }}>
            <span className="notification-dot blue">
              <FileText size={15} />
            </span>
            <p>
              <b>New record available</b>
              <small>Your ECG report has been added to medical records.</small>
            </p>
          </button>
        </div>
      )}
      {bookingDoctor && (
        <BookingModal
          doctor={bookingDoctor}
          onClose={() => setBookingDoctor(null)}
          onSuccess={(message) => {
            setBookingDoctor(null);
            setToast(message);
            setTimeout(() => setToast(""), 3500);
          }}
        />
      )}
      {toast && (
        <div className="toast">
          <span>
            <Check size={16} />
          </span>
          {toast}
          <button onClick={() => setToast("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {incomingEmergencyCall && (
        <DoctorIncomingEmergencyModal
          key={incomingEmergencyCall._id}
          incomingCall={incomingEmergencyCall}
          onDismiss={() => {
            rememberDismissedCall(incomingEmergencyCall._id);
            setIncomingEmergencyCall(null);
          }}
          onCallEnded={() => {
            rememberDismissedCall(incomingEmergencyCall._id);
            setIncomingEmergencyCall(null);
            setToast("Emergency consultation concluded.");
            setTimeout(() => setToast(""), 4000);
          }}
        />
      )}
      <AiDoctorAssistant onBookDoctor={setBookingDoctor} />
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/doctors/:id" element={<DoctorProfile />} />
        <Route
          path="/payment/:appointmentId"
          element={<ProtectedRoute allowedRoles={["patient"]}><PaymentPage /></ProtectedRoute>}
        />
        <Route
          path="/patient-dashboard"
          element={<ProtectedRoute allowedRoles={["patient"]}><PatientDashboardLegacy /></ProtectedRoute>}
        />
        <Route
          path="/doctor-dashboard"
          element={<ProtectedRoute allowedRoles={["doctor"]}><DoctorDashboardLegacy /></ProtectedRoute>}
        />
        <Route
          path="/admin-dashboard"
          element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboardLegacy /></ProtectedRoute>}
        />
        <Route path="*" element={<WorkspaceApp />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

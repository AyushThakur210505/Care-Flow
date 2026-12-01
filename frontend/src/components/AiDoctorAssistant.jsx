import React, { useState, useRef, useEffect } from 'react';
import { 
  Bot, 
  Sparkles, 
  X, 
  Send, 
  Calendar, 
  MapPin, 
  AlertTriangle, 
  CheckCircle2, 
  ExternalLink, 
  ChevronRight, 
  Stethoscope, 
  Navigation, 
  RefreshCw,
  Info
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';
import './AiDoctorAssistant.css';

const QUICK_PROMPTS = [
  'Severe stomach burning and persistent acid reflux',
  'Chest pain and palpitations during walking',
  'Painless growing lump on neck with night sweats',
  'Severe migraine headache with blurred vision',
  'Sharp knee pain and joint swelling after running',
  'Itchy red skin rash spreading on arms'
];

export default function AiDoctorAssistant({ onBookDoctor }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'ai',
      text: 'Hello! I am **CareFlow AI**, your clinical triage assistant. Tell me what symptoms or health concerns you are experiencing, and I will provide immediate precautions, recommend the appropriate specialist, and connect you with enrolled doctors or nearby hospitals.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [activeMapQuery, setActiveMapQuery] = useState(null);
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();

  // Scroll to bottom on new messages
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, loading]);

  // Try to detect user location gently in background
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
        },
        () => {
          // Location denied or unavailable; defaults gracefully to 'near me'
        },
        { timeout: 8000 }
      );
    }
  }, []);

  const handleSend = async (queryText) => {
    const textToSend = (queryText || input).trim();
    if (!textToSend || loading) return;

    const userMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const response = await api.post('/ai/triage', {
        query: textToSend,
        userLocation: userLocation || { city: 'near me' }
      });

      const { triage, enrolledDoctors, googleMaps } = response.data;

      const aiMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        triage,
        enrolledDoctors: enrolledDoctors || [],
        googleMaps,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (err) {
      console.error('AI Triage error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'ai',
          text: 'I apologize, but I could not process your query at this moment. Please check your connection or contact our clinic directly.',
          isError: true,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleBookingClick = (doctor) => {
    if (onBookDoctor) {
      onBookDoctor(doctor);
    } else {
      navigate(`/doctors/${doctor._id}`);
    }
  };

  const getUrgencyClass = (urgency) => {
    switch (urgency?.toLowerCase()) {
      case 'emergency':
      case 'high':
        return 'urgency-high';
      case 'moderate':
        return 'urgency-moderate';
      default:
        return 'urgency-low';
    }
  };

  return (
    <div className="ai-assistant-container">
      {/* Floating Trigger Button */}
      {!isOpen && (
        <button 
          className="ai-floating-trigger"
          onClick={() => setIsOpen(true)}
          title="CareFlow AI Clinical Assistant"
          aria-label="Open AI Doctor Assistant"
        >
          <div className="trigger-icon-pulse"></div>
          <Sparkles className="sparkle-badge" size={14} />
          <Bot size={26} />
          <span className="trigger-label">AI Doctor & Triage</span>
        </button>
      )}

      {/* Main Chat Window */}
      {isOpen && (
        <div className="ai-chat-card surface">
          {/* Header */}
          <div className="ai-chat-header">
            <div className="ai-header-info">
              <div className="ai-avatar-badge">
                <Bot size={20} />
              </div>
              <div>
                <div className="ai-title-row">
                  <h3>CareFlow AI Assistant</h3>
                  <span className="ai-status-pill">Triage & Maps</span>
                </div>
                <p>Precautions, Specialist Selection & Booking</p>
              </div>
            </div>
            <button 
              className="ai-close-button" 
              onClick={() => setIsOpen(false)}
              aria-label="Close Assistant"
            >
              <X size={18} />
            </button>
          </div>

          {/* Quick Symptoms Chips */}
          <div className="ai-quick-symptoms">
            <span className="quick-label">Try symptoms:</span>
            <div className="chips-scroll">
              {QUICK_PROMPTS.map((prompt, idx) => (
                <button 
                  key={idx} 
                  className="symptom-chip"
                  onClick={() => handleSend(prompt)}
                  disabled={loading}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Messages Stream */}
          <div className="ai-messages-stream">
            {messages.map((msg) => (
              <div key={msg.id} className={`ai-message-row ${msg.sender === 'user' ? 'msg-user' : 'msg-ai'}`}>
                {msg.sender === 'ai' && (
                  <div className="ai-msg-avatar">
                    <Stethoscope size={16} />
                  </div>
                )}
                
                <div className="ai-msg-bubble">
                  {/* Plain Text / Welcome Message */}
                  {msg.text && (
                    <div className="ai-text-content">
                      <p>{msg.text.replace(/\*\*(.*?)\*\*/g, '$1')}</p>
                    </div>
                  )}

                  {/* Structured AI Triage Response */}
                  {msg.triage && (
                    <div className="ai-triage-card">
                      {/* Specialist Recommendation Header */}
                      <div className="triage-top-banner">
                        <div className="specialist-highlight">
                          <small>Recommended Specialist</small>
                          <h4>{msg.triage.recommendedSpecialty}</h4>
                        </div>
                        <span className={`urgency-pill ${getUrgencyClass(msg.triage.urgency)}`}>
                          {msg.triage.urgency ? `${msg.triage.urgency.toUpperCase()} PRIORITY` : 'EVALUATION'}
                        </span>
                      </div>

                      {/* Clinical Assessment */}
                      {msg.triage.summary && (
                        <div className="triage-assessment">
                          <Info size={16} className="info-icon" />
                          <p>{msg.triage.summary}</p>
                        </div>
                      )}

                      {/* Immediate Precautions */}
                      {msg.triage.precautions && msg.triage.precautions.length > 0 && (
                        <div className="triage-section">
                          <h5>Immediate Precautions</h5>
                          <ul className="precautions-list">
                            {msg.triage.precautions.map((item, pIdx) => (
                              <li key={pIdx}>
                                <CheckCircle2 size={14} className="check-icon" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Clinical Advice */}
                      {msg.triage.advice && (
                        <div className="triage-advice-box">
                          <b>Doctor's Advice:</b> {msg.triage.advice}
                        </div>
                      )}

                      {/* CareFlow Enrolled Doctors Section */}
                      <div className="enrolled-doctors-section">
                        <div className="section-title-row">
                          <div className="title-with-badge">
                            <Calendar size={16} />
                            <h5>Enrolled {msg.triage.recommendedSpecialty}s</h5>
                          </div>
                          <span className="badge-count">{msg.enrolledDoctors.length} Available</span>
                        </div>

                        {msg.enrolledDoctors.length > 0 ? (
                          <div className="enrolled-doctors-list">
                            {msg.enrolledDoctors.map((doc) => (
                              <div key={doc._id} className="enrolled-doctor-card">
                                <div className="doctor-card-main">
                                  <div className="doctor-thumb">
                                    {doc.profilePhoto ? (
                                      <img src={doc.profilePhoto} alt={doc.name} />
                                    ) : (
                                      <div className="doctor-initials">
                                        {doc.name.replace('Dr. ', '').charAt(0)}
                                      </div>
                                    )}
                                  </div>
                                  <div className="doctor-meta">
                                    <h6>{doc.name}</h6>
                                    <p className="specialty-text">{doc.specialization} • {doc.experience} yrs exp</p>
                                    <p className="hospital-text">🏥 {doc.hospitalAffiliation}</p>
                                    <div className="fee-row">
                                      <span>Consultation: <b>₹{doc.consultationFee}</b></span>
                                    </div>
                                  </div>
                                </div>
                                <div className="doctor-actions">
                                  <button 
                                    className="btn-book-slot"
                                    onClick={() => handleBookingClick(doc)}
                                  >
                                    <Calendar size={14} />
                                    Book Appointment
                                  </button>
                                  <button 
                                    className="btn-view-profile"
                                    onClick={() => navigate(`/doctors/${doc._id}`)}
                                  >
                                    Profile <ChevronRight size={14} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="no-enrolled-box">
                            <p>No verified {msg.triage.recommendedSpecialty} is currently taking online bookings on CareFlow.</p>
                            <span className="no-enrolled-hint">Use Google Maps below to locate verified offline hospitals nearby.</span>
                          </div>
                        )}
                      </div>

                      {/* Google Maps Nearby Hospitals Section */}
                      {msg.googleMaps && (
                        <div className="maps-recommendation-section">
                          <div className="maps-header">
                            <div className="title-with-badge">
                              <MapPin size={16} className="pin-icon" />
                              <h5>Nearby Hospitals & Specialists</h5>
                            </div>
                            <span className="maps-tag">Google Maps</span>
                          </div>

                          <p className="maps-desc">
                            Locate top-rated clinics and hospitals with <b>{msg.triage.recommendedSpecialty}</b> departments near you:
                          </p>

                          <div className="maps-action-buttons">
                            <a 
                              href={msg.googleMaps.deepLink}
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="btn-google-maps"
                            >
                              <Navigation size={15} />
                              Open in Google Maps & Get Directions
                              <ExternalLink size={13} />
                            </a>

                            <button 
                              className="btn-map-embed-toggle"
                              onClick={() => setActiveMapQuery(
                                activeMapQuery === msg.googleMaps.searchQuery ? null : msg.googleMaps.searchQuery
                              )}
                            >
                              {activeMapQuery === msg.googleMaps.searchQuery ? 'Hide Map Preview' : 'Show Map on Screen'}
                            </button>
                          </div>

                          {/* Interactive Google Map Preview */}
                          {activeMapQuery === msg.googleMaps.searchQuery && (
                            <div className="embedded-map-container">
                              <iframe
                                title="Google Maps Hospital Search"
                                width="100%"
                                height="220"
                                style={{ border: 0, borderRadius: '8px' }}
                                loading="lazy"
                                src={`https://maps.google.com/maps?q=${encodeURIComponent(msg.googleMaps.searchQuery)}&t=&z=13&ie=UTF8&iwloc=&output=embed`}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Disclaimer */}
                      <div className="triage-disclaimer">
                        <AlertTriangle size={12} />
                        <small>{msg.triage.disclaimer}</small>
                      </div>
                    </div>
                  )}

                  <span className="msg-time">{msg.time}</span>
                </div>
              </div>
            ))}

            {/* Loading Indicator */}
            {loading && (
              <div className="ai-message-row msg-ai">
                <div className="ai-msg-avatar">
                  <Stethoscope size={16} />
                </div>
                <div className="ai-msg-bubble loading-bubble">
                  <RefreshCw size={16} className="spinner-icon" />
                  <span>Analyzing symptoms & matching specialists...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Box */}
          <form 
            className="ai-chat-input-area"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input 
              type="text" 
              placeholder="Describe your symptoms (e.g. stomach pain, chest heaviness)..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              className="ai-input"
            />
            <button 
              type="submit" 
              className="ai-send-btn" 
              disabled={loading || !input.trim()}
              aria-label="Send"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

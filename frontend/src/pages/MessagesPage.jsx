import { useState, useEffect, useRef, useMemo } from 'react';
import {
  MessageCircle,
  Send,
  Search,
  Plus,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  User,
  ShieldCheck,
  MoreVertical,
  X,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import '../MedicinesMessages.css';

// Helper to format timestamps cleanly (e.g. "10:32 AM", "Yesterday", "Sep 29")
function formatMessageTime(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();

  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return 'Yesterday';
  }

  const isThisYear = date.getFullYear() === now.getFullYear();
  if (isThisYear) {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

// Detailed time for chat bubble
function formatBubbleTime(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// Date separator text
function getDateDividerText(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();

  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return 'Yesterday';

  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export default function MessagesPage({ initialDoctorId = null, onUnreadChange }) {
  const { user } = useAuth();
  const isDoctorRole = user?.role === 'doctor';

  const [conversations, setConversations] = useState(null);
  const [selectedConv, setSelectedConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [loadingConv, setLoadingConv] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  // New Chat Modal
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [contactSearch, setContactSearch] = useState('');
  const [loadingContacts, setLoadingContacts] = useState(false);

  const messagesEndRef = useRef(null);

  const scrollToBottom = (smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  };

  // Load conversations
  const loadConversations = async (silent = false) => {
    if (!silent) setLoadingConv(true);
    try {
      const { data } = await api.get('/messages/conversations');
      const list = Array.isArray(data) ? data : [];
      setConversations(list);
      setError('');

      // Notify parent about total unread
      const totalUnread = list.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
      if (onUnreadChange) onUnreadChange(totalUnread);

      return list;
    } catch (err) {
      console.error('Failed to load conversations:', err);
      if (!silent) setError('Unable to load conversations.');
      return [];
    } finally {
      if (!silent) setLoadingConv(false);
    }
  };

  // Initial load
  useEffect(() => {
    loadConversations().then((list) => {
      // If initial doctor ID was passed or default first conversation
      if (initialDoctorId && list.length) {
        const found = list.find((c) => (c.doctor?._id || c.id) === initialDoctorId);
        if (found) setSelectedConv(found);
      } else if (!selectedConv && list.length > 0) {
        // Desktop default: open first conversation
        setSelectedConv(list[0]);
      }
    });

    // Background polling every 5 seconds
    const interval = setInterval(() => {
      loadConversations(true);
    }, 5000);

    return () => clearInterval(interval);
  }, [initialDoctorId]);

  // Load messages when selected conversation changes
  useEffect(() => {
    if (!selectedConv) {
      setMessages([]);
      return;
    }

    const participantId = isDoctorRole
      ? selectedConv.patient?._id || selectedConv.id
      : selectedConv.doctor?._id || selectedConv.id;

    if (!participantId) return;

    let isSubscribed = true;

    const fetchMessages = async (silent = false) => {
      if (!silent) setLoadingMessages(true);
      try {
        const { data } = await api.get(`/messages/${participantId}`);
        if (isSubscribed) {
          setMessages(Array.isArray(data) ? data : []);
          if (!silent) {
            setTimeout(() => scrollToBottom(false), 50);
          }

          // Clear unread count in local state
          setConversations((prev) =>
            (prev || []).map((c) =>
              c.id === selectedConv.id ? { ...c, unreadCount: 0 } : c
            )
          );
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
        if (!silent && isSubscribed) setError('Failed to load messages.');
      } finally {
        if (!silent && isSubscribed) setLoadingMessages(false);
      }
    };

    fetchMessages(false);

    // Poll current conversation messages
    const pollInterval = setInterval(() => {
      fetchMessages(true);
    }, 4000);

    return () => {
      isSubscribed = false;
      clearInterval(pollInterval);
    };
  }, [selectedConv, isDoctorRole]);

  // Send message
  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    const text = draft.trim();
    if (!text || !selectedConv || sending) return;

    const participantId = isDoctorRole
      ? selectedConv.patient?._id || selectedConv.id
      : selectedConv.doctor?._id || selectedConv.id;

    if (!participantId) return;

    setSending(true);
    setDraft('');

    try {
      const { data } = await api.post(`/messages/${participantId}`, { text });

      // Add to messages stream
      setMessages((prev) => [...prev, data]);
      setTimeout(() => scrollToBottom(true), 50);

      // Update conversation in list
      setConversations((prev) => {
        const list = (prev || []).map((c) =>
          c.id === selectedConv.id
            ? { ...c, lastMessage: text, lastMessageAt: new Date().toISOString() }
            : c
        );
        return list.sort(
          (a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0)
        );
      });
    } catch (err) {
      console.error('Failed to send message:', err);
      setDraft(text); // restore draft
      setError(err.response?.data?.message || 'Failed to send message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  // Open New Chat Modal
  const handleOpenNewChat = async () => {
    setShowNewChatModal(true);
    setLoadingContacts(true);
    setContactSearch('');
    try {
      const { data } = await api.get('/messages/contacts');
      setContacts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load contacts:', err);
      setContacts([]);
    } finally {
      setLoadingContacts(false);
    }
  };

  // Start new conversation from contact
  const handleSelectContact = (contact) => {
    const existing = (conversations || []).find(
      (c) => (c.doctor?._id || c.patient?._id || c.id) === contact.id
    );

    if (existing) {
      setSelectedConv(existing);
    } else {
      // Create local conversation placeholder
      const newConv = isDoctorRole
        ? {
            id: contact.id,
            participantType: 'patient',
            patient: contact,
            lastMessage: '',
            lastMessageAt: new Date().toISOString(),
            unreadCount: 0,
          }
        : {
            id: contact.id,
            participantType: 'doctor',
            doctor: {
              _id: contact.id,
              name: contact.name,
              specialization: contact.specialization,
              experience: contact.experience,
              profilePhoto: contact.profilePhoto || '',
            },
            lastMessage: '',
            lastMessageAt: new Date().toISOString(),
            unreadCount: 0,
          };

      setConversations((prev) => [newConv, ...(prev || [])]);
      setSelectedConv(newConv);
    }

    setShowNewChatModal(false);
  };

  // Filter conversations
  const filteredConversations = useMemo(() => {
    if (!conversations) return [];
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase();
    return conversations.filter((c) => {
      const name = isDoctorRole ? c.patient?.name : c.doctor?.name;
      const spec = isDoctorRole ? c.patient?.email : c.doctor?.specialization;
      const last = c.lastMessage;
      return (
        name?.toLowerCase().includes(q) ||
        spec?.toLowerCase().includes(q) ||
        last?.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery, isDoctorRole]);

  // Filter contacts in modal
  const filteredContacts = useMemo(() => {
    if (!contactSearch.trim()) return contacts;
    const q = contactSearch.toLowerCase();
    return contacts.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.specialization?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q)
    );
  }, [contacts, contactSearch]);

  const participantName = isDoctorRole
    ? selectedConv?.patient?.name || 'Patient'
    : `Dr. ${selectedConv?.doctor?.name || 'Doctor'}`;

  const participantSubtitle = isDoctorRole
    ? selectedConv?.patient?.email || 'Patient'
    : selectedConv?.doctor?.specialization || 'Specialist';

  return (
    <div className="page page-enter messages-wrapper">
      {/* Page Header */}
      <div className="page-header" style={{ marginBottom: '16px' }}>
        <div>
          <span className="eyebrow">Secure Communication</span>
          <h1>Messages</h1>
          <p>
            {isDoctorRole
              ? 'Connect directly with your patients regarding ongoing treatments.'
              : 'Directly communicate with your doctors and verified care team specialists.'}
          </p>
        </div>
        <button
          className="button button-primary"
          onClick={handleOpenNewChat}
          id="btn-new-conversation"
        >
          <Plus size={16} /> New Conversation
        </button>
      </div>

      {error && (
        <div className="auth-error flex items-center justify-between">
          <span>{error}</span>
          <button className="icon-button" onClick={() => setError('')}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Two-Panel Layout */}
      <div className={`messages-two-panel ${selectedConv ? 'chat-active' : ''}`}>
        {/* Left Panel: Conversation List */}
        <div className="conversation-side-panel">
          <div className="conv-panel-header">
            <b>
              Conversations
              <span className="conv-count-badge">
                {conversations ? conversations.length : 0}
              </span>
            </b>
            <button
              className="icon-button"
              onClick={handleOpenNewChat}
              title="Start new conversation"
              aria-label="Start new conversation"
            >
              <Plus size={17} />
            </button>
          </div>

          {/* Search Box */}
          <div className="conv-search-box">
            <div className="directory-search" style={{ height: '34px' }}>
              <Search size={14} />
              <input
                placeholder={isDoctorRole ? 'Search patients...' : 'Search doctors...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  className="icon-button"
                  style={{ width: '20px', height: '20px' }}
                  onClick={() => setSearchQuery('')}
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Conversations List */}
          <div className="conv-list-scroll">
            {loadingConv && conversations === null && (
              <div style={{ padding: '24px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '11px' }}>
                Loading conversations...
              </div>
            )}

            {!loadingConv && conversations && conversations.length === 0 && (
              <div style={{ padding: '40px 16px', textAlign: 'center', color: '#64748b' }}>
                <MessageCircle size={32} style={{ color: '#cbd5e1', margin: '0 auto 8px' }} />
                <b style={{ display: 'block', fontSize: '13px', color: 'var(--ink)' }}>No conversations yet.</b>
                <p style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px', marginBottom: '12px' }}>
                  {isDoctorRole
                    ? 'Messages from your patients will appear here.'
                    : 'Start a message with a doctor to discuss your health.'}
                </p>
                <button
                  className="button button-soft button-sm"
                  onClick={handleOpenNewChat}
                >
                  <Plus size={13} /> {isDoctorRole ? 'Message Patient' : 'Message Doctor'}
                </button>
              </div>
            )}

            {!loadingConv && filteredConversations.map((conv) => {
              const isSelected = selectedConv?.id === conv.id;
              const name = isDoctorRole
                ? conv.patient?.name || 'Patient'
                : `Dr. ${conv.doctor?.name || 'Doctor'}`;
              const sub = isDoctorRole
                ? conv.patient?.email || ''
                : conv.doctor?.specialization || '';
              const unread = conv.unreadCount || 0;

              return (
                <button
                  key={conv.id}
                  className={`conv-item-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedConv(conv)}
                >
                  <div className="conv-avatar-wrap">
                    <div
                      className="avatar avatar-medium"
                      style={{
                        background: isSelected ? 'var(--teal-soft)' : '#f1f5f9',
                        color: 'var(--teal-dark)',
                        fontWeight: 700,
                      }}
                    >
                      {name
                        .replace('Dr. ', '')
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <span className="conv-online-dot" />
                  </div>

                  <div className="conv-info">
                    <div className="conv-top-line">
                      <span className="conv-doctor-name">{name}</span>
                      <span className="conv-time">{formatMessageTime(conv.lastMessageAt)}</span>
                    </div>
                    <span className="conv-specialty">{sub}</span>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span className={`conv-last-msg ${unread > 0 ? 'has-unread' : ''}`}>
                        {conv.lastMessage || 'Start a conversation'}
                      </span>
                      {unread > 0 && <span className="conv-unread-pill">{unread}</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Chat Stream & Compose */}
        <div className="chat-main-panel">
          {selectedConv ? (
            <>
              {/* Header */}
              <div className="chat-panel-header">
                <div className="chat-header-doctor-info">
                  {/* Mobile Back Button */}
                  <button
                    className="chat-back-btn"
                    onClick={() => setSelectedConv(null)}
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft size={16} />
                  </button>

                  <div className="conv-avatar-wrap">
                    <div
                      className="avatar avatar-medium"
                      style={{ background: 'var(--teal-soft)', color: 'var(--teal-dark)', fontWeight: 700 }}
                    >
                      {participantName
                        .replace('Dr. ', '')
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <span className="conv-online-dot" />
                  </div>

                  <div className="chat-header-text">
                    <h3>
                      {participantName}
                      <ShieldCheck size={14} style={{ color: 'var(--teal)' }} title="Verified Doctor" />
                    </h3>
                    <p>{participantSubtitle}</p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '10px',
                      color: '#15803d',
                      background: '#dcfce7',
                      padding: '3px 8px',
                      borderRadius: '99px',
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e' }} />
                    Active now
                  </span>
                </div>
              </div>

              {/* Messages Stream */}
              <div className="chat-messages-stream">
                {loadingMessages && (
                  <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '11px', padding: '20px' }}>
                    Loading conversation...
                  </div>
                )}

                {!loadingMessages && messages.length === 0 && (
                  <div
                    style={{
                      margin: 'auto',
                      textAlign: 'center',
                      padding: '30px',
                      color: '#64748b',
                      maxWidth: '340px',
                    }}
                  >
                    <div
                      style={{
                        width: '50px',
                        height: '50px',
                        borderRadius: '50%',
                        background: 'var(--teal-soft)',
                        color: 'var(--teal)',
                        display: 'grid',
                        placeItems: 'center',
                        margin: '0 auto 12px',
                      }}
                    >
                      <Sparkles size={24} />
                    </div>
                    <b style={{ color: 'var(--ink)', fontSize: '14px', display: 'block' }}>
                      No messages yet
                    </b>
                    <p style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                      Start your conversation with {participantName}. Share questions or health updates.
                    </p>
                  </div>
                )}

                {messages.map((msg, index) => {
                  const isYou =
                    msg.senderId?._id === user?._id ||
                    msg.senderId === user?._id ||
                    (isDoctorRole ? msg.senderId?.role === 'doctor' : msg.senderId?.role === 'patient');

                  // Check if date separator is needed
                  const prevMsg = messages[index - 1];
                  const showDateSep =
                    !prevMsg ||
                    new Date(prevMsg.createdAt).toDateString() !==
                      new Date(msg.createdAt).toDateString();

                  return (
                    <div key={msg._id || index} style={{ display: 'contents' }}>
                      {showDateSep && (
                        <span className="chat-date-separator">
                          {getDateDividerText(msg.createdAt)}
                        </span>
                      )}

                      <div className={`msg-row ${isYou ? 'msg-you' : 'msg-them'}`}>
                        {!isYou && (
                          <div
                            className="avatar"
                            style={{
                              width: '28px',
                              height: '28px',
                              fontSize: '10px',
                              background: '#e2e8f0',
                              color: 'var(--ink)',
                              flexShrink: 0,
                            }}
                          >
                            {participantName
                              .replace('Dr. ', '')
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                        )}

                        <div className="msg-bubble">
                          <p style={{ margin: 0 }}>{msg.text}</p>
                          <div className="msg-meta">
                            <span>{formatBubbleTime(msg.createdAt)}</span>
                            {isYou && (
                              <CheckCheck
                                size={12}
                                style={{ color: msg.readAt ? '#99f6e4' : 'rgba(255,255,255,0.7)' }}
                                title={msg.readAt ? 'Read' : 'Delivered'}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Compose Bar */}
              <form className="chat-compose-area" onSubmit={handleSendMessage}>
                <input
                  className="chat-compose-input"
                  placeholder={`Type a message to ${participantName}...`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  disabled={sending}
                  id="input-chat-message"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  className="chat-send-btn"
                  disabled={!draft.trim() || sending}
                  title="Send message"
                  aria-label="Send message"
                  id="btn-send-message"
                >
                  <Send size={16} />
                </button>
              </form>
            </>
          ) : (
            /* Desktop Empty Placeholder */
            <div
              style={{
                margin: 'auto',
                textAlign: 'center',
                padding: '40px 20px',
                color: '#64748b',
                maxWidth: '360px',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '20px',
                  background: 'var(--teal-soft)',
                  color: 'var(--teal)',
                  display: 'grid',
                  placeItems: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <MessageCircle size={32} />
              </div>
              <h3 style={{ fontSize: '16px', color: 'var(--ink)', margin: '0 0 6px' }}>
                Select a conversation
              </h3>
              <p style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.5, margin: 0 }}>
                Choose a conversation from the left panel or start a new message with a doctor.
              </p>
              <button
                className="button button-primary"
                onClick={handleOpenNewChat}
                style={{ marginTop: '16px' }}
              >
                <Plus size={15} /> Start New Conversation
              </button>
            </div>
          )}
        </div>
      </div>

      {/* New Conversation Modal */}
      {showNewChatModal && (
        <div className="modal-overlay" onClick={() => setShowNewChatModal(false)}>
          <div
            className="med-modal-container"
            style={{ width: 'min(100%, 460px)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="med-modal-header">
              <div>
                <h2>{isDoctorRole ? 'Message a Patient' : 'Message a Doctor'}</h2>
                <p>
                  {isDoctorRole
                    ? 'Select a patient from your appointments to start a chat.'
                    : 'Choose a verified specialist to start a secure conversation.'}
                </p>
              </div>
              <button
                className="icon-button"
                onClick={() => setShowNewChatModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="directory-search" style={{ marginBottom: '12px' }}>
              <Search size={15} />
              <input
                placeholder="Search by name or specialization..."
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                autoFocus
              />
            </div>

            <div className="contacts-modal-list">
              {loadingContacts && (
                <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '11px' }}>
                  Loading available doctors...
                </div>
              )}

              {!loadingContacts && filteredContacts.length === 0 && (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '12px' }}>
                  No doctors found matching your search.
                </div>
              )}

              {!loadingContacts &&
                filteredContacts.map((contact) => (
                  <button
                    key={contact.id}
                    className="contact-select-row"
                    onClick={() => handleSelectContact(contact)}
                  >
                    <div className="contact-select-info">
                      <div
                        className="avatar"
                        style={{ background: 'var(--teal-soft)', color: 'var(--teal-dark)', fontWeight: 700 }}
                      >
                        {contact.name
                          .replace('Dr. ', '')
                          .split(' ')
                          .map((n) => n[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="contact-select-text">
                        <b>{isDoctorRole ? contact.name : `Dr. ${contact.name}`}</b>
                        <small>{contact.specialization || contact.email}</small>
                      </div>
                    </div>
                    <span className="button button-soft button-sm">
                      Chat <MessageCircle size={13} />
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

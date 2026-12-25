import React, { useState } from 'react';

export default function Sidebar({
  isOpen,
  isCollapsed,
  onClose,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  onClearHistory,
  onDeleteSession,
  persona,
  onPersonaChange,
  user,
  onOpenAuth,
  onLogout,
  onQuickStockSearch
}) {
  const [stockInput, setStockInput] = useState('');

  const personas = [
    { id: 'assistant', label: '🤖 AXON Core', desc: 'General Conversational AI' },
    { id: 'financial', label: '📈 Stock Analyst', desc: 'Technical & Rule Analysis' },
    { id: 'coder', label: '💻 Code Expert', desc: 'Engineering & Refactoring' },
    { id: 'concise', label: '⚡ Direct Mode', desc: 'Succinct & Direct' },
  ];

  const handleStockSubmit = (e) => {
    e.preventDefault();
    if (stockInput.trim()) {
      onQuickStockSearch(stockInput.trim().toUpperCase());
      setStockInput('');
      if (onClose) onClose();
    }
  };

  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} />}
      <aside className={`sidebar ${isOpen ? 'open' : ''} ${isCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-brand">
          <div className="axon-logo">A</div>
          <div className="brand-text">
            <h2>AXON</h2>
            <span>AI ENGINE v1.0</span>
          </div>
        </div>

        <div className="sidebar-top">
          <button className="new-chat-btn" onClick={onNewChat}>
            <span className="btn-icon">+</span> New Chat
          </button>
        </div>

        {/* Quick Stock Analysis Search */}
        <div className="sidebar-section">
          <div className="section-title">Stock Analysis Tool</div>
          <form onSubmit={handleStockSubmit} className="stock-quick-form">
            <input
              type="text"
              placeholder="Ticker e.g. AAPL, NVDA"
              value={stockInput}
              onChange={(e) => setStockInput(e.target.value)}
            />
            <button type="submit">Analyze</button>
          </form>
        </div>

        {/* Persona Picker */}
        <div className="sidebar-section">
          <div className="section-title">AXON Persona</div>
          <div className="persona-picker">
            {personas.map((p) => (
              <button
                key={p.id}
                className={`persona-card ${persona === p.id ? 'active' : ''}`}
                aria-pressed={persona === p.id}
                onClick={() => onPersonaChange(p.id)}
              >
                <div className="persona-name">{p.label}</div>
                <div className="persona-desc">{p.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Sessions */}
        <div className="sidebar-section sessions-section">
          <div className="section-header">
            <span className="section-title">Recent Chats</span>
            {activeSessionId && (
              <button
                className="clear-history-btn"
                onClick={onClearHistory}
                title="Clear current session messages"
              >
                Clear History
              </button>
            )}
          </div>

          <div className="session-list">
            {sessions.length === 0 ? (
              <div className="empty-sessions">No conversations yet</div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className={`session-item ${s.id === activeSessionId ? 'active' : ''}`}
                  onClick={() => onSelectSession(s.id)}
                >
                  <span className="chat-icon">💬</span>
                  <span className="session-title-text">{s.title}</span>
                  <button
                    className="delete-session-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(s.id);
                    }}
                    title="Delete Chat"
                  >
                    🗑️
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Footer Profile */}
        <div className="sidebar-footer">
          {user ? (
            <div className="user-profile">
              <div className="user-avatar">{user.username.charAt(0).toUpperCase()}</div>
              <div className="user-info">
                <div className="user-name">{user.username}</div>
                <div className="user-email">{user.email}</div>
              </div>
              <button className="logout-btn" onClick={onLogout} title="Log Out">
                🚪
              </button>
            </div>
          ) : (
            <div className="guest-profile">
              <div className="guest-info">
                <span className="guest-badge">Guest Session</span>
                <p>Sign in to sync your document chats</p>
              </div>
              <button className="login-trigger-btn" onClick={onOpenAuth}>
                Log In / Register
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

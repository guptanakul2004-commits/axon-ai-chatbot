import React from 'react';

export default function Header({
  onToggleSidebar,
  activeSessionTitle,
  persona,
  user,
  onOpenAuth,
  onLogout,
  onExportChat,
  onClearHistory,
  activeDoc,
  onRemoveDoc
}) {
  const getPersonaLabel = (p) => {
    switch (p) {
      case 'financial': return '📈 Stock Analyst';
      case 'coder': return '💻 Code Expert';
      case 'concise': return '⚡ Direct Mode';
      default: return '🤖 AXON Core';
    }
  };

  return (
    <header className="chat-header">
      <div className="header-left">
        <button className="icon-btn sidebar-toggle" onClick={onToggleSidebar} title="Toggle Sidebar">
          ☰
        </button>
        <div className="header-title-group">
          <h1>{activeSessionTitle || 'AXON AI Chat'}</h1>
          <span className="persona-badge">{getPersonaLabel(persona)}</span>
          {activeDoc && (
            <div className="attached-doc-badge">
              <span>📄 {activeDoc.originalName}</span>
              <button onClick={onRemoveDoc} title="Detach Document">✕</button>
            </div>
          )}
        </div>
      </div>

      <div className="header-actions">
        <button className="action-btn" onClick={onClearHistory} title="Clear history of active chat">
          🗑️ Clear Chat
        </button>

        <button className="action-btn" onClick={onExportChat} title="Export chat history as Markdown">
          📥 Export
        </button>

        {user ? (
          <div className="user-badge" title={`Logged in as ${user.username}`}>
            <span className="user-initial">{user.username.charAt(0).toUpperCase()}</span>
            <button className="header-logout-btn" onClick={onLogout}>
              Logout
            </button>
          </div>
        ) : (
          <button className="auth-btn" onClick={onOpenAuth}>
            Sign In
          </button>
        )}
      </div>
    </header>
  );
}

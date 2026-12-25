import { useState, useRef, useEffect, useCallback } from 'react';
import './App.css';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import ChatMessage from './components/ChatMessage';
import DocumentUploader from './components/DocumentUploader';
import AuthModal from './components/AuthModal';

const API_BASE = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '')).replace(/\/$/, '');
const authHeaders = () => ({ Authorization: `Bearer ${sessionStorage.getItem('axon_token') || ''}` });

export default function App() {
  const [user, setUser] = useState(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isUploaderOpen, setIsUploaderOpen] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeDoc, setActiveDoc] = useState(null);

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: "Hello! I am AXON, your AI conversational & analytical engine. You can ask queries, upload files (PDF, DOCX, TXT, CSV) for contextual discussion, or analyze stock market technicals."
    }
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [persona, setPersona] = useState('assistant');
  const bottomRef = useRef(null);

  // Check auth user on mount
  useEffect(() => {
    const token = sessionStorage.getItem('axon_token');
    if (token) {
      fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data && data.user) {
            setUser(data.user);
          } else {
            sessionStorage.removeItem('axon_token');
          }
        })
        .catch(() => {});
    }
  }, []);

  // Fetch session history
  const fetchSessions = useCallback(async () => {
    const token = sessionStorage.getItem('axon_token');
    if (!token || !API_BASE) { setSessions([]); return; }
    try {
      const res = await fetch(`${API_BASE}/api/sessions?persona=${encodeURIComponent(persona)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch (err) {
      console.error('Failed to load AXON sessions:', err);
    }
  }, [persona]);

  useEffect(() => {
    fetchSessions();
  }, [user, fetchSessions]);

  // Load specific session messages
  const loadSessionMessages = async (sessionId) => {
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`, {headers: authHeaders()});
      if (res.ok) {
        const data = await res.json();
        setActiveSessionId(sessionId);
        if (data.persona) setPersona(data.persona);
        setActiveDoc(null);
        setMessages(
          data.messages && data.messages.length > 0
            ? data.messages
            : [{ role: 'assistant', text: 'AXON session initialized. How can I assist you?' }]
        );
      }
    } catch (err) {
      console.error('Failed to load session:', err);
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Each persona has its own session list and conversation workspace.
  const handlePersonaChange = (nextPersona) => {
    if (nextPersona === persona) return;
    setPersona(nextPersona);
    setActiveSessionId(null);
    setActiveDoc(null);
    setMessages([{ role: 'assistant', text: `You are now in ${nextPersona} workspace. Start a new conversation or open one of its saved chats.` }]);
    setSidebarOpen(false);
  };

  // Create New Chat
  const handleNewChat = async () => {
    if (!user) { setIsAuthOpen(true); return; }
    const token = sessionStorage.getItem('axon_token');
    try {
      const res = await fetch(`${API_BASE}/api/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ title: 'New Chat', persona })
      });
      if (res.ok) {
        const newSess = await res.json();
        setActiveSessionId(newSess.id);
        setActiveDoc(null);
        setMessages([
          { role: 'assistant', text: 'New AXON conversation started. Ask a question or attach a document.' }
        ]);
        fetchSessions();
      }
    } catch (err) {
      console.error('Failed to create session:', err);
    }
  };

  // Clear History
  const handleClearHistory = async () => {
    if (!activeSessionId) {
      setMessages([
        { role: 'assistant', text: 'Chat history cleared. What would you like to explore next?' }
      ]);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/sessions/${activeSessionId}/clear`, {
        method: 'DELETE', headers: authHeaders()
      });
      if (res.ok) {
        setMessages([
          { role: 'assistant', text: 'Chat history cleared. What would you like to explore next?' }
        ]);
        fetchSessions();
      }
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  };

  // Delete session
  const handleDeleteSession = async (sessionId) => {
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`, {
        method: 'DELETE', headers: authHeaders()
      });
      if (res.ok) {
        if (activeSessionId === sessionId) {
          setActiveSessionId(null);
          setActiveDoc(null);
          setMessages([
            { role: 'assistant', text: 'Session deleted. Ready for your next query.' }
          ]);
        }
        fetchSessions();
      }
    } catch (err) {
      console.error('Failed to delete session:', err);
    }
  };

  // Send Chat Message
  const sendMessage = async (customText = null, overrideStockSymbol = null) => {
    const text = (customText || input).trim();
    if (!text || loading) return;
    if (!user) { setIsAuthOpen(true); return; }
    if (!API_BASE) { setMessages(prev => [...prev,{role:'assistant',text:'Backend deployment URL is not configured.'}]); return; }

    const newMessages = [
      ...messages,
      {
        role: 'user',
        text,
        docInfo: activeDoc ? { filename: activeDoc.originalName } : null,
        timestamp: new Date().toISOString()
      }
    ];

    setMessages(newMessages);
    setInput('');
    setLoading(true);

    const token = sessionStorage.getItem('axon_token');

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message: text,
          session_id: activeSessionId,
          persona,
          history: newMessages.map(m => ({ role: m.role, text: m.text })),
          doc_context: activeDoc,
          stock_symbol: overrideStockSymbol
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Request failed');
      }

      if (data.session_id && data.session_id !== activeSessionId) {
        setActiveSessionId(data.session_id);
      }

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || 'AXON response generated.',
          stockData: data.stock_analysis || null,
          timestamp: new Date().toISOString()
        }
      ]);
      fetchSessions();
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          text: `⚠️ AXON Connection Error: ${err.message}. Please verify the configured backend URL and sign-in.`,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Quick Stock Search Trigger
  const handleQuickStockSearch = (symbol) => {
    sendMessage(`Analyze technical indicators and signals for stock ${symbol}`, symbol);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('axon_token');
    setUser(null);
    setActiveSessionId(null);
    setActiveDoc(null);
    setMessages([
      { role: 'assistant', text: 'You have logged out. Sign in to access private chats.' }
    ]);
  };

  const handleExportChat = () => {
    const md = messages
      .map(m => `### ${m.role === 'user' ? 'User' : 'AXON AI'}\n${m.text}\n`)
      .join('\n---\n\n');

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `axon-chat-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Preset Quick Action Cards
  const quickActions = [
    { title: '📈 Stock Analysis', prompt: 'Analyze technical indicators for AAPL stock.' },
    { title: '📄 Document QA', prompt: 'I want to attach a PDF document and summarize key points.' },
    { title: '💻 Code Generation', prompt: 'Write a Node.js REST API with Express and MongoDB.' },
    { title: '📊 Technical Signals', prompt: 'Explain how RSI, SMA-20, and MACD generate buy/sell signals.' }
  ];

  const activeTitle = sessions.find(s => s.id === activeSessionId)?.title;

  return (
    <div className="chat-app">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={(id) => { loadSessionMessages(id); setSidebarOpen(false); }}
        onNewChat={() => { handleNewChat(); setSidebarOpen(false); }}
        onClearHistory={handleClearHistory}
        onDeleteSession={handleDeleteSession}
        persona={persona}
        onPersonaChange={handlePersonaChange}
        isCollapsed={sidebarCollapsed}
        user={user}
        onOpenAuth={() => setIsAuthOpen(true)}
        onLogout={handleLogout}
        onQuickStockSearch={handleQuickStockSearch}
      />

      <div className="chat-main">
        <Header
          onToggleSidebar={() => {
            if (window.matchMedia('(max-width: 768px)').matches) setSidebarOpen(v => !v);
            else setSidebarCollapsed(v => !v);
          }}
          activeSessionTitle={activeTitle}
          persona={persona}
          user={user}
          onOpenAuth={() => setIsAuthOpen(true)}
          onLogout={handleLogout}
          onExportChat={handleExportChat}
          onClearHistory={handleClearHistory}
          activeDoc={activeDoc}
          onRemoveDoc={() => setActiveDoc(null)}
        />

        <div className="chat-window">
          {messages.map((m, i) => (
            <ChatMessage key={i} message={m} />
          ))}

          {loading && (
            <div className="chat-bubble-wrapper assistant-wrapper">
              <div className="avatar bot-avatar-icon">⚡</div>
              <div className="bubble assistant typing">
                <div className="typing-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                AXON Processing...
              </div>
            </div>
          )}

          {messages.length <= 1 && (
            <div className="quick-prompts-grid">
              {quickActions.map((q, idx) => (
                <button
                  key={idx}
                  className="quick-prompt-card"
                  onClick={() => {
                    if (q.title.includes('Document')) {
                      user ? setIsUploaderOpen(true) : setIsAuthOpen(true);
                    } else {
                      sendMessage(q.prompt);
                    }
                  }}
                >
                  <div className="quick-title">{q.title}</div>
                  <div className="quick-desc">{q.prompt}</div>
                </button>
              ))}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Floating Input Control */}
        <div className="chat-input-wrapper">
          {activeDoc && (
            <div className="input-attached-pill">
              📄 Attached: <strong>{activeDoc.originalName}</strong> ({activeDoc.charCount} chars extracted)
              <button onClick={() => setActiveDoc(null)}>✕ Remove</button>
            </div>
          )}

          <div className="chat-input-row">
            <button
              className="attach-btn"
              onClick={() => user ? setIsUploaderOpen(true) : setIsAuthOpen(true)}
              title="Attach PDF, DOCX, TXT, CSV file"
            >
              📎
            </button>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Message AXON (${persona} mode)...`}
              rows={1}
            />
            <button
              className="send-btn"
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
            >
              Send ➔
            </button>
          </div>
          <div className="input-footer-note">
            AXON Engine • Press <kbd>Enter</kbd> to send, <kbd>Shift + Enter</kbd> for line break
          </div>
        </div>
      </div>

      {isUploaderOpen && (
        <DocumentUploader
          API_BASE={API_BASE}
          onDocumentProcessed={(docData) => setActiveDoc(docData)}
          onClose={() => setIsUploaderOpen(false)}
        />
      )}

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={(userData) => {setUser(userData);setActiveSessionId(null);setActiveDoc(null);setMessages([{role:'assistant',text:'Signed in. Start a private chat.'}]);}}
        API_BASE={API_BASE}
      />
    </div>
  );
}

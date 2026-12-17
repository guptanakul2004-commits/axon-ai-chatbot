require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID: uuidv4 } = require('crypto');

const db = require('./db/init');
const { JWT_SECRET, authenticateToken, requireAuth } = require('./middleware/auth');
const { parseDocument } = require('./services/docParser');
const { analyzeStock } = require('./services/stockAnalyzer');
const { generateAiResponse } = require('./services/aiService');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Setup Multer for document uploads
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10 MB limit
});

// --- AUTH ENDPOINTS ---
app.post('/api/auth/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Username, email, and password are required.' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const cleanEmail = email.toLowerCase().trim();
  const cleanUsername = username.trim();

  db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)', [cleanUsername, cleanEmail], async (err, row) => {
    if (err) return res.status(500).json({ error: 'Database error.' });
    if (row) return res.status(409).json({ error: 'Username or email already registered.' });

    const userId = uuidv4();
    const passwordHash = await bcrypt.hash(password, 10);

    db.run(
      'INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)',
      [userId, cleanUsername, cleanEmail, passwordHash],
      function (insertErr) {
        if (insertErr) return res.status(500).json({ error: 'Failed to create user.' });

        const token = jwt.sign({ id: userId, username: cleanUsername, email: cleanEmail }, JWT_SECRET, { expiresIn: '7d' });
        res.status(201).json({
          token,
          user: { id: userId, username: cleanUsername, email: cleanEmail }
        });
      }
    );
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username/email and password required.' });
  }

  const query = username.includes('@') ? 'SELECT * FROM users WHERE LOWER(email) = LOWER(?)' : 'SELECT * FROM users WHERE LOWER(username) = LOWER(?)';
  const val = username.trim();

  db.get(query, [val], async (err, user) => {
    if (err) return res.status(500).json({ error: 'Database error.' });
    if (!user) return res.status(401).json({ error: 'Invalid username/email or password.' });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Invalid username/email or password.' });

    const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email }
    });
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// --- DOCUMENT PROCESSING ENDPOINT ---
app.post('/api/document/upload', authenticateToken, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  try {
    const parsed = await parseDocument(req.file.path, req.file.originalname);
    const docId = uuidv4();
    const userId = req.user ? req.user.id : null;
    const sessionId = req.body.session_id || null;

    db.run(
      `INSERT INTO uploaded_documents (id, session_id, user_id, filename, original_name, mime_type, extracted_text, char_count) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [docId, sessionId, userId, req.file.filename, req.file.originalname, req.file.mimetype, parsed.text, parsed.charCount]
    );

    res.json({
      id: docId,
      filename: req.file.originalname,
      charCount: parsed.charCount,
      type: parsed.type,
      preview: parsed.text.slice(0, 300) + (parsed.text.length > 300 ? '...' : ''),
      extractedText: parsed.text,
      text: parsed.text
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- STOCK ANALYSIS ENDPOINT ---
app.get('/api/stock/analyze', async (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) {
    return res.status(400).json({ error: 'Stock symbol parameter required (e.g. ?symbol=AAPL).' });
  }

  try {
    const analysis = await analyzeStock(symbol);
    res.json(analysis);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CHAT SESSIONS & HISTORY ---
app.get('/api/sessions', authenticateToken, (req, res) => {
  const userId = req.user ? req.user.id : null;
  const sql = userId
    ? 'SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC'
    : 'SELECT * FROM chat_sessions WHERE user_id IS NULL ORDER BY updated_at DESC';

  db.all(sql, userId ? [userId] : [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to load sessions.' });
    res.json({ sessions: rows || [] });
  });
});

app.post('/api/sessions', authenticateToken, (req, res) => {
  const userId = req.user ? req.user.id : null;
  const title = (req.body.title || 'New Chat').trim();
  const sessionId = uuidv4();

  db.run(
    'INSERT INTO chat_sessions (id, user_id, title) VALUES (?, ?, ?)',
    [sessionId, userId, title],
    function (err) {
      if (err) return res.status(500).json({ error: 'Failed to create chat session.' });
      res.status(201).json({ id: sessionId, title, created_at: new Date().toISOString() });
    }
  );
});

app.get('/api/sessions/:id', (req, res) => {
  const sessionId = req.params.id;
  db.all('SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC', [sessionId], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to load messages.' });
    const messages = (rows || []).map(r => ({
      id: r.id,
      role: r.role,
      text: r.text,
      stockData: r.has_stock_analysis ? JSON.parse(r.stock_data) : null,
      docInfo: r.has_document ? JSON.parse(r.doc_info) : null,
      timestamp: r.created_at
    }));
    res.json({ messages });
  });
});

app.delete('/api/sessions/:id', (req, res) => {
  const sessionId = req.params.id;
  db.run('DELETE FROM messages WHERE session_id = ?', [sessionId]);
  db.run('DELETE FROM chat_sessions WHERE id = ?', [sessionId]);
  res.json({ message: 'Session deleted successfully.' });
});

app.delete('/api/sessions/:id/clear', (req, res) => {
  const sessionId = req.params.id;
  db.run('DELETE FROM messages WHERE session_id = ?', [sessionId]);
  db.run('UPDATE chat_sessions SET title = "New Chat", updated_at = CURRENT_TIMESTAMP WHERE id = ?', [sessionId]);
  res.json({ message: 'Session history cleared.' });
});

// --- UNIFIED CHAT ENDPOINT ---
app.post('/api/chat', authenticateToken, async (req, res) => {
  const { message, session_id, history = [], doc_context, stock_symbol, persona = 'assistant' } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'Message content is required.' });
  }

  let activeSessionId = session_id;
  const userId = req.user ? req.user.id : null;

  // Ensure active session
  if (!activeSessionId) {
    activeSessionId = uuidv4();
    const title = message.slice(0, 32) + (message.length > 32 ? '...' : '');
    db.run('INSERT INTO chat_sessions (id, user_id, title) VALUES (?, ?, ?)', [activeSessionId, userId, title]);
  }

  // Stock Analysis if requested or detected in message (e.g. "analyze AAPL" or stock symbol specified)
  let stockContext = null;
  let stockSymbolToAnalyze = stock_symbol;
  if (!stockSymbolToAnalyze) {
    const stockMatch = message.match(/(?:analyze|stock|ticker)\s+([A-Za-z0-9\.\-]+)/i);
    if (stockMatch) {
      stockSymbolToAnalyze = stockMatch[1];
    }
  }

  if (stockSymbolToAnalyze) {
    try {
      stockContext = await analyzeStock(stockSymbolToAnalyze);
    } catch (e) {
      console.warn(`Stock lookup warning for ${stockSymbolToAnalyze}:`, e.message);
    }
  }

  // Document Context
  let docContext = null;
  if (doc_context && doc_context.text) {
    docContext = doc_context;
  }

  // Save User Message
  const userMsgId = uuidv4();
  db.run(
    'INSERT INTO messages (id, session_id, role, text, has_document, doc_info) VALUES (?, ?, ?, ?, ?, ?)',
    [userMsgId, activeSessionId, 'user', message, docContext ? 1 : 0, docContext ? JSON.stringify({ filename: docContext.originalName }) : null]
  );

  // Call AI Service
  const reply = await generateAiResponse({
    message,
    history,
    docContext,
    stockContext,
    persona
  });

  // Save Assistant Message
  const assistantMsgId = uuidv4();
  db.run(
    'INSERT INTO messages (id, session_id, role, text, has_stock_analysis, stock_data) VALUES (?, ?, ?, ?, ?, ?)',
    [assistantMsgId, activeSessionId, 'assistant', reply, stockContext ? 1 : 0, stockContext ? JSON.stringify(stockContext) : null]
  );

  db.run('UPDATE chat_sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [activeSessionId]);

  res.json({
    reply,
    session_id: activeSessionId,
    stock_analysis: stockContext,
    doc_attached: docContext ? docContext.originalName : null
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    name: 'AXON AI Engine Backend',
    status: 'online',
    version: '1.0.0',
    database: 'SQLite',
    services: ['Auth (JWT)', 'Doc Parsing (PDF/DOCX/TXT/CSV)', 'Stock Analyzer (Yahoo Finance)', 'AI Completions']
  });
});

app.listen(PORT, () => {
  console.log(`🚀 AXON Server listening on http://localhost:${PORT}`);
});

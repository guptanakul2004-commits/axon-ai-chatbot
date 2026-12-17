# AXON - AI Conversational & Analytical Platform

**AXON** is a full-stack AI-powered conversational application featuring JWT authentication, document text extraction (PDF, DOCX, TXT, CSV) for context-aware chat, rule-based stock technical analysis, and a glassmorphic interface.

---

## 🌟 Key Features

1. **AXON Glassmorphic Chat Interface**:
   - Translucent space theme (`#060911` with indigo/purple glow).
   - Sidebar drawer with multi-session history, persona selector, and stock lookup tool.
   - Formatted Markdown response bubbles with 1-click code copying and timestamps.
   - Quick prompt cards on new conversation screens.

2. **Document Processing & Context Extraction**:
   - Supports **PDF**, **DOCX**, **TXT**, and **CSV** document uploads.
   - Server-side text extraction engine automatically supplies file content as context for AI prompts.

3. **Stock Technical Analysis Engine**:
   - Stock quote & historical data retrieval via Yahoo Finance API.
   - Rule-based technical indicators: **RSI (14)**, **SMA-20**, **SMA-50**, **MACD**.
   - Rule-based Technical Verdict (**Strong Buy / Buy / Neutral / Sell / Strong Sell**) with reasoning.
   - Embedded interactive Stock Cards rendered directly inside chat bubbles.

4. **JWT Authentication & Route Protection**:
   - User registration and login with password hashing (`bcrypt`).
   - SQLite database (`axon.db`) storing user accounts, chat sessions, messages, and uploaded document metadata.
   - Guest session fallback support.

---

## 🏗 Project Architecture

```
axon-ai-chatbot/
├── backend/
│   ├── db/
│   │   ├── init.js          # SQLite database schema initializer
│   │   └── axon.db          # Database file (Users, Sessions, Messages, Docs)
│   ├── middleware/
│   │   └── auth.js          # JWT authentication middleware
│   ├── services/
│   │   ├── docParser.js     # PDF, DOCX, TXT, CSV text extraction
│   │   ├── stockAnalyzer.js # Yahoo Finance API, RSI, SMA, MACD & Signals
│   │   └── aiService.js     # OpenRouter / Gemini API integration
│   ├── server.js            # Express API server entrypoint
│   └── package.json
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── AuthModal.jsx
    │   │   ├── ChatMessage.jsx
    │   │   ├── DocumentUploader.jsx
    │   │   ├── Header.jsx
    │   │   ├── Sidebar.jsx
    │   │   └── StockWidget.jsx
    │   ├── App.jsx
    │   ├── App.css
    │   └── main.jsx
    ├── package.json
    └── vite.config.js
```

---

## 🚀 Quick Start Guide

### 1. Run Backend Server (Port 5000)
```powershell
cd backend
npm install
node server.js
```

### 2. Run Frontend Web App (Port 5173)
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser to launch **AXON**.

### 3. Run AXON Developer API Platform & Swagger (Port 8000)
```powershell
cd backend
py run_api.py
```

- **Interactive Swagger Documentation**: `http://localhost:8000/docs`
- **ReDoc Documentation**: `http://localhost:8000/redoc`
- **Health Check**: `http://localhost:8000/api/v1/health`

import React, { useState } from 'react';
import StockWidget from './StockWidget';

export default function ChatMessage({ message }) {
  const [copiedText, setCopiedText] = useState(false);
  const [copiedCodeIdx, setCopiedCodeIdx] = useState(null);

  const isUser = message.role === 'user';

  const handleCopyFullText = () => {
    navigator.clipboard.writeText(message.text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleCopyCodeBlock = (codeStr, idx) => {
    navigator.clipboard.writeText(codeStr);
    setCopiedCodeIdx(idx);
    setTimeout(() => setCopiedCodeIdx(null), 2000);
  };

  const renderFormattedContent = (content) => {
    if (!content) return null;
    const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;
    const parts = [];
    let lastIndex = 0;
    let match;
    let blockIndex = 0;

    while ((match = codeBlockRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', content: content.slice(lastIndex, match.index) });
      }

      const lang = match[1] || 'code';
      const code = match[2];
      const currentIdx = blockIndex++;

      parts.push({ type: 'code', lang, code, index: currentIdx });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < content.length) {
      parts.push({ type: 'text', content: content.slice(lastIndex) });
    }

    return parts.map((part, i) => {
      if (part.type === 'text') {
        return <span key={i} className="message-text">{part.content}</span>;
      }

      return (
        <div key={i} className="code-block-container">
          <div className="code-block-header">
            <span className="code-lang">{part.lang}</span>
            <button className="copy-code-btn" onClick={() => handleCopyCodeBlock(part.code, part.index)}>
              {copiedCodeIdx === part.index ? '✓ Copied!' : '📋 Copy Code'}
            </button>
          </div>
          <pre className="code-block">
            <code>{part.code.trim()}</code>
          </pre>
        </div>
      );
    });
  };

  return (
    <div className={`chat-bubble-wrapper ${isUser ? 'user-wrapper' : 'assistant-wrapper'}`}>
      <div className={`avatar ${isUser ? 'user-avatar-icon' : 'bot-avatar-icon'}`}>
        {isUser ? '👤' : '⚡'}
      </div>

      <div className={`bubble ${isUser ? 'user' : 'assistant'}`}>
        {message.docInfo && (
          <div className="msg-doc-pill">
            📄 Document Context: <strong>{message.docInfo.filename}</strong>
          </div>
        )}

        <div className="bubble-content">{renderFormattedContent(message.text)}</div>

        {message.stockData && <StockWidget stock={message.stockData} />}

        <div className="bubble-footer">
          <span className="bubble-time">
            {message.timestamp ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
          </span>
          <button className="copy-msg-btn" onClick={handleCopyFullText} title="Copy message">
            {copiedText ? '✓ Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
}

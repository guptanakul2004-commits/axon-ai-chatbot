import React, { useState, useRef } from 'react';

export default function DocumentUploader({ API_BASE, onDocumentProcessed, onClose }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileUpload = async (file) => {
    if (!file) return;

    const allowed = ['.pdf', '.docx', '.doc', '.txt', '.csv'];
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();

    if (!allowed.includes(ext)) {
      setError(`Unsupported file type (${ext}). Please upload PDF, DOCX, TXT, or CSV files.`);
      return;
    }

    setError('');
    setUploading(true);

    const formData = new FormData();
    formData.append('file', file);

    const token = localStorage.getItem('axon_token');

    try {
      const res = await fetch(`${API_BASE}/api/document/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to process document');
      }

      onDocumentProcessed({
        id: data.id,
        originalName: data.filename,
        text: data.extractedText || data.text || data.preview,
        preview: data.preview,
        fullText: data.extractedText || data.text,
        charCount: data.charCount,
        type: data.type
      });

      if (onClose) onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="doc-uploader-modal-overlay" onClick={onClose}>
      <div className="doc-uploader-card" onClick={(e) => e.stopPropagation()}>
        <div className="uploader-header">
          <h3>📎 Upload Document for Context</h3>
          <button className="close-btn" onClick={onClose}>✕</button>
        </div>

        <p className="uploader-desc">
          Upload PDF, DOCX, TXT, or CSV files. AXON will extract the text content and use it as context for your questions.
        </p>

        {error && <div className="uploader-error">{error}</div>}

        <div
          className={`dropzone ${dragOver ? 'dragover' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            accept=".pdf,.docx,.doc,.txt,.csv"
            onChange={(e) => e.target.files && handleFileUpload(e.target.files[0])}
          />
          <div className="dropzone-icon">📄</div>
          <div className="dropzone-text">
            {uploading ? 'Extracting text content...' : 'Click or Drag & Drop file here'}
          </div>
          <div className="dropzone-sub">Supports PDF, DOCX, TXT, CSV (Max 10 MB)</div>
        </div>
      </div>
    </div>
  );
}

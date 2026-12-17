import React from 'react';

export default function StockWidget({ stock }) {
  if (!stock) return null;

  const isPositive = stock.priceChange >= 0;

  const getVerdictStyle = (cls) => {
    switch (cls) {
      case 'strong-buy': return { bg: 'rgba(34, 197, 94, 0.2)', color: '#4ade80', border: 'rgba(34, 197, 94, 0.4)' };
      case 'buy': return { bg: 'rgba(74, 222, 128, 0.15)', color: '#86efac', border: 'rgba(74, 222, 128, 0.3)' };
      case 'strong-sell': return { bg: 'rgba(239, 68, 68, 0.2)', color: '#f87171', border: 'rgba(239, 68, 68, 0.4)' };
      case 'sell': return { bg: 'rgba(248, 113, 113, 0.15)', color: '#fca5a5', border: 'rgba(248, 113, 113, 0.3)' };
      default: return { bg: 'rgba(234, 179, 8, 0.15)', color: '#fde047', border: 'rgba(234, 179, 8, 0.3)' };
    }
  };

  const vStyle = getVerdictStyle(stock.analysis.signalClass);

  return (
    <div className="stock-widget-card">
      <div className="stock-widget-header">
        <div className="stock-title-info">
          <span className="stock-ticker">{stock.symbol}</span>
          <span className="stock-currency">{stock.currency}</span>
        </div>
        <div
          className="stock-verdict-badge"
          style={{ background: vStyle.bg, color: vStyle.color, borderColor: vStyle.border }}
        >
          {stock.analysis.verdict}
        </div>
      </div>

      <div className="stock-price-row">
        <div className="stock-price-main">
          {stock.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
        <div className={`stock-change-pill ${isPositive ? 'positive' : 'negative'}`}>
          {isPositive ? '▲ +' : '▼ '}
          {stock.priceChange} ({isPositive ? '+' : ''}{stock.percentChange}%)
        </div>
      </div>

      <div className="stock-metrics-grid">
        <div className="metric-box">
          <span className="metric-label">RSI (14)</span>
          <span className="metric-val">{stock.indicators.rsi}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">SMA (20)</span>
          <span className="metric-val">{stock.indicators.sma20}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">SMA (50)</span>
          <span className="metric-val">{stock.indicators.sma50}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">MACD</span>
          <span className="metric-val">{stock.indicators.macdLine}</span>
        </div>
      </div>

      <div className="stock-signals-section">
        <div className="signals-title">📊 Rule-Based Technical Signals</div>
        <ul className="signals-list">
          {stock.analysis.reasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

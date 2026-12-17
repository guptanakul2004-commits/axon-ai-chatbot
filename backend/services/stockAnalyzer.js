/**
 * Stock Market & Technical Analysis Service for AXON
 * Retrieves stock quote & historical data, calculates RSI, SMA-20, SMA-50, MACD,
 * and generates rule-based technical signals (Strong Buy / Buy / Neutral / Sell).
 */

const https = require('https');

function fetchYahooFinanceQuote(symbol) {
  return new Promise((resolve, reject) => {
    const cleanSymbol = symbol.trim().toUpperCase();
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanSymbol)}?interval=1d&range=3m`;
    
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (!parsed.chart || !parsed.chart.result || parsed.chart.result.length === 0) {
            return reject(new Error(`Symbol ${cleanSymbol} not found.`));
          }
          const result = parsed.chart.result[0];
          const meta = result.meta;
          const timestamps = result.timestamp || [];
          const quotes = result.indicators.quote[0] || {};
          const closes = (quotes.close || []).filter(c => c !== null && c !== undefined);

          if (closes.length === 0) {
            return reject(new Error(`No price history available for ${cleanSymbol}.`));
          }

          resolve({
            symbol: meta.symbol,
            currency: meta.currency || 'USD',
            price: meta.regularMarketPrice || closes[closes.length - 1],
            prevClose: meta.chartPreviousClose || closes[closes.length - 2] || closes[0],
            dayHigh: meta.regularMarketDayHigh || Math.max(...closes.slice(-5)),
            dayLow: meta.regularMarketDayLow || Math.min(...closes.slice(-5)),
            fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh || Math.max(...closes),
            fiftyTwoWeekLow: meta.fiftyTwoWeekLow || Math.min(...closes),
            closes
          });
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

function calculateSMA(data, period) {
  if (data.length < period) return null;
  const slice = data.slice(data.length - period);
  const sum = slice.reduce((acc, val) => acc + val, 0);
  return Number((sum / period).toFixed(2));
}

function calculateRSI(closes, period = 14) {
  if (closes.length < period + 1) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * 13 + gain) / 14;
    avgLoss = (avgLoss * 13 + loss) / 14;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  const rsi = 100 - (100 / (1 + rs));
  return Number(rsi.toFixed(2));
}

function calculateEMA(data, period) {
  if (data.length < period) return null;
  const k = 2 / (period + 1);
  let ema = data.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < data.length; i++) {
    ema = data[i] * k + ema * (1 - k);
  }
  return Number(ema.toFixed(2));
}

async function analyzeStock(symbol) {
  try {
    const data = await fetchYahooFinanceQuote(symbol);
    const currentPrice = data.price;
    const priceChange = Number((currentPrice - data.prevClose).toFixed(2));
    const percentChange = Number(((priceChange / data.prevClose) * 100).toFixed(2));
    
    const closes = data.closes;
    const sma20 = calculateSMA(closes, 20) || currentPrice;
    const sma50 = calculateSMA(closes, 50) || currentPrice;
    const rsi = calculateRSI(closes, 14);

    const ema12 = calculateEMA(closes, 12) || currentPrice;
    const ema26 = calculateEMA(closes, 26) || currentPrice;
    const macdLine = Number((ema12 - ema26).toFixed(2));

    // Rule-Based Signal Scoring Logic
    let score = 0;
    const signals = [];

    // Trend Analysis
    if (currentPrice > sma20 && sma20 > sma50) {
      score += 2;
      signals.push("Bullish trend: Price is above 20-day & 50-day Moving Averages (Golden Alignment).");
    } else if (currentPrice > sma20) {
      score += 1;
      signals.push("Short-term momentum: Price trading above 20-day SMA.");
    } else if (currentPrice < sma20 && sma20 < sma50) {
      score -= 2;
      signals.push("Bearish trend: Price trading below 20-day and 50-day SMAs.");
    } else {
      score -= 1;
      signals.push("Below short-term SMA-20 support.");
    }

    // RSI Analysis
    if (rsi < 30) {
      score += 2;
      signals.push(`RSI (${rsi}) indicates Oversold condition (Potential Buying Dip opportunity).`);
    } else if (rsi > 70) {
      score -= 2;
      signals.push(`RSI (${rsi}) indicates Overbought condition (Risk of pullback/take-profit).`);
    } else if (rsi >= 50) {
      score += 1;
      signals.push(`RSI (${rsi}) shows positive buying momentum.`);
    } else {
      score -= 1;
      signals.push(`RSI (${rsi}) shows weak buying momentum.`);
    }

    // MACD Analysis
    if (macdLine > 0) {
      score += 1;
      signals.push(`MACD Line (${macdLine}) is positive, showing upward momentum.`);
    } else {
      score -= 1;
      signals.push(`MACD Line (${macdLine}) is negative, showing downward pressure.`);
    }

    // Overall Signal Verdict
    let verdict = "NEUTRAL / HOLD";
    let signalClass = "neutral";
    if (score >= 3) {
      verdict = "STRONG BUY";
      signalClass = "strong-buy";
    } else if (score >= 1) {
      verdict = "BUY / ACCUMULATE";
      signalClass = "buy";
    } else if (score <= -3) {
      verdict = "STRONG SELL";
      signalClass = "strong-sell";
    } else if (score <= -1) {
      verdict = "SELL / REDUCE";
      signalClass = "sell";
    }

    return {
      symbol: data.symbol,
      currency: data.currency,
      price: currentPrice,
      priceChange,
      percentChange,
      dayHigh: data.dayHigh,
      dayLow: data.dayLow,
      fiftyTwoWeekHigh: data.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: data.fiftyTwoWeekLow,
      indicators: {
        sma20,
        sma50,
        rsi,
        macdLine
      },
      analysis: {
        score,
        verdict,
        signalClass,
        reasons: signals
      }
    };
  } catch (err) {
    throw new Error(`Stock Analysis Failed for ticker '${symbol}': ${err.message}`);
  }
}

module.exports = { analyzeStock };

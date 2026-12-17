const https = require('https');

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'openai/gpt-4o-mini';

/**
 * Calls OpenRouter AI API with combined document context and stock technical analysis context.
 */
async function generateAiResponse({ message, history = [], docContext = null, stockContext = null, persona = 'assistant' }) {
  const systemPrompts = {
    assistant: "You are AXON, an advanced AI conversational assistant created to deliver accurate, well-structured, and helpful insights.",
    financial: "You are AXON Financial Analyst. Provide technical, fundamental, and quantitative stock analysis with risk awareness.",
    coder: "You are AXON Code Expert. Write robust, clean, efficient code with clear explanations and best practices.",
    concise: "You are AXON Direct Assistant. Answer succinctly, accurately, and without unnecessary filler."
  };

  let systemInstruction = systemPrompts[persona] || systemPrompts.assistant;

  if (docContext) {
    systemInstruction += `\n\n[CONTEXT ATTACHMENT FROM UPLOADED FILE (${docContext.originalName})]:\n${docContext.text}\n\n[INSTRUCTION]: Use the document context above to accurately answer the user's queries when relevant.`;
  }

  if (stockContext) {
    systemInstruction += `\n\n[STOCK TECHNICAL ANALYSIS DATA FOR ${stockContext.symbol}]:\n` +
      `Current Price: ${stockContext.price} ${stockContext.currency} (${stockContext.percentChange}%)\n` +
      `SMA 20: ${stockContext.indicators.sma20} | SMA 50: ${stockContext.indicators.sma50}\n` +
      `RSI (14): ${stockContext.indicators.rsi}\n` +
      `Rule-based Verdict: ${stockContext.analysis.verdict}\n` +
      `Key Signals: ${stockContext.analysis.reasons.join('; ')}\n\n` +
      `[INSTRUCTION]: Synthesize this technical analysis into your explanation for the user.`;
  }

  const messages = [{ role: 'system', content: systemInstruction }];

  for (const turn of history) {
    const role = turn.role === 'assistant' ? 'assistant' : 'user';
    if (turn.text && !turn.text.startsWith('⚠️')) {
      messages.push({ role, content: turn.text });
    }
  }

  messages.push({ role: 'user', content: message });

  const postData = JSON.stringify({
    model: DEFAULT_MODEL,
    messages,
    temperature: 0.7
  });

  return new Promise((resolve, reject) => {
    const req = https.request(
      OPENROUTER_URL,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'http://localhost:5000',
          'X-Title': 'AXON AI Chatbot'
        },
        timeout: 45000
      },
      (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            if (res.statusCode < 200 || res.statusCode >= 300) {
              // Return graceful fallback response
              return resolve(`I received your request: "${message}". (OpenRouter API status ${res.statusCode}: ${body})`);
            }
            const data = JSON.parse(body);
            if (data.choices && data.choices[0] && data.choices[0].message) {
              resolve(data.choices[0].message.content || '');
            } else {
              resolve(`I processed your input, but received no content from the AI model.`);
            }
          } catch (err) {
            resolve(`Processed query: "${message}". (JSON parse issue)`);
          }
        });
      }
    );

    req.on('error', (err) => {
      resolve(`[AXON Fallback Assistant]: I encountered a network connection issue: ${err.message}. Here is a response to: "${message}".`);
    });

    req.on('timeout', () => {
      req.destroy();
      resolve(`[AXON Fallback Assistant]: The request timed out. Please try asking again.`);
    });

    req.write(postData);
    req.end();
  });
}

module.exports = { generateAiResponse };

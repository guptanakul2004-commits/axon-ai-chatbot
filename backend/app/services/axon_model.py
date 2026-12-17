import httpx
import logging
from app.core.config import settings

logger = logging.getLogger("axon.model")
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

async def call_axon_model(
    prompt: str,
    system_prompt: str = "You are AXON, an advanced multi-domain AI conversational and analytical intelligence engine.",
    history: list = None,
    temperature: float = 0.7
) -> tuple[str, str, str]:
    """
    Sends chat completions request to OpenRouter (default: openai/gpt-4o-mini).
    Returns (response_text, intent, suggested_question).
    """
    messages = [{"role": "system", "content": system_prompt}]
    
    if history:
        for turn in history:
            role = "assistant" if turn.get("role") == "assistant" else "user"
            content = turn.get("content") or turn.get("text") or ""
            if content:
                messages.append({"role": role, "content": content})
                
    messages.append({"role": "user", "content": prompt})

    payload = {
        "model": settings.DEFAULT_MODEL,
        "messages": messages,
        "temperature": temperature
    }

    headers = {
        "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:8000",
        "X-Title": "AXON AI Platform"
    }

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            response = await client.post(OPENROUTER_URL, headers=headers, json=payload)
            
            if response.status_code == 200:
                data = response.json()
                choices = data.get("choices", [])
                if choices and "message" in choices[0]:
                    content = choices[0]["message"].get("content", "")
                    suggested_q = "How can I explore or expand on this topic?"
                    return content, "general", suggested_q
                return f"AXON processed your query: '{prompt}'.", "general", "What would you like to ask next?"
            else:
                logger.warning(f"OpenRouter API returned status {response.status_code}: {response.text}")
                return (
                    f"AXON Response: Query '{prompt}' processed. (OpenRouter status: {response.status_code})",
                    "general",
                    "How else can I assist you?"
                )
    except Exception as e:
        logger.error(f"Error calling AXON AI model: {e}")
        return (
            f"[AXON Fallback Engine]: Received your query: '{prompt}'. (Network note: {str(e)})",
            "fallback",
            "Please try submitting your question again."
        )

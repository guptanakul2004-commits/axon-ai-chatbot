import time
import uuid
from typing import Optional, List
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.database import get_db
from app.core.security import generate_api_key, verify_api_key, require_admin
from app.services.axon_model import call_axon_model

api_v1_router = APIRouter()

# --- REQUEST SCHEMAS ---

class CreateKeyRequest(BaseModel):
    key_name: str = Field(..., example="My Portfolio App", description="Identifier name for this API key")
    tier: Optional[str] = Field("Developer", example="Developer", description="Subscription tier: Developer, Pro, or Enterprise")

class ChatRequest(BaseModel):
    message: str = Field(..., example="Explain quantum computing in simple terms.", description="Prompt or query for AXON AI")
    persona: Optional[str] = Field("assistant", example="assistant", description="AI Persona: assistant, financial, coder, or concise")

class StockRequest(BaseModel):
    symbol: str = Field(..., example="NVDA", description="Stock ticker symbol (e.g. AAPL, TSLA, NVDA, RELIANCE.NS)")

class CodeRequest(BaseModel):
    language: str = Field(..., example="Python", description="Programming language (e.g. Python, TypeScript, Rust, Go)")
    problem: str = Field(..., example="Implement LRU Cache with O(1) get and put operations", description="Problem description or coding prompt")

class UpscRequest(BaseModel):
    question: str = Field(..., example="Discuss the strategic and economic significance of India's semiconductor mission.", description="UPSC Mains style question")


# --- SYSTEM & HEALTH ENDPOINTS ---

@api_v1_router.get("/health", tags=["System"])
def health_check():
    """Returns platform operational health."""
    return {
        "status": "healthy",
        "service": "AXON AI Platform",
        "version": "1.0.0",
        "engine": "FastAPI"
    }

@api_v1_router.get("/system/status", tags=["System"])
def system_status():
    """Returns runtime model configuration and database status."""
    return {
        "status": "online",
        "llm_model": "openai/gpt-4o-mini",
        "provider": "OpenRouter",
        "database": "SQLite (axon.db)",
        "security": "API Key Authentication (axon_live_...)"
    }


# --- API KEY MANAGEMENT ENDPOINTS ---

@api_v1_router.post("/keys/create", tags=["API Keys"])
def create_developer_key(req: CreateKeyRequest, _: None = Depends(require_admin)):
    """
    Generate a new AXON Developer API Key (`axon_live_...`).
    Save the returned key securely — it will not be displayed again.
    """
    raw_key, prefix, key_hash = generate_api_key(req.key_name, req.tier)
    key_id = str(uuid.uuid4())

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO api_keys (id, key_name, key_hash, prefix, tier, daily_limit, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 1)
        """,
        (key_id, req.key_name.strip(), key_hash, prefix, req.tier, 5000)
    )
    conn.commit()
    conn.close()

    return {
        "success": True,
        "message": "API key generated successfully. Store this key in your environment.",
        "key_id": key_id,
        "key_name": req.key_name,
        "api_key": raw_key,
        "prefix": prefix,
        "tier": req.tier,
        "daily_limit": 5000
    }

@api_v1_router.get("/keys/list", tags=["API Keys"])
def list_developer_keys(_: None = Depends(require_admin)):
    """List all registered API keys and metadata (hashes and raw secrets are not exposed)."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, key_name, prefix, tier, daily_limit, is_active, created_at, last_used_at FROM api_keys ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()

    keys = [dict(row) for row in rows]
    return {"total": len(keys), "keys": keys}


# --- AXON AI CORE ENDPOINTS (SECURED WITH API KEY) ---

@api_v1_router.post("/chat", tags=["AXON AI Core"])
async def chat_completion(body: ChatRequest, auth: dict = Depends(verify_api_key)):
    """
    Chat endpoint powered by AXON conversational engine.
    Requires an API key passed via `X-API-Key` or `Authorization: Bearer axon_live_...`.
    """
    start_time = time.time()
    req_id = f"axon_req_{uuid.uuid4().hex[:10]}"

    personas = {
        "assistant": "You are AXON, an advanced AI conversational and analytical intelligence engine.",
        "financial": "You are AXON Financial Analyst. Deliver technical, fundamental, and quantitative analysis.",
        "coder": "You are AXON Code Expert. Write clean, production-grade code with explanations.",
        "concise": "You are AXON Direct Assistant. Answer succinctly, accurately, and without fluff."
    }
    sys_prompt = personas.get(body.persona, personas["assistant"])

    response, intent, suggested_q = await call_axon_model(body.message, system_prompt=sys_prompt)
    latency = round((time.time() - start_time) * 1000, 2)

    # Log usage
    try:
        conn = get_db()
        conn.execute(
            "INSERT INTO usage_logs (id, request_id, api_key_id, endpoint, status_code, latency_ms) VALUES (?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), req_id, auth["id"], "/api/v1/chat", 200, latency)
        )
        conn.commit()
        conn.close()
    except Exception:
        pass

    return {
        "success": True,
        "request_id": req_id,
        "caller_key": auth["prefix"] + "...",
        "response": response,
        "intent": intent,
        "suggested_question": suggested_q,
        "latency_ms": latency
    }

@api_v1_router.post("/stocks/analyze", tags=["AXON Stocks"])
async def stock_analysis(body: StockRequest, auth: dict = Depends(verify_api_key)):
    """
    AI-powered Stock Technical & Fundamental Analysis.
    """
    start_time = time.time()
    req_id = f"axon_req_{uuid.uuid4().hex[:10]}"
    ticker = body.symbol.upper().strip()

    prompt = (
        f"Perform an in-depth technical and fundamental analysis for ticker {ticker}. "
        "Include: 1. Trend & Moving Average outlook, 2. RSI & Momentum indicators, "
        "3. Support/Resistance levels, 4. Catalysts & Risks, 5. Technical Verdict (Buy/Neutral/Sell)."
    )
    
    response, _, suggested_q = await call_axon_model(
        prompt, 
        system_prompt="You are AXON Stock Analysis Engine, a quantitative and technical finance specialist."
    )
    latency = round((time.time() - start_time) * 1000, 2)

    return {
        "success": True,
        "request_id": req_id,
        "symbol": ticker,
        "analysis": response,
        "suggested_question": suggested_q or f"What are the top risk factors for {ticker}?",
        "latency_ms": latency
    }

@api_v1_router.post("/code/generate", tags=["AXON Coding"])
async def code_generation(body: CodeRequest, auth: dict = Depends(verify_api_key)):
    """
    Production-grade code generation with algorithm breakdown and complexity analysis.
    """
    start_time = time.time()
    req_id = f"axon_req_{uuid.uuid4().hex[:10]}"

    prompt = (
        f"Solve the following programming challenge in {body.language}:\n\n"
        f"Challenge: {body.problem}\n\n"
        "Provide: 1. Clean code with comments, 2. Explanation of the approach, "
        "3. Time and Space Complexity analysis."
    )

    response, _, suggested_q = await call_axon_model(
        prompt,
        system_prompt=f"You are AXON Code Expert, specializing in clean, efficient {body.language} solutions."
    )
    latency = round((time.time() - start_time) * 1000, 2)

    return {
        "success": True,
        "request_id": req_id,
        "language": body.language,
        "solution": response,
        "suggested_question": suggested_q or "Can this algorithm be optimized for lower space complexity?",
        "latency_ms": latency
    }

@api_v1_router.post("/upsc/ask", tags=["AXON UPSC"])
async def upsc_answer_generation(body: UpscRequest, auth: dict = Depends(verify_api_key)):
    """
    Generates structured, multi-dimensional answers for UPSC Civil Services Mains questions.
    """
    start_time = time.time()
    req_id = f"axon_req_{uuid.uuid4().hex[:10]}"

    prompt = (
        f"Answer this UPSC Mains question in a structured format: {body.question}\n\n"
        "Structure: 1. Introduction (Context/Definition), 2. Core Dimensions / Key Arguments, "
        "3. Critical Challenges/Issues, 4. Way Forward (Actionable recommendations), 5. Balanced Conclusion."
    )

    response, _, suggested_q = await call_axon_model(
        prompt,
        system_prompt="You are AXON UPSC Intelligence Engine, an expert mentor for UPSC Civil Services Examination."
    )
    latency = round((time.time() - start_time) * 1000, 2)

    return {
        "success": True,
        "request_id": req_id,
        "question": body.question,
        "answer": response,
        "suggested_question": suggested_q or "How would you condense this into a 150-word answer?",
        "latency_ms": latency
    }

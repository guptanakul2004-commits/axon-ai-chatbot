import secrets
import os
import uuid
from fastapi import Header
import hashlib
from typing import Optional
from fastapi import HTTPException, Security, status
from fastapi.security import APIKeyHeader, HTTPBearer, HTTPAuthorizationCredentials
from app.core.database import get_db

api_key_header_scheme = APIKeyHeader(name="X-API-Key", auto_error=False)
bearer_scheme = HTTPBearer(auto_error=False)

def generate_api_key(key_name: str, tier: str = "Developer") -> tuple[str, str, str]:
    """
    Generates a new secure live API key.
    Returns (raw_key, prefix, key_hash)
    """
    raw_key = f"axon_live_{secrets.token_hex(16)}"
    prefix = raw_key[:14]
    key_hash = hashlib.sha256(raw_key.encode()).hexdigest()
    return raw_key, prefix, key_hash

def verify_api_key(
    header_key: Optional[str] = Security(api_key_header_scheme),
    bearer_creds: Optional[HTTPAuthorizationCredentials] = Security(bearer_scheme)
) -> dict:
    """
    Validates API key provided either via 'X-API-Key' or 'Authorization: Bearer axon_live_...'
    """
    raw_key = None
    if header_key:
        raw_key = header_key.strip()
    elif bearer_creds and bearer_creds.credentials:
        raw_key = bearer_creds.credentials.strip()

    if not raw_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "success": False,
                "error": {
                    "code": "UNAUTHORIZED",
                    "message": "Missing API Key. Provide via 'X-API-Key' header or 'Authorization: Bearer <axon_live_...>'."
                }
            }
        )

    # Strip surrounding quotes and any accidental redundant 'Bearer ' prefix
    raw_key = raw_key.strip("\"'")
    while raw_key.lower().startswith("bearer "):
        raw_key = raw_key[7:].strip().strip("\"'")

    # Helpful hint if user accidentally pasted their OpenRouter / OpenAI key
    if raw_key.startswith("sk-"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "success": False,
                "error": {
                    "code": "WRONG_KEY_TYPE",
                    "message": (
                        "You provided an external LLM key ('sk-...'). "
                        "This endpoint requires an AXON Developer API key starting with 'axon_live_'. "
                        "Please generate one using POST /api/v1/keys/create first."
                    )
                }
            }
        )

    if not raw_key.startswith("axon_live_"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "success": False,
                "error": {
                    "code": "INVALID_KEY_FORMAT",
                    "message": f"API Key must start with 'axon_live_'. Received: '{raw_key[:12]}...'. Generate a valid key via POST /api/v1/keys/create."
                }
            }
        )

    key_hash = hashlib.sha256(raw_key.encode()).hexdigest()
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM api_keys WHERE key_hash = ? AND is_active = 1", (key_hash,))
    key_record = cursor.fetchone()

    if not key_record:
        conn.close()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "success": False,
                "error": {
                    "code": "INVALID_API_KEY",
                    "message": "Provided API Key is invalid or has been deactivated."
                }
            }
        )

    cursor.execute('BEGIN IMMEDIATE')
    cursor.execute("SELECT COUNT(*) FROM usage_logs WHERE api_key_id=? AND date(created_at)=date('now') AND endpoint='quota'", (key_record['id'],))
    if cursor.fetchone()[0] >= key_record['daily_limit']:
        conn.rollback()
        conn.close()
        raise HTTPException(status_code=429, detail='Daily API limit reached')
    cursor.execute("INSERT INTO usage_logs (id,request_id,api_key_id,endpoint,status_code,latency_ms) VALUES (?,?,?,?,?,?)",(str(uuid.uuid4()),str(uuid.uuid4()),key_record['id'],'quota',0,0))
    # Update last_used_at timestamp
    cursor.execute("UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?", (key_record["id"],))
    conn.commit()
    conn.close()

    return dict(key_record)


def require_admin(x_admin_token: str = Header(default="")):
    expected = os.getenv("AXON_ADMIN_TOKEN", "")
    if len(expected) < 32 or not secrets.compare_digest(x_admin_token, expected):
        raise HTTPException(status_code=403, detail="Admin authorization required")

import sys
import os
from fastapi.testclient import TestClient

# Add current dir to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.main import app

def run_tests():
    client = TestClient(app)
    
    print("\n--- 1. Testing Root & Health ---")
    res = client.get("/")
    assert res.status_code == 200, f"Failed: {res.text}"
    print("[OK] Root:", res.json()["platform"])
    
    res = client.get("/api/v1/health")
    assert res.status_code == 200, f"Failed: {res.text}"
    print("[OK] Health:", res.json()["status"])
    
    res = client.get("/api/v1/system/status")
    assert res.status_code == 200
    print("[OK] System Status:", res.json()["llm_model"])

    print("\n--- 2. Testing API Key Creation ---")
    res = client.post("/api/v1/keys/create", json={"key_name": "Test Key Suite", "tier": "Developer"})
    assert res.status_code == 200, f"Failed: {res.text}"
    data = res.json()
    assert data["success"] is True
    api_key = data["api_key"]
    print("[OK] Generated API Key:", api_key)

    res = client.get("/api/v1/keys/list")
    assert res.status_code == 200
    print(f"[OK] Key Listing: Found {res.json()['total']} keys")

    print("\n--- 3. Testing Authentication Guard ---")
    # Missing key
    res = client.post("/api/v1/chat", json={"message": "Hi"})
    assert res.status_code == 401
    print("[OK] Unauthorized rejected correctly without key (401)")

    # Invalid key format
    res = client.post("/api/v1/chat", json={"message": "Hi"}, headers={"X-API-Key": "invalid_key_123"})
    assert res.status_code == 401
    print("[OK] Invalid key format rejected correctly (401)")

    # Accidental OpenRouter / OpenAI key
    res = client.post("/api/v1/chat", json={"message": "Hi"}, headers={"X-API-Key": "sk-or-v1-test"})
    assert res.status_code == 401
    assert res.json()["detail"]["error"]["code"] == "WRONG_KEY_TYPE"
    print("[OK] OpenRouter/OpenAI key identified with helpful message (401)")

    # Redundant "Bearer Bearer " or quotes tolerance check
    res = client.post(
        "/api/v1/chat",
        json={"message": "Ping", "persona": "concise"},
        headers={"Authorization": f"Bearer Bearer '{api_key}'"}
    )
    assert res.status_code == 200
    print("[OK] Tolerant parsing handled redundant 'Bearer ' and quotes successfully (200)")

    print("\n--- 4. Testing Authenticated Chat ---")
    res = client.post(
        "/api/v1/chat",
        json={"message": "Say 'AXON API is online!' and nothing else.", "persona": "concise"},
        headers={"X-API-Key": api_key}
    )
    assert res.status_code == 200, f"Chat failed: {res.text}"
    chat_data = res.json()
    assert chat_data["success"] is True
    # Strip any special characters for safe printing on cp1252
    safe_response = chat_data["response"].encode("ascii", "replace").decode("ascii")
    print("[OK] Chat Response:", safe_response)
    print(f"[OK] Latency: {chat_data['latency_ms']}ms | Request ID: {chat_data['request_id']}")

    print("\n--- 5. Testing Code Generation ---")
    res = client.post(
        "/api/v1/code/generate",
        json={"language": "Python", "problem": "Function that returns reverse of string"},
        headers={"Authorization": f"Bearer {api_key}"}
    )
    assert res.status_code == 200, f"Code failed: {res.text}"
    code_data = res.json()
    assert code_data["success"] is True
    safe_code = code_data["solution"][:100].encode("ascii", "replace").decode("ascii")
    print("[OK] Code Generation OK. Solution snippet:", safe_code, "...")

    print("\n========================================")
    print("ALL TESTS PASSED SUCCESSFULLY!")
    print("========================================")

if __name__ == "__main__":
    run_tests()

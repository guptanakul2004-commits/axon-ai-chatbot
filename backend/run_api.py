import sys
import os
import uvicorn

if __name__ == "__main__":
    # Ensure current directory is in sys.path
    current_dir = os.path.dirname(os.path.abspath(__file__))
    if current_dir not in sys.path:
        sys.path.insert(0, current_dir)

    print("=" * 60)
    print("🚀 AXON AI API Platform Microservice")
    print("=" * 60)
    print("📡 Local API Server : http://localhost:8000")
    print("📖 Interactive Docs : http://localhost:8000/docs")
    print("📑 ReDoc Specs      : http://localhost:8000/redoc")
    print("🩺 Health Check     : http://localhost:8000/api/v1/health")
    print("=" * 60)

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )

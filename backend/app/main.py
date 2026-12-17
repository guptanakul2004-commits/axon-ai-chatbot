import time
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.database import init_platform_db
from app.api.v1.router import api_v1_router

# Initialize database tables on load
init_platform_db()

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_platform_db()
    yield

app = FastAPI(
    title="AXON AI API Platform",
    description="""
# 🚀 AXON AI Platform Developer API

Welcome to the **AXON AI Platform** developer microservice. This API enables you to programmatically access AXON conversational intelligence, stock technical analytics, code generation, and competitive exam preparation engines.

### 🔑 Authentication
Most endpoints require an API Key. You can generate a live API key right now via the **`POST /api/v1/keys/create`** endpoint below.

Once generated, authenticate via:
- **Header**: `X-API-Key: axon_live_...`
- **Or Bearer Token**: `Authorization: Bearer axon_live_...`
- **In Swagger UI**: Click the **Authorize 🔓** button at the top right and enter your `axon_live_...` key.
    """,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Middleware for Request ID & Latency Headers
@app.middleware("http")
async def add_process_metadata_headers(request: Request, call_next):
    start_time = time.time()
    req_id = f"axon_req_{uuid.uuid4().hex[:10]}"
    
    response = await call_next(request)
    
    process_time = round((time.time() - start_time) * 1000, 2)
    response.headers["X-AXON-Request-ID"] = req_id
    response.headers["X-Process-Time-MS"] = str(process_time)
    return response

# Mount v1 router
app.include_router(api_v1_router, prefix=settings.API_V1_STR)

@app.get("/", tags=["System"])
def root_status():
    return {
        "platform": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "docs_url": "/docs",
        "redoc_url": "/redoc",
        "health_check": f"{settings.API_V1_STR}/health",
        "quickstart": {
            "step_1": "Visit /docs in your browser to view and test interactive endpoints",
            "step_2": "Call POST /api/v1/keys/create to generate your 'axon_live_...' API key",
            "step_3": "Authorize with your key to execute chat, stock analysis, and code generation"
        }
    }

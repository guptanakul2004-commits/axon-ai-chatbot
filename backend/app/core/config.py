import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "AXON AI API Platform"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"
    
    # OpenRouter LLM Configuration
    OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
    DEFAULT_MODEL: str = os.getenv("DEFAULT_MODEL", "openai/gpt-4o-mini")
    
    # Security & Storage
    JWT_SECRET: str = os.getenv("JWT_SECRET", "change-me-in-env")
    DATABASE_PATH: str = os.getenv(
        "DATABASE_PATH",
        os.path.abspath(os.path.join(os.path.dirname(__file__), "../../db/axon.db"))
    )
    
    DEFAULT_RATE_LIMIT_PER_DAY: int = 5000

    class Config:
        env_file = ".env"
        extra = "allow"

settings = Settings()

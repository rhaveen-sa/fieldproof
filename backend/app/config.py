"""Application configuration loaded from environment variables."""

from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(REPO_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    reonic_data_dir: str = "data/sample-reonic-challenge"
    local_slm_url: str = "http://127.0.0.1:8080/v1/chat/completions"
    local_slm_model: str = "fieldproof-qwen3.5-0.8b-iter2-q6_k"
    vision_backend: str = "clip"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-4-neon"

    gradium_api_key: str = ""
    gradium_api_base: str = "https://api.gradium.ai/api"
    gradium_voice_id: str = "YTpq7expH9539ERJ"

    tavily_api_key: str = ""

    chdb_data_dir: str = "backend/data/chdb"
    clickhouse_host: str = ""
    clickhouse_port: int = 8443
    clickhouse_user: str = "default"
    clickhouse_password: str = ""
    clickhouse_database: str = "default"

    @property
    def resolved_reonic_dir(self) -> Path:
        configured = Path(self.reonic_data_dir)
        if not configured.is_absolute():
            configured = REPO_ROOT / configured
        if configured.exists():
            return configured
        return REPO_ROOT / "data" / "sample-reonic-challenge"

    @property
    def resolved_chdb_dir(self) -> Path:
        path = Path(self.chdb_data_dir)
        if not path.is_absolute():
            path = REPO_ROOT / path
        path.mkdir(parents=True, exist_ok=True)
        return path


settings = Settings()

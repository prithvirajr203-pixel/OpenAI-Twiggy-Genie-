from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "sqlite:///./twiggy_genie.db"
    secret_key: str = "dev-secret-key-change-in-production-twiggy-genie-2026"
    token_expire_hours: int = 168
    confirmation_expire_minutes: int = 10

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    simulator_enabled: bool = True
    simulator_step_seconds: int = 12

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    delivery_fee_inr: int = 30
    tax_rate: float = 0.05
    high_value_threshold_inr: int = 2000

    dataset_dir: str = "data/raw/twiggy_genie_v1"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

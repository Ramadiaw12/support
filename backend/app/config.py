"""Configuration : tout vient des variables d'environnement (fichier backend/.env)."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str                      # Supabase → Session pooler
    supabase_url: str                      # https://xxxx.supabase.co
    supabase_anon_key: str                 # clé PUBLIQUE, jamais la clé secrète

    site_base_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000"

    embed_model: str = "intfloat/multilingual-e5-small"   # 384 dimensions

    llm_provider: str = "ollama"           # "ollama" ou "anthropic"
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:7b"
    anthropic_api_key: str | None = None
    anthropic_model: str = "claude-haiku-5-5"

    ai_hourly_limit: int = 30              # appels IA max par utilisateur et par heure
    max_download_mb: int = 80              # taille max d'un document analysé

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()

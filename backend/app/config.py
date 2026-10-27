from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://kayip:kayip@localhost:5433/kayip"
    jwt_secret: str = "dev-secret"
    jwt_expire_minutes: int = 60 * 24 * 7
    allowed_email_domains: str = ""
    upload_dir: str = "./data/uploads"
    max_upload_mb: int = 8

    gemini_api_key: str = ""
    gemini_vision_model: str = "gemini-2.5-flash"
    gemini_embed_model: str = "gemini-embedding-001"
    embed_dim: int = 768

    # Bu skorun altındaki adaylar eşleşme olarak kaydedilmez.
    match_min_score: float = 0.50
    max_items_per_day: int = 10
    max_claims_per_day: int = 5

    @property
    def email_domains(self) -> list[str]:
        return [d.strip().lower() for d in self.allowed_email_domains.split(",") if d.strip()]


settings = Settings()

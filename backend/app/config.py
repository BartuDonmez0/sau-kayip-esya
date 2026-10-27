from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://kayip:kayip@localhost:15433/kayip"
    jwt_secret: str = "dev-secret"
    jwt_expire_minutes: int = 60 * 24 * 7
    allowed_email_domains: str = ""
    upload_dir: str = "./data/uploads"
    max_upload_mb: int = 8

    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-flash"
    embed_model: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    embed_cache_dir: str = "/opt/models"
    embed_dim: int = 384

    # Boş veritabanında demo kullanıcı ve ilanlarını otomatik ekler.
    seed_demo: bool = False

    # Virgülle ayrılmış alıcı adresleri; boşsa webhook gönderilmez.
    webhook_urls: str = ""
    webhook_secret: str = "dev-webhook-secret"

    # Bu skorun altındaki adaylar eşleşme olarak kaydedilmez.
    match_min_score: float = 0.50
    # Kullanıcıya gösterilen öneri eşiği; altındaki ilan "Aranıyor…" olarak kalır.
    match_show_score: float = 0.70
    max_items_per_day: int = 10
    max_claims_per_day: int = 5

    @property
    def webhook_url_list(self) -> list[str]:
        return [u.strip() for u in self.webhook_urls.split(",") if u.strip()]

    @property
    def email_domains(self) -> list[str]:
        return [d.strip().lower() for d in self.allowed_email_domains.split(",") if d.strip()]


settings = Settings()

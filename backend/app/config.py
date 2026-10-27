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
    visual_shadow_enabled: bool = True
    # Optional FastEmbed local image model; blank keeps the dependency-free descriptor.
    visual_image_model: str = "Qdrant/clip-ViT-B-32-vision"
    visual_text_model: str = "Qdrant/clip-ViT-B-32-text"

    # Boş veritabanında demo kullanıcı ve ilanlarını otomatik ekler.
    seed_demo: bool = False

    # Virgülle ayrılmış alıcı adresleri; boşsa webhook gönderilmez.
    webhook_urls: str = ""
    webhook_secret: str = "dev-webhook-secret"

    # Bu skorun altındaki adaylar hiç kaydedilmez.
    match_min_score: float = 0.50
    # Bu skor ve üstü otomatik eşleşir: iki tarafa anonim sohbet açılır. Altındakiler yalnız
    # yönetici panelinde "aday" olarak görünür. Kullanıcı hiçbir zaman skor görmez.
    auto_match_score: float = 0.70
    max_items_per_day: int = 10
    # Yönetici hesabı açılışta yoksa oluşturulur (giriş: "admin").
    admin_password: str = "admin"

    @property
    def webhook_url_list(self) -> list[str]:
        return [u.strip() for u in self.webhook_urls.split(",") if u.strip()]

    @property
    def email_domains(self) -> list[str]:
        return [d.strip().lower() for d in self.allowed_email_domains.split(",") if d.strip()]


settings = Settings()

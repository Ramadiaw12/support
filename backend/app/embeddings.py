"""Embeddings : texte -> vecteur de 384 nombres (sentences proches = vecteurs proches)."""
import asyncio

from .config import settings

_model = None


def load() -> None:
    global _model
    from sentence_transformers import SentenceTransformer  # import lourd : fait une seule fois au démarrage

    _model = SentenceTransformer(settings.embed_model)


def _encode(texts: list[str]) -> list[list[float]]:
    # normalize_embeddings=True : vecteurs de longueur 1 -> la distance cosinus de pgvector fonctionne bien
    return _model.encode(texts, normalize_embeddings=True, batch_size=32, show_progress_bar=False).tolist()


# Les modèles "e5" attendent un préfixe. (Avec bge-m3 : supprimer les préfixes et passer la dimension à 1024 dans le SQL.)
async def embed_passages(texts: list[str]) -> list[list[float]]:
    return await asyncio.to_thread(_encode, [f"passage: {t}" for t in texts])


async def embed_query(query: str) -> list[float]:
    return (await asyncio.to_thread(_encode, [f"query: {query}"]))[0]

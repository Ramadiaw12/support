"""API TechShare (FastAPI). Lancer : uv run uvicorn app.main:app --reload --port 8000"""
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import db, embeddings, services
from .auth import ai_user
from .config import settings
from .content import strip_accents

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await db.connect()
    await asyncio.to_thread(embeddings.load)  # charge le modèle d'embeddings une fois pour toutes
    yield
    await db.close()


app = FastAPI(title="TechShare API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


class SummaryIn(BaseModel):
    item_key: str = Field(max_length=120)
    refresh: bool = False


class AskIn(BaseModel):
    item_key: str = Field(max_length=120)
    question: str = Field(min_length=3, max_length=500)


@app.get("/api/health")
async def health():
    return {"ok": True}


@app.get("/api/search")
async def search(
    q: str = Query(min_length=2, max_length=200),
    category: str | None = None,
    kind: str | None = Query(None, pattern="^(book|resource)$"),
    limit: int = Query(8, ge=1, le=30),
):
    """Recherche publique : sens de la phrase (pgvector) + mots exacts (full-text), fusionnés."""
    q_vec = await embeddings.embed_query(q)
    rows = await db.search_items(strip_accents(q), q_vec, limit, category, kind)
    return {"results": [dict(r) for r in rows]}


@app.post("/api/summary")
async def summary(body: SummaryIn, user: dict = Depends(ai_user)):
    return await services.summarize(body.item_key, body.refresh)


@app.post("/api/ask")
async def ask(body: AskIn, user: dict = Depends(ai_user)):
    return await services.ask(body.item_key, body.question)

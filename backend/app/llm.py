"""Appel au modèle de langage : Ollama (local) ou API Anthropic, selon LLM_PROVIDER."""
import logging

import httpx
from fastapi import HTTPException

from .config import settings

log = logging.getLogger("techshare.llm")
_anthropic = None


async def generate(system: str, user: str, max_tokens: int = 800) -> str:
    try:
        if settings.llm_provider == "anthropic":
            return await _claude(system, user, max_tokens)
        return await _ollama(system, user, max_tokens)
    except Exception:
        log.exception("Échec de l'appel au modèle de langage")
        raise HTTPException(502, "Le modèle de langage est indisponible pour le moment.")


async def _ollama(system: str, user: str, max_tokens: int) -> str:
    payload = {
        "model": settings.ollama_model,
        "stream": False,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "options": {"num_predict": max_tokens},
    }
    async with httpx.AsyncClient(timeout=300) as client:  # 1er appel lent : le modèle se charge en mémoire
        r = await client.post(f"{settings.ollama_url}/api/chat", json=payload)
        r.raise_for_status()
        return r.json()["message"]["content"]


async def _claude(system: str, user: str, max_tokens: int) -> str:
    global _anthropic
    if _anthropic is None:
        from anthropic import AsyncAnthropic

        _anthropic = AsyncAnthropic(api_key=settings.anthropic_api_key)
    msg = await _anthropic.messages.create(
        model=settings.anthropic_model,
        max_tokens=max_tokens,
        system=system,
        messages=[{"role": "user", "content": user}],
    )
    return msg.content[0].text

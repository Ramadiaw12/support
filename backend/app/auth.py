"""Authentification Supabase + limitation de débit des routes IA.

On demande à Supabase Auth lui-même si le jeton est valide (GET /auth/v1/user) :
c'est la méthode recommandée par Supabase, elle marche quel que soit le type de clé de signature
et elle refuse aussi les sessions révoquées. Coût : un aller-retour réseau, négligeable devant un appel IA.
"""
import time
from collections import defaultdict, deque

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import settings

bearer = HTTPBearer(auto_error=False)


async def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    if creds is None:
        raise HTTPException(401, "Connexion requise.")
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {creds.credentials}"},
            )
    except httpx.HTTPError:
        raise HTTPException(503, "Service d'authentification injoignable.")
    if r.status_code != 200:
        raise HTTPException(401, "Session invalide ou expirée.")
    user = r.json()
    return {"id": user["id"], "email": user.get("email")}


_hits: dict[str, deque] = defaultdict(deque)   # id utilisateur -> horodatages des appels (en mémoire)


async def ai_user(user: dict = Depends(current_user)) -> dict:
    """Utilisateur connecté ET sous la limite horaire : protège ta facture LLM."""
    now = time.monotonic()
    hits = _hits[user["id"]]
    while hits and now - hits[0] > 3600:
        hits.popleft()
    if len(hits) >= settings.ai_hourly_limit:
        raise HTTPException(429, "Limite horaire atteinte, réessayez plus tard.")
    hits.append(now)
    return user

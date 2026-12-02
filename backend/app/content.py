"""Récupérer le texte d'un lien (PDF ou page web), le découper, et utilitaires de texte."""
import asyncio
import re
import unicodedata
from urllib.parse import urljoin

import httpx
import pymupdf
import trafilatura
from fastapi import HTTPException

from .config import settings


def strip_accents(s: str) -> str:
    """'sécurité' -> 'securite' : la recherche par mots-clés ignore les accents."""
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def resolve_url(link: str) -> str:
    """Lien de data.js -> URL téléchargeable."""
    if link.startswith(("http://", "https://")):
        url = link
    else:  # chemin relatif (ex. "livres/python.pdf") : on le cherche sur le site
        url = urljoin(settings.site_base_url.rstrip("/") + "/", link.lstrip("/"))
    drive = re.search(r"drive\.google\.com/file/d/([\w-]+)", url)
    if drive:  # lien "view" Google Drive -> lien de téléchargement direct
        return f"https://drive.google.com/uc?export=download&id={drive.group(1)}"
    return url


async def download(url: str) -> bytes:
    limit = settings.max_download_mb * 1024 * 1024
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=60) as client:
            async with client.stream("GET", url, headers={"User-Agent": "TechShareBot/1.0"}) as r:
                if r.status_code != 200:
                    raise HTTPException(502, f"Impossible de lire le document (HTTP {r.status_code}).")
                data = bytearray()
                async for part in r.aiter_bytes():
                    data += part
                    if len(data) > limit:
                        raise HTTPException(413, "Document trop volumineux pour l'analyse.")
                return bytes(data)
    except httpx.HTTPError as e:
        raise HTTPException(502, "Document injoignable.") from e


def extract_text(data: bytes) -> str:
    if data[:5] == b"%PDF-":  # on reconnaît un PDF à son en-tête, pas à son extension
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            text = "\n".join(page.get_text() for page in doc)
    else:
        text = trafilatura.extract(data.decode("utf-8", errors="ignore")) or ""
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) < 200:
        raise HTTPException(422, "Aucun texte exploitable (PDF scanné ou page vide).")
    return text


async def fetch_text(link: str) -> str:
    data = await download(resolve_url(link))
    return await asyncio.to_thread(extract_text, data)  # l'extraction PDF est lourde : hors de la boucle async


def chunk_text(text: str, size: int = 220, overlap: int = 40, max_chunks: int = 1500) -> list[str]:
    """Morceaux de ~220 mots qui se chevauchent de 40 mots (une phrase coupée reste lisible dans un des deux)."""
    words = text.split()
    step = size - overlap
    chunks = [" ".join(words[i : i + size]) for i in range(0, len(words), step)]
    if len(chunks) > 1 and len(chunks[-1].split()) <= overlap:
        chunks.pop()  # dernier morceau déjà couvert par le chevauchement
    return chunks[:max_chunks]


def pick_for_summary(chunks: list[str], max_chars: int = 24000) -> str:
    """Document long : on garde le début (sommaire, intro) + des passages répartis sur tout le reste."""
    if sum(map(len, chunks)) <= max_chars:
        return "\n\n".join(chunks)
    n = max(4, max_chars // max(1, len(chunks[0])))
    head = max(1, n // 3)
    rest, k = chunks[head:], n - head
    step = len(rest) / k
    return "\n\n[…]\n\n".join(chunks[:head] + [rest[int(i * step)] for i in range(k)])

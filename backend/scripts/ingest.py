"""Synchronise data.js -> Supabase (catalogue + embeddings). À relancer après chaque modification de data.js.

    cd backend && uv run python -m scripts.ingest
"""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

from app import db, embeddings
from app.content import strip_accents

HERE = Path(__file__).resolve().parent
DATA_JS = HERE.parents[1] / "data.js"  # le dossier du site (là où se trouve data.js)


def read_catalog() -> dict:
    out = subprocess.run(["node", str(HERE / "dump_catalog.mjs"), str(DATA_JS)], capture_output=True, text=True)
    if out.returncode != 0:
        sys.exit(f"Lecture de data.js impossible :\n{out.stderr}")
    return json.loads(out.stdout)


def to_items(raw: dict) -> list[dict]:
    items = []
    for b in raw["BOOKS"]:
        items.append(dict(
            key=f"book:{b.get('id')}", kind="book", title=b.get("title"), author=b.get("author"),
            description=b.get("desc"), category=b.get("cat") or "Autre", type="Livre",
            license=b.get("license"), link=b.get("link_pdf") or b.get("link_ext") or None, tags=b.get("tags") or [],
        ))
    for r in raw["RESOURCES"]:
        items.append(dict(
            key=f"resource:{r.get('id')}", kind="resource", title=r.get("title"), author=None,
            description=r.get("desc"), category=r.get("cat") or "Autre", type=r.get("type"),
            license=r.get("license"), link=r.get("link") or None, tags=r.get("tags") or [],
        ))
    return items


def check(items: list[dict]) -> None:
    keys = [i["key"] for i in items]
    if not items:
        sys.exit("Catalogue vide : abandon (rien n'est supprimé de la base).")
    if dups := sorted({k for k in keys if keys.count(k) > 1}):
        sys.exit(f"Identifiants en double dans data.js : {dups}")
    if bad := [i["title"] or i["key"] for i in items if i["key"].endswith(":None")]:
        sys.exit(f"Champ `id` manquant pour : {bad}")
    if bad := [i["key"] for i in items if not i["title"]]:
        sys.exit(f"Champ `title` manquant pour : {bad}")


def parts(i: dict) -> list[str]:
    return [p for p in [i["title"], i["author"], i["description"], i["category"], i["type"], " ".join(i["tags"])] if p]


async def main() -> None:
    items = to_items(read_catalog())
    check(items)
    print(f"{len(items)} éléments lus dans data.js — chargement du modèle d'embeddings…")
    embeddings.load()
    # Ce qu'on vectorise : titre, auteur, description, catégorie, type, tags
    vectors = await embeddings.embed_passages([". ".join(parts(i)) for i in items])
    for i in items:
        i["fts_text"] = strip_accents(" ".join(parts(i)))
    await db.connect()
    try:
        n, deleted = await db.sync_catalog(items, vectors)
    finally:
        await db.close()
    print(f"✓ {n} éléments synchronisés, {deleted} supprimé(s) de la base.")


if __name__ == "__main__":
    asyncio.run(main())

"""Accès à PostgreSQL (Supabase) avec asyncpg. Tout le SQL de l'API est ici."""
import asyncpg

from .config import settings

pool: asyncpg.Pool | None = None

# Le vecteur voyage en texte "[0.1,0.2,…]" puis Postgres le convertit : pas de codec spécial à installer.
VEC = "::text::extensions.vector"


async def connect() -> None:
    global pool
    # statement_cache_size=0 : requis si on passe par le "transaction pooler" (port 6543)
    pool = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=5, statement_cache_size=0)


async def close() -> None:
    if pool:
        await pool.close()


def vec(v: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"


# ---------- Catalogue ----------
UPSERT = f"""
insert into public.items (key, kind, title, author, description, category, type, license, link, tags, embedding, fts)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11{VEC}, to_tsvector('french', $12::text))
on conflict (key) do update set
  kind = excluded.kind, title = excluded.title, author = excluded.author, description = excluded.description,
  category = excluded.category, type = excluded.type, license = excluded.license, link = excluded.link,
  tags = excluded.tags, embedding = excluded.embedding, fts = excluded.fts
"""


async def sync_catalog(items: list[dict], vectors: list[list[float]]) -> tuple[int, int]:
    """Aligne la base sur data.js : ajoute/met à jour, supprime ce qui n'existe plus."""
    keys = [it["key"] for it in items]
    async with pool.acquire() as conn, conn.transaction():
        old = {r["key"]: r["link"] for r in await conn.fetch("select key, link from public.items")}
        changed = [it["key"] for it in items if it["key"] in old and old[it["key"]] != it["link"]]
        if changed:  # le lien a changé → ancien contenu et ancien résumé périmés
            await conn.execute("delete from public.chunks where item_key = any($1::text[])", changed)
            await conn.execute(
                "update public.items set summary = null, content_indexed_at = null where key = any($1::text[])", changed
            )
        await conn.executemany(
            UPSERT,
            [
                (it["key"], it["kind"], it["title"], it["author"], it["description"], it["category"],
                 it["type"], it["license"], it["link"], it["tags"], vec(v), it["fts_text"])
                for it, v in zip(items, vectors)
            ],
        )
        status = await conn.execute("delete from public.items where key <> all($1::text[])", keys)
    return len(items), int(status.split()[-1])


async def search_items(q_text: str, q_vec: list[float], limit: int, category: str | None, kind: str | None):
    return await pool.fetch(
        f"select key, kind, title, category, score from public.search_items($1, $2{VEC}, $3, $4, $5)",
        q_text, vec(q_vec), limit, category, kind,
    )


async def get_item(key: str) -> dict | None:
    row = await pool.fetchrow(
        "select key, kind, title, author, link, summary, content_indexed_at from public.items where key = $1", key
    )
    return dict(row) if row else None


async def save_summary(key: str, summary: str) -> None:
    await pool.execute("update public.items set summary = $2 where key = $1", key, summary)


# ---------- Contenu des documents ----------
async def replace_chunks(key: str, chunks: list[str], vectors: list[list[float]]) -> None:
    rows = [(key, i, c, vec(v)) for i, (c, v) in enumerate(zip(chunks, vectors))]
    async with pool.acquire() as conn, conn.transaction():
        await conn.execute("delete from public.chunks where item_key = $1", key)
        await conn.executemany(
            f"insert into public.chunks (item_key, chunk_index, content, embedding) values ($1, $2, $3, $4{VEC})", rows
        )
        await conn.execute("update public.items set content_indexed_at = now() where key = $1", key)


async def get_chunks(key: str) -> list[str]:
    rows = await pool.fetch("select content from public.chunks where item_key = $1 order by chunk_index", key)
    return [r["content"] for r in rows]


async def match_chunks(key: str, q_vec: list[float], k: int = 5):
    return await pool.fetch(
        f"select chunk_index, content, similarity from public.match_chunks($1{VEC}, $2, $3)", vec(q_vec), key, k
    )

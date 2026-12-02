#!/usr/bin/env python3
"""Sincroniza el contenido de Canal 1 y genera data/content.js.

Notas por sección y tipología, programas, videos, parrilla del día e indicadores.

Uso:  python3 scripts/sincronizar_contenido.py
"""
import html
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE = "https://canal1.com.co"
UA = "Mozilla/5.0 (compatible; Canal1Play/1.0)"
OUT = Path(__file__).resolve().parent.parent / "data" / "content.js"
MAX_TEASER = 220
SECTIONS = [
    ("/noticias/politica/", "Política"),
    ("/noticias/nacional/", "Nacional"),
    ("/noticias/economia/", "Economía"),
    ("/noticias/bogota/", "Bogotá"),
    ("/noticias/internacional/", "Mundo"),
    ("/deportes/", "Deportes"),
    ("/entretenimiento/", "Entretenimiento"),
]


def get(path):
    url = path if path.startswith("http") else BASE + path
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception as e:  # noqa: BLE001
            if attempt == 2:
                print(f"  ! {url}: {e}", file=sys.stderr)
                return ""
            time.sleep(2 * (attempt + 1))


def next_data(page_html):
    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', page_html, re.S)
    if not m:
        return {}
    return json.loads(m.group(1)).get("props", {}).get("pageProps", {})


def clean(text, limit=MAX_TEASER):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    text = " ".join(text.split())
    if len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0].rstrip(",.;:") + "…"
    return text


def img(o):
    i = (o or {}).get("image") or {}
    return i.get("src") or ""


def yt_id(src):
    m = re.search(r"(?:embed/|v=|youtu\.be/)([A-Za-z0-9_-]{11})", src or "")
    return m.group(1) if m else None


def dm_id(src):
    m = re.search(r"dailymotion\.com/(?:embed/)?video/([a-z0-9]+)", src or "")
    return m.group(1) if m else None


def tipologia(o, hint=None):
    """Tipo de nota para el visor: decide plantilla y etiqueta."""
    title = (o.get("title") or "").strip()
    pre = (o.get("pretitle") or "").lower()
    if hint in ("opinion", "aliado", "especial"):
        return hint
    if o.get("liveNews"):
        return "en-desarrollo"
    if title.lower().startswith("exclusiva") or "exclusiva" in pre:
        return "exclusiva"
    if (o.get("video") or {}).get("src") or o.get("format") == "video":
        return "video"
    if o.get("gallery"):
        return "galeria"
    if title[:1] in "“\"«":
        return "entrevista"
    if not o.get("format"):
        return "especial"
    return "nota"


def post(o, hint=None):
    if not isinstance(o, dict) or not o.get("title"):
        return None
    v = (o.get("video") or {}).get("src") or ""
    sec = o.get("section") or {}
    prog = o.get("programa") or {}
    return {
        "id": str(o.get("id")),
        "title": clean(o["title"], 200),
        "kicker": clean(o.get("pretitle") or "", 40) or None,
        "teaser": clean(o.get("description") or ""),
        "image": img(o),
        "url": BASE + o["url"] if o.get("url", "").startswith("/") else o.get("link") or o.get("url"),
        "section": sec.get("title") or (prog.get("name") if isinstance(prog, dict) else None),
        "date": o.get("date"),
        "youtube": yt_id(v),
        "dailymotion": dm_id(v),
        "tipo": tipologia(o, hint),
        "author": ((o.get("author") or {}).get("name") or None),
        "caption": clean(((o.get("image") or {}).get("caption") or ""), 140) or None,
        "gallery": [g.get("src") for g in (o.get("gallery") or []) if isinstance(g, dict) and g.get("src")][:20] or None,
    }


def video(o):
    vid = yt_id((o.get("video") or {}).get("src"))
    if not vid:
        return None
    title = clean(o.get("title"), 200)
    return {
        "id": vid,
        "title": title,
        "image": img(o) or f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
        "url": BASE + o["url"] if o.get("url") else None,
        "date": o.get("date"),
        "youtube": vid,
    }


def plist(items, hint=None):
    out, seen = [], set()
    for o in items or []:
        o = o.get("post", o) if isinstance(o, dict) else o
        p = post(o, hint)
        if p and p["id"] not in seen:
            seen.add(p["id"])
            out.append(p)
    return out


def vlist(items):
    out, seen = [], set()
    for o in items or []:
        if not isinstance(o, dict):
            continue
        v = video(o)
        if v and v["id"] not in seen:
            seen.add(v["id"])
            out.append(v)
    return out


def main():
    print("Inicio…")
    home = next_data(get("/"))
    extra = (home.get("page") or {}).get("extra_info") or {}

    print("Programas…")
    progs_html = get("/programas/")
    posters = {}
    for m in re.finditer(r'<a href="/programas/([^"/]+)/?" class="text-center">.*?src="([^"]+)"', progs_html):
        posters.setdefault(m.group(1), html.unescape(m.group(2)).split("?")[0])

    shows = []
    for slug, poster in posters.items():
        print(f"  · {slug}")
        pp = next_data(get(f"/programas/{slug}/"))
        show = pp.get("show") or {}
        ei = show.get("extraInfo") or {}
        fi = ei.get("featured_image") or {}
        cat = ei.get("category") or {}
        shows.append({
            "slug": slug,
            "name": html.unescape(show.get("name") or slug),
            "description": clean(ei.get("description") or show.get("description") or "", 320),
            "category": cat.get("name"),
            "poster": poster,
            "hero": fi.get("url") if isinstance(fi, dict) else None,
            "schedule": [{"day": s.get("day"), "hour": s.get("hour")} for s in (ei.get("schedule") or []) if isinstance(s, dict)],
            "url": f"{BASE}/programas/{slug}/",
            "latest": plist(pp.get("latest"))[:12],
            "chapters": vlist(pp.get("chapters"))[:12],
        })
        time.sleep(0.3)

    print("Videos…")
    vids = next_data(get("/videos/"))

    print("Secciones…")
    sections = []
    for path, name in SECTIONS:
        pp = next_data(get(path))
        sec = pp.get("section") or {}
        posts = plist(sec.get("posts") or pp.get("posts"))
        if posts:
            sections.append({"slug": path.strip("/").split("/")[-1], "name": name, "url": BASE + path, "posts": posts})
            print(f"  · {name}: {len(posts)}")
        time.sleep(0.3)

    schedule = []
    for s in home.get("schedule") or []:
        fi = s.get("featured_image") or {}
        schedule.append({
            "hour": s.get("hour"),
            "name": html.unescape(s.get("name") or ""),
            "slug": s.get("slug"),
            "category": (s.get("category") or {}).get("name"),
            "description": clean(s.get("descriptionShow") or "", 160),
            "image": ((fi.get("sizes") or {}).get("medium_large") or fi.get("url")) if isinstance(fi, dict) else None,
            "cc": bool(s.get("closedCaption")),
        })

    data = {
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": BASE,
        "live": {
            "youtubeChannel": "UCFL53cSDsmpEinezLSleHBA",
            "page": f"{BASE}/senal-en-vivo/",
        },
        "featured": plist(extra.get("featured_news_list")),
        "latest": plist(home.get("posts")),
        "news": plist(home.get("news")),
        "regiones": plist(home.get("regiones")),
        "personajes": plist(home.get("personajes"), "opinion"),
        "opinion": plist(home.get("franjaOpinion"), "opinion"),
        "especiales": plist((extra.get("opening_special") or {}).get("posts_list"), "especial"),
        "aliados": plist(extra.get("aliados1"), "aliado"),
        "rows": {
            "noticentro-1": plist(home.get("noticentro1")),
            "lo-se-todo-colombia": plist(home.get("losetodo")),
            "sin-carreta": plist(home.get("sincarreta")),
            "trending": plist(home.get("trending")),
        },
        "videos": vlist((home.get("videos") or []) + (vids.get("videos") or [])),
        "resumen": vlist(home.get("videosResumen")),
        "markets": [{"name": m.get("name"), "value": m.get("value"), "trend": m.get("upDownClass")} for m in home.get("markets") or []],
        "schedule": schedule,
        "shows": shows,
        "sections": sections,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "/* Canal 1 Play · contenido · scripts/sincronizar_contenido.py */\n"
        "window.CANAL1_DATA = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8",
    )
    n = sum(len(v) for v in data.values() if isinstance(v, list))
    print(f"OK → {OUT} ({n} elementos, {len(shows)} programas, {len(data['videos'])} videos)")


if __name__ == "__main__":
    main()

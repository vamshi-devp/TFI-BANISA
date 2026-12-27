"""
Validates TFI Banisa's 75-card deck and Telugu movie dataset directly from
src/data/cards.ts and src/data/movies.ts, prints graph connectivity metrics,
and generates supabase/seed.sql so client & PostgreSQL server stay 100% in sync.
"""
import re
from pathlib import Path
from collections import Counter, defaultdict

ROOT = Path(__file__).resolve().parent.parent
CARDS_PATH = ROOT / "src" / "data" / "cards.ts"
MOVIES_PATH = ROOT / "src" / "data" / "movies.ts"
SEED_PATH = ROOT / "supabase" / "seed.sql"

def sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"

def parse_cards():
    text = CARDS_PATH.read_text(encoding="utf-8")
    pattern = re.compile(
        r"\{\s*id:\s*'([^']+)',\s*number:\s*(\d+),\s*name:\s*(?:'([^']+)'|\"([^\"]+)\"),"
        r"\s*shortName:\s*(?:'([^']+)'|\"([^\"]+)\"),\s*monogram:\s*'([^']+)',"
        r"\s*category:\s*'([^']+)',\s*epithet:\s*(?:'([^']+)'|\"([^\"]+)\"),"
        r"\s*era:\s*'([^']+)',\s*signatureFilm:\s*(?:'([^']+)'|\"([^\"]+)\"),"
        r"\s*accentColor:\s*'([^']+)',\s*\}",
        re.DOTALL,
    )
    cards = []
    for m in pattern.finditer(text):
        cards.append({
            "id": m.group(1),
            "number": int(m.group(2)),
            "name": m.group(3) or m.group(4),
            "shortName": m.group(5) or m.group(6),
            "monogram": m.group(7),
            "category": m.group(8),
            "epithet": m.group(9) or m.group(10),
            "era": m.group(11),
            "signatureFilm": m.group(12) or m.group(13),
            "accentColor": m.group(14),
        })
    return cards

def parse_movies():
    text = MOVIES_PATH.read_text(encoding="utf-8")
    block_pattern = re.compile(
        r"\{\s*id:\s*'([^']+)',\s*title:\s*(?:'((?:\\'|[^'])+)'|\"([^\"]+)\"),"
        r"\s*year:\s*(\d+),\s*genre:\s*(?:'([^']+)'|\"([^\"]+)\"),"
        r"\s*tagline:\s*(?:'((?:\\'|[^'])+)'|\"([^\"]+)\"),"
        r"\s*credits:\s*\[([^\]]*)\],\s*\}",
        re.DOTALL,
    )
    movies = []
    for m in block_pattern.finditer(text):
        raw_title = m.group(2) if m.group(2) is not None else m.group(3)
        raw_tagline = m.group(7) if m.group(7) is not None else m.group(8)
        raw_credits = m.group(9)
        credits = re.findall(r"'([^']+)'", raw_credits)
        movies.append({
            "id": m.group(1),
            "title": raw_title.replace("\\'", "'"),
            "year": int(m.group(4)),
            "genre": m.group(5) or m.group(6),
            "tagline": raw_tagline.replace("\\'", "'"),
            "credits": credits,
        })
    return movies

def main():
    cards = parse_cards()
    movies = parse_movies()

    print(f"Parsed cards:  {len(cards)}")
    print(f"Parsed movies: {len(movies)}")

    assert len(cards) == 75, f"Expected 75 cards, got {len(cards)}"
    card_ids = [c["id"] for c in cards]
    assert len(set(card_ids)) == 75, "Duplicate card IDs found!"
    cats = Counter(c["category"] for c in cards)
    print("Categories:", dict(cats))
    for cat in ("hero", "heroine", "director", "music_director", "producer"):
        assert cats[cat] == 15, f"Category {cat} has {cats[cat]} cards (expected 15)"

    card_id_set = set(card_ids)
    movie_ids = [m["id"] for m in movies]
    dupes = [k for k, v in Counter(movie_ids).items() if v > 1]
    assert not dupes, f"Duplicate movie IDs: {dupes}"

    adj = defaultdict(set)
    movie_count = Counter()
    bad_refs = []
    single_credit = []

    for m in movies:
        uniq = list(dict.fromkeys(m["credits"]))
        if len(uniq) < 2:
            single_credit.append((m["id"], uniq))
        for cid in uniq:
            if cid not in card_id_set:
                bad_refs.append((m["id"], cid))
            else:
                movie_count[cid] += 1
        for i in range(len(uniq)):
            for j in range(i + 1, len(uniq)):
                a, b = uniq[i], uniq[j]
                if a in card_id_set and b in card_id_set:
                    adj[a].add(b)
                    adj[b].add(a)

    if bad_refs:
        print("ERROR: Unknown card refs:", bad_refs)
        raise SystemExit(1)
    if single_credit:
        print("WARNING: Single-credit movies:", single_credit)

    degrees = sorted([(len(adj[c["id"]]), movie_count[c["id"]], c["id"], c["name"], c["category"]) for c in cards])
    avg_deg = sum(d[0] for d in degrees) / len(degrees)
    total_pairs = sum(len(v) for v in adj.values()) // 2
    print(f"Total unique valid pairs: {total_pairs}")
    print(f"Average neighbors per card: {avg_deg:.1f}")
    print(f"Min degree: {degrees[0][0]} ({degrees[0][3]})")
    print(f"Max degree: {degrees[-1][0]} ({degrees[-1][3]})")
    print("\nLowest 12 cards by degree:")
    for deg, mc, cid, name, cat in degrees[:12]:
        print(f"  deg={deg:2d}  movies={mc:2d}  [{cat:14s}] {name} ({cid})")

    # Check graph connectedness (BFS)
    seen = set()
    q = [cards[0]["id"]]
    seen.add(q[0])
    while q:
        cur = q.pop()
        for nb in adj[cur]:
            if nb not in seen:
                seen.add(nb)
                q.append(nb)
    print(f"\nConnected component size: {len(seen)} / {len(cards)}")
    if len(seen) != len(cards):
        print("DISCONNECTED:", set(card_ids) - seen)

    # Check random hand playability simulation!
    import random
    rng = random.Random(42)
    hits = 0
    trials = 10000
    for _ in range(trials):
        sample = rng.sample(card_ids, 6)
        top, hand = sample[0], sample[1:]
        if any(c in adj[top] for c in hand):
            hits += 1
    print(f"P(at least 1 valid play in random 5-card hand): {hits/trials*100:.1f}%")

    # Generate supabase/seed.sql
    SEED_PATH.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "-- ============================================================================",
        "-- TFI Banisa — Auto-generated seed SQL (75 cards + verified Telugu movies)",
        "-- Generated by scripts/validate_and_seed.py",
        "-- Safe to run multiple times (idempotent UPSERTs).",
        "-- ============================================================================",
        "",
        "BEGIN;",
        "",
        "-- 1. Seed 75 Telugu film personality cards",
        "INSERT INTO public.personality_cards (id, deck_number, name, short_name, monogram, category, epithet, era, signature_film, accent_color)",
        "VALUES",
    ]
    card_rows = []
    for c in cards:
        card_rows.append(
            f"  ({sql_str(c['id'])}, {c['number']}, {sql_str(c['name'])}, {sql_str(c['shortName'])}, "
            f"{sql_str(c['monogram'])}, {sql_str(c['category'])}, {sql_str(c['epithet'])}, "
            f"{sql_str(c['era'])}, {sql_str(c['signatureFilm'])}, {sql_str(c['accentColor'])})"
        )
    lines.append(",\n".join(card_rows))
    lines.append("ON CONFLICT (id) DO UPDATE SET")
    lines.append("  deck_number = EXCLUDED.deck_number,")
    lines.append("  name = EXCLUDED.name,")
    lines.append("  short_name = EXCLUDED.short_name,")
    lines.append("  monogram = EXCLUDED.monogram,")
    lines.append("  category = EXCLUDED.category,")
    lines.append("  epithet = EXCLUDED.epithet,")
    lines.append("  era = EXCLUDED.era,")
    lines.append("  signature_film = EXCLUDED.signature_film,")
    lines.append("  accent_color = EXCLUDED.accent_color;")
    lines.append("")
    lines.append("-- 2. Seed Telugu movies dataset")
    lines.append("INSERT INTO public.movies (id, title, year, genre, tagline)")
    lines.append("VALUES")
    movie_rows = []
    for m in movies:
        movie_rows.append(
            f"  ({sql_str(m['id'])}, {sql_str(m['title'])}, {m['year']}, {sql_str(m['genre'])}, {sql_str(m['tagline'])})"
        )
    lines.append(",\n".join(movie_rows))
    lines.append("ON CONFLICT (id) DO UPDATE SET")
    lines.append("  title = EXCLUDED.title,")
    lines.append("  year = EXCLUDED.year,")
    lines.append("  genre = EXCLUDED.genre,")
    lines.append("  tagline = EXCLUDED.tagline;")
    lines.append("")
    lines.append("-- 3. Seed movie_credits join table (used for server-side combo validation)")
    lines.append("INSERT INTO public.movie_credits (movie_id, card_id)")
    lines.append("VALUES")
    credit_rows = []
    for m in movies:
        for cid in dict.fromkeys(m["credits"]):
            credit_rows.append(f"  ({sql_str(m['id'])}, {sql_str(cid)})")
    lines.append(",\n".join(credit_rows))
    lines.append("ON CONFLICT (movie_id, card_id) DO NOTHING;")
    lines.append("")
    lines.append("COMMIT;")
    lines.append("")

    SEED_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"\nGenerated {SEED_PATH} ({len(credit_rows)} movie_credits rows).")

if __name__ == "__main__":
    main()

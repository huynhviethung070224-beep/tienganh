"""Build bank/vocab.sqlite from the Vietnamese Wiktionary extract.

Needs:
  /tmp/viwiktextract.jsonl.gz
  /tmp/wordnet.zip

The app reads the finished database. Run this only when rebuilding the bank.
"""

from __future__ import annotations

import gzip
import json
import re
import sqlite3
import unicodedata
import zipfile
from pathlib import Path

from wordfreq import zipf_frequency

ROOT = Path(__file__).resolve().parents[1]
DUMP = Path("/tmp/viwiktextract.jsonl.gz")
WORDNET_ZIP = Path("/tmp/wordnet.zip")
OUT = ROOT / "bank" / "vocab.sqlite"
TARGET = 50_000
ZIPF_EASY = 6.35

POS = {
    "noun": "danh từ",
    "verb": "động từ",
    "adj": "tính từ",
    "adv": "trạng từ",
    "prep": "giới từ",
    "conj": "liên từ",
    "pron": "đại từ",
    "intj": "thán từ",
    "num": "số từ",
    "det": "mạo từ",
}

LEX_TOPIC = {
    "noun.food": "Đồ ăn",
    "verb.consumption": "Đồ ăn",
    "noun.body": "Sức khỏe",
    "verb.body": "Sức khỏe",
    "noun.animal": "Động vật",
    "noun.plant": "Cây cối",
    "noun.person": "Con người",
    "noun.feeling": "Cảm xúc",
    "verb.emotion": "Cảm xúc",
    "noun.motive": "Cảm xúc",
    "adj.all": "Tính cách",
    "adj.pert": "Tính cách",
    "adj.ppl": "Tính cách",
    "noun.attribute": "Tính cách",
    "noun.state": "Tính cách",
    "verb.stative": "Tính cách",
    "noun.act": "Hành động",
    "verb.change": "Hành động",
    "verb.creation": "Hành động",
    "verb.contact": "Hành động",
    "verb.motion": "Đi lại",
    "verb.social": "Xã hội",
    "noun.group": "Xã hội",
    "noun.communication": "Ngôn ngữ",
    "verb.communication": "Ngôn ngữ",
    "noun.cognition": "Học tập",
    "verb.cognition": "Học tập",
    "verb.perception": "Học tập",
    "noun.possession": "Tiền bạc",
    "verb.possession": "Tiền bạc",
    "noun.artifact": "Đồ dùng",
    "noun.location": "Nơi chốn",
    "noun.time": "Thời gian",
    "noun.quantity": "Số lượng",
    "noun.object": "Thiên nhiên",
    "noun.substance": "Thiên nhiên",
    "verb.weather": "Thiên nhiên",
    "noun.event": "Sự việc",
    "noun.process": "Sự việc",
    "verb.competition": "Thể thao",
    "adv.all": "Cách nói",
}

SPECIFIC = (
    ("Trường học", ("trường học", "học sinh", "giáo viên", "lớp học", "bài tập")),
    ("Đồ ăn", ("thức ăn", "món ăn", "đồ uống", "trái cây", "gia vị", "quả táo")),
    ("Sức khỏe", ("bệnh viện", "bác sĩ", "căn bệnh", "triệu chứng", "sức khỏe")),
    ("Cảm xúc", ("cảm xúc", "cảm giác", "cảm thấy", "xúc động")),
    ("Công việc", ("công việc", "nghề nghiệp", "văn phòng", "đồng nghiệp")),
    ("Đi lại", ("du lịch", "sân bay", "giao thông", "máy bay", "nhà ga")),
    ("Công nghệ", ("máy tính", "phần mềm", "điện thoại")),
    ("Thể thao", ("thể thao", "vận động viên", "trận đấu")),
    ("Nghệ thuật", ("âm nhạc", "nghệ thuật", "hội họa", "bài hát", "bộ phim")),
    ("Pháp luật", ("pháp luật", "tòa án", "luật sư")),
    ("Nhà cửa", ("ngôi nhà", "căn phòng", "đồ đạc")),
    ("Thiên nhiên", ("thời tiết", "khí hậu")),
    ("Động vật", ("động vật", "loài chim", "loài cá")),
    ("Cây cối", ("cây cối", "bông hoa")),
)

BLOCK = {
    "asshole", "bastard", "bitch", "blowjob", "bollocks", "boner", "bullshit", "butthole",
    "clit", "clusterfuck", "cock", "cocksucker", "cum", "cunt", "dick", "dickhead", "dildo",
    "dyke", "fag", "faggot", "fuck", "fucker", "fucking", "handjob", "jackass", "jizz",
    "motherfucker", "nigger", "nigga", "penis", "piss", "porn", "pussy", "rape", "rapist",
    "retard", "shit", "shithead", "slut", "spic", "tits", "twat", "vagina", "wank", "whore",
    "bestiality", "erotic", "pornographic", "pornography", "orgasm",
}

INFLECTED = {
    "said", "went", "made", "got", "took", "came", "saw", "knew", "thought", "found", "gave", "told",
    "left", "felt", "kept", "held", "brought", "began", "wrote", "sat", "stood", "heard", "meant",
    "met", "paid", "led", "grew", "sent", "built", "spent", "sold", "spoke", "lost", "ran", "ate",
    "fell", "wore", "chose", "drew", "drove", "flew", "forgot", "hid", "rode", "rose", "sang", "sank",
    "shook", "slept", "stole", "swam", "threw", "woke", "broke", "bought", "caught", "taught", "fought",
    "sought", "dealt", "lent", "shot", "hurt", "gone", "seen", "taken", "given", "known", "shown",
    "grown", "drawn", "thrown", "written", "spoken", "broken", "chosen", "frozen", "driven", "eaten",
    "fallen", "forgotten", "hidden", "ridden", "risen", "sung",
}

CLOSED = {
    "the", "an", "of", "and", "or", "but", "if", "than", "then", "there", "here",
    "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them",
    "my", "your", "his", "its", "our", "their", "this", "that", "these", "those",
    "what", "which", "who", "whom", "whose", "am", "is", "are", "was", "were",
    "be", "been", "being", "do", "does", "did", "done", "have", "has", "had",
    "will", "would", "shall", "should", "can", "could", "may", "might", "must",
}

INFLECT = (
    "số nhiều", "quá khứ", "phân từ", "ngôi thứ", "so sánh hơn", "so sánh nhất",
    "danh động từ", "viết tắt của", "chia ở", "cách viết khác", "dạng khác của",
)
LEMMA = re.compile(r"^[a-z]{3,24}$")
WIKI = re.compile(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]")
TMPL = re.compile(r"\{\{[^}]*\}\}")
BRACK = re.compile(r"\[[^\]]*\]")
PAREN = re.compile(r"\([^)]*\)")
SPACE = re.compile(r"\s+")
WN_POS = {"noun": "n", "verb": "v", "adj": "a", "adv": "r"}


def clean(text: str) -> str:
    text = WIKI.sub(r"\1", text or "")
    text = TMPL.sub("", text)
    text = BRACK.sub("", text)
    text = PAREN.sub("", text)
    text = text.replace("'''", "").replace("''", "")
    text = re.sub(r"[&()]+", " ", text)
    text = text.replace(";", ",")
    text = SPACE.sub(" ", text)
    text = re.sub(r"\s*,\s*", ", ", text)
    text = re.sub(r"(,\s*){2,}", ", ", text).strip(" .,;")
    if len(text) > 72:
        text = text[:72].rsplit(" ", 1)[0].rstrip(" ,;")
    return text


def vietnamese(text: str) -> bool:
    if "đ" in text.lower():
        return True
    return any(unicodedata.combining(ch) for ch in unicodedata.normalize("NFD", text))


def usable(text: str, lemma: str) -> bool:
    if len(text) < 2:
        return False
    low = text.lower()
    if low == lemma or any(bad in low for bad in INFLECT) or low.startswith(("như ", "xem ", "cùng ")):
        return False
    if vietnamese(text) or "," in text:
        return True
    padded = f" {low} "
    return any(cue in padded for cue in (" của ", " và ", " với ", " không ", " được ", " màu ", " con "))


def learner_gloss(glosses: list[str]) -> str:
    cleaned = []
    for gloss in glosses:
        low = gloss.lower()
        if low.startswith(("sự ", "cuộc ", "tính ")):
            gloss = gloss.split(" ", 1)[1].strip(" ,")
        if any(skip in gloss.lower() for skip in ("sờ mó", "bắt mạch", "phá bóng")) and len(glosses) > 1:
            continue
        if gloss:
            cleaned.append(gloss)
    gloss = cleaned[0] if cleaned else glosses[0]
    return gloss[:1].upper() + gloss[1:] if gloss else gloss


def load_wordnet(dest: Path) -> dict[tuple[str, str], str]:
    if not (dest / "wordnet" / "lexnames").exists():
        dest.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(WORDNET_ZIP) as zf:
            zf.extractall(dest)
    base = dest / "wordnet"
    lexnames = [line.split()[1] for line in (base / "lexnames").read_text(encoding="utf-8").splitlines() if len(line.split()) >= 2]
    files = {"n": "noun", "v": "verb", "a": "adj", "r": "adv"}
    offsets: dict[tuple[str, str], str] = {}
    for code, name in files.items():
        for line in (base / f"data.{name}").read_text(encoding="latin-1").splitlines():
            if line[:1].isdigit():
                offset, lex_i = line.split(" ", 2)[:2]
                offsets[(code, offset)] = lexnames[int(lex_i)]
    lemma_topic: dict[tuple[str, str], str] = {}
    for code, filename in {"n": "index.noun", "v": "index.verb", "a": "index.adj", "r": "index.adv"}.items():
        for line in (base / filename).read_text(encoding="latin-1").splitlines():
            if not line or line.startswith(" "):
                continue
            parts = line.split()
            synset_cnt = int(parts[2])
            pointer_cnt = int(parts[3])
            start = 4 + pointer_cnt + 2
            synsets = parts[start : start + synset_cnt]
            lex = ""
            for offset in synsets[:4]:
                name = offsets.get((code, offset), "")
                if name in LEX_TOPIC:
                    lex = name
                    break
            if not lex and synsets:
                lex = offsets.get((code, synsets[0]), "")
            lemma_topic[(parts[0].replace("_", "").lower(), code)] = LEX_TOPIC.get(lex, "Khác")
    if lemma_topic.get(("apple", "n")) != "Đồ ăn" or lemma_topic.get(("cat", "n")) != "Động vật":
        raise SystemExit("WordNet map looks wrong")
    return lemma_topic


def topic_for(lemma: str, pos: str, gloss: str, wordnet: dict[tuple[str, str], str]) -> str:
    topic = wordnet.get((lemma, WN_POS.get(pos, ""))) or wordnet.get((lemma, "n")) or wordnet.get((lemma, "v")) or "Khác"
    hay = gloss.lower()
    for name, keys in SPECIFIC:
        if any(key in hay for key in keys):
            return name
    return topic


def collect() -> dict[str, list[dict]]:
    found: dict[str, list[dict]] = {}
    with gzip.open(DUMP, "rt", encoding="utf-8") as handle:
        for line in handle:
            obj = json.loads(line)
            if obj.get("lang_code") != "en":
                continue
            raw = str(obj.get("word") or "").strip()
            lemma = raw.lower()
            pos = obj.get("pos") or ""
            if not raw or raw[:1].isupper() or lemma in BLOCK or lemma in CLOSED or lemma in INFLECTED or pos not in POS or not LEMMA.match(lemma):
                continue
            glosses = []
            sense_count = 0
            example = ""
            for sense in obj.get("senses") or []:
                raw_gloss = (sense.get("glosses") or [""])[0]
                gloss = clean(str(raw_gloss))
                if usable(gloss, lemma):
                    sense_count += 1
                    if len(glosses) < 3:
                        glosses.append(gloss)
                if not example:
                    for item in sense.get("examples") or []:
                        text = clean(str(item.get("text") or "")) if isinstance(item, dict) else ""
                        if text and re.search(r"[A-Za-z]", text) and lemma in text.lower():
                            example = text
                            break
            meaning = learner_gloss(glosses) if glosses else ""
            if not meaning:
                continue
            found.setdefault(lemma, []).append({"pos": pos, "meaning": meaning, "example": example, "senses": sense_count})
    return found


def choose(options: list[dict]) -> dict:
    order = {"noun": 0, "verb": 1, "adj": 2, "adv": 3}

    def rank(row: dict) -> tuple[int, int]:
        return (-int(row["senses"]), order.get(row["pos"], 9))

    return sorted(options, key=rank)[0]


def assign_levels(rows: list[dict]) -> list[dict]:
    kept = []
    extra = []
    for row in rows:
        zipf = zipf_frequency(row["lemma"], "en")
        row["zipf"] = zipf
        if zipf >= ZIPF_EASY:
            continue
        if zipf > 0:
            kept.append(row)
        else:
            extra.append(row)
    kept.sort(key=lambda row: (-row["zipf"], row["lemma"]))
    if len(kept) < TARGET:
        extra.sort(key=lambda row: row["lemma"])
        kept.extend(extra[: TARGET - len(kept)])
    kept = kept[:TARGET]
    cuts = (("B1", 8_000), ("B2", 12_000), ("C1", 15_000), ("C2", 15_000))
    cursor = 0
    for level, size in cuts:
        for row in kept[cursor : cursor + size]:
            row["level"] = level
        cursor += size
    for row in kept[cursor:]:
        row["level"] = "C2"
    for index, row in enumerate(kept, start=1):
        row["rank"] = index
    return kept


def main() -> None:
    if not DUMP.exists() or not WORDNET_ZIP.exists():
        raise SystemExit("Thiếu file Wiktionary hoặc WordNet trong /tmp.")
    print("Đang đọc WordNet...")
    wordnet = load_wordnet(Path("/tmp/wn-bank"))
    print("Đang đọc từ điển...")
    grouped = collect()
    rows = []
    for lemma, options in grouped.items():
        picked = choose(options)
        picked["lemma"] = lemma
        rows.append(picked)
    print(f"Từ có nghĩa tiếng Việt: {len(rows)}")
    chosen = assign_levels(rows)
    print(f"Giữ lại: {len(chosen)}")
    for row in chosen:
        row["topic"] = topic_for(row["lemma"], row["pos"], row["meaning"], wordnet)
        row["pos_vi"] = POS[row["pos"]]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        OUT.unlink()
    db = sqlite3.connect(OUT)
    db.execute("PRAGMA journal_mode = DELETE")
    db.execute(
        """CREATE TABLE words (
            id INTEGER PRIMARY KEY,
            lemma TEXT NOT NULL,
            pos TEXT NOT NULL,
            meaning_vi TEXT NOT NULL,
            example_en TEXT NOT NULL DEFAULT '',
            level TEXT NOT NULL,
            topic TEXT NOT NULL,
            rank INTEGER NOT NULL
        )"""
    )
    db.executemany(
        "INSERT INTO words (lemma, pos, meaning_vi, example_en, level, topic, rank) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [(row["lemma"], row["pos_vi"], row["meaning"], row["example"], row["level"], row["topic"], row["rank"]) for row in chosen],
    )
    db.execute("CREATE INDEX words_filter ON words(level, topic, rank)")
    db.execute("CREATE INDEX words_lemma ON words(lemma)")
    db.commit()
    print("level", db.execute("SELECT level, count(*) FROM words GROUP BY level").fetchall())
    print("topic", db.execute("SELECT topic, count(*) FROM words GROUP BY topic ORDER BY 2 DESC").fetchall())
    print("samples")
    for lemma in ("describe", "borrow", "apple", "blue", "green", "follow", "stand", "tax", "feeling", "school", "although", "mitigate", "serendipity", "drive", "save", "fast"):
        print(lemma, db.execute("SELECT pos, meaning_vi, level, topic FROM words WHERE lemma = ?", (lemma,)).fetchone())
    for level in ("B1", "B2", "C1", "C2"):
        print(level, db.execute("SELECT lemma, meaning_vi FROM words WHERE level = ? ORDER BY rank LIMIT 8", (level,)).fetchall())
    print("wrote", OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()

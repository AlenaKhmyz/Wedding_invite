#!/usr/bin/env python3
"""Собирает персональные приглашения: output/<шаблон>/<гость>.html"""
import csv, json, html, re, shutil
from pathlib import Path

root = Path(__file__).parent
cfg = json.loads((root / "config.json").read_text(encoding="utf-8"))
# список «имя → номер билета» кладётся в страницы как JSON (экранируем </ на случай странных имён)
def _check_tickets(items):
    """Каждый гость в config.json обязан иметь имя, номер и пол (m/f); имена и номера не повторяются."""
    errs, names, nums = [], {}, {}
    for i, it in enumerate(items, 1):
        who = it.get("name") or f"запись №{i}"
        if not str(it.get("name", "")).strip():
            errs.append(f"#{i}: не указано имя")
        if not isinstance(it.get("ticket"), int) or it["ticket"] < 1:
            errs.append(f"{who}: «ticket» должен быть целым числом от 1")
        if it.get("gender") not in ("m", "f"):
            errs.append(f"{who}: укажи «gender»: \"m\" (мужской) или \"f\" (женский)")
        key = str(it.get("name", "")).strip().lower().replace("ё", "е")
        if key in names:
            errs.append(f"{who}: имя повторяется (уже есть «{names[key]}»)")
        names[key] = who
        if it.get("ticket") in nums:
            errs.append(f"{who}: номер {it.get('ticket')} уже у «{nums[it['ticket']]}»")
        nums[it.get("ticket")] = who
    if errs:
        raise SystemExit("config.json → tickets:\n  - " + "\n  - ".join(errs))

def _load_tickets():
    """Гости с номерами лежат в локальном .env (не в репозитории): «имя | номер | пол | как показывать»."""
    f = root / ".env"
    items = []
    if f.exists():
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            p = [x.strip() for x in line.split("|")]
            if len(p) < 3 or not p[1].isdigit():
                raise SystemExit(f".env, строка {n}: нужно «имя | номер | m/f | как показывать (необязательно)»")
            it = {"name": p[0], "ticket": int(p[1]), "gender": p[2]}
            if len(p) > 3 and p[3]:
                it["display"] = p[3]
            items.append(it)
    else:
        print("⚠ .env не найден: сердечко на странице работать не будет (нет списка гостей)")
    return items

_tickets = _load_tickets()
_check_tickets(_tickets)
def _norm(x):
    return re.sub(r"\s+", " ", str(x).lower().replace("ё", "е")).strip()
def _hh(s):
    """тот же хэш, что и в JS (hh): FNV-1a + вторая ветка по кодовым единицам UTF-16"""
    s = "wedding-2027|" + s
    u = s.encode("utf-16-le"); a, b = 0x811c9dc5, 0x9747b28c
    for i in range(0, len(u), 2):
        c = u[i] | (u[i + 1] << 8)
        a ^= c; a = (a * 16777619) & 0xffffffff
        b ^= c; b = (b * 0x85ebca6b) & 0xffffffff; b ^= b >> 13
    return "%08x%08x" % (a, b)
def _public(t):
    """В страницу попадают только хэш имени, номер, пол и (если нужно) короткое имя — самих имён в коде нет"""
    o = {"h": _hh(_norm(t["name"])), "ticket": t["ticket"], "gender": t["gender"]}
    d = t.get("display")
    if d:
        if d == t["name"].split()[0]: o["first"] = 1
        else: o["display"] = d
    return o
TICKETS_JSON = json.dumps([_public(t) for t in _tickets], ensure_ascii=False).replace("</", "<\\/")
# локальная таблица ссылок для рассылки (в .gitignore)
import csv as _csv, urllib.parse as _up
if _tickets:
    _base = cfg.get("site_url", "")
    with (root / "guest_links.csv").open("w", encoding="utf-8-sig", newline="") as _f:
        _w = _csv.writer(_f); _w.writerow(["№", "Имя", "Ссылка"])
        for _t in _tickets:
            _w.writerow([_t["ticket"], _t["name"], _base + "?name=" + _up.quote(_t["name"])])
import base64
_img = root / "assets" / "cats.jpg"
cfg["cats_img"] = ("data:image/jpeg;base64," + base64.b64encode(_img.read_bytes()).decode()) if _img.exists() else ""
_aj = root / "extras" / "audio.js"
AUDIO_JS = _aj.read_text(encoding="utf-8") if _aj.exists() else ""
_bf = root / "extras" / "btnfx.js"
if _bf.exists(): AUDIO_JS += "\n" + _bf.read_text(encoding="utf-8")
_cv = root / "extras" / "curtain.js"
if _cv.exists(): AUDIO_JS += "\n" + _cv.read_text(encoding="utf-8")
_ef = root / "extras" / "emojifix.js"
if _ef.exists(): AUDIO_JS += "\n" + _ef.read_text(encoding="utf-8")
_ch = root / "extras" / "curtain-head.html"
CURTAIN_HEAD = _ch.read_text(encoding="utf-8") if _ch.exists() else ""
guests = list(csv.DictReader((root / "guests.csv").open(encoding="utf-8")))
out = root / "output"
shutil.rmtree(out, ignore_errors=True)

def slug(s):
    t = str.maketrans("абвгдеёжзийклмнопрстуфхцчшщъыьэюя", "abvgdeezzijklmnoprstufhccss_y_eua".replace("_","")[:0] or "abvgdeezzijklmnoprstufhccss'y'eua")
    s = s.lower().translate(t)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "guest"

templates = sorted((root / "templates").glob("*.html"))
links = []
for tpl in templates:
    text = tpl.read_text(encoding="utf-8")
    d = out / tpl.stem
    d.mkdir(parents=True)
    for g in guests:
        data = {**cfg, **g}
        page = re.sub(r"\{\{(\w+)\}\}", lambda m: html.escape(data.get(m.group(1), "")), text)
        page = page.replace("__TICKETS__", TICKETS_JSON).replace("/*AUDIO_JS*/", AUDIO_JS).replace("<!--CURTAIN_HEAD-->", CURTAIN_HEAD)
        fn = f"{slug(g['name'])}.html"
        (d / fn).write_text(page, encoding="utf-8")
        links.append((tpl.stem, g["name"], f"{tpl.stem}/{fn}"))

# --- секретная страница /love (она же 404): пара берётся из первого шаблона ---
love_src = root / "extras" / "love.html"
if love_src.exists() and templates:
    base = templates[0].read_text(encoding="utf-8")
    def grab(pattern):
        m = re.search(pattern, base, re.S)
        if not m:
            raise SystemExit(f"love.html: не найден фрагмент {pattern!r} в шаблоне")
        return m.group(0)
    page = love_src.read_text(encoding="utf-8")
    page = (page.replace("<!--ROOT_VARS-->", grab(r":root\{[^}]*\}"))
                .replace("<!--DANCE_CSS-->", grab(r"\.skin\{.*?(?=/\* -+ текст)"))
                .replace("<!--SYMBOLS-->", grab(r'<svg width="0" height="0".*?</defs></svg>'))
                .replace("<!--STAGE-->", grab(r'<svg class="stage" id="stage".*?</svg>').replace(' id="stage"', "")))
    ldata = {**cfg, "bride_i": cfg.get("bride", "?")[:1], "groom_i": cfg.get("groom", "?")[:1]}
    page = re.sub(r"\{\{(\w+)\}\}", lambda m: html.escape(ldata.get(m.group(1), "")), page)
    page = page.replace("__TICKETS__", TICKETS_JSON).replace("/*AUDIO_JS*/", AUDIO_JS).replace("<!--CURTAIN_HEAD-->", CURTAIN_HEAD)
    (out / "love").mkdir()
    (out / "love" / "index.html").write_text(page, encoding="utf-8")
    (out / "404.html").write_text(page, encoding="utf-8")

# главная страница = превью приглашения (первый шаблон, первый гость)
if links:
    (out / "index.html").write_text((out / links[0][2]).read_text(encoding="utf-8"), encoding="utf-8")
_qr = root / "assets" / "qr.png"
if _qr.exists(): shutil.copy(_qr, out / "qr.png")
_pv = root / "assets" / "preview.png"
if _pv.exists(): shutil.copy(_pv, out / "preview.png")
print(f"Готово: {len(links)} страниц → {out}")

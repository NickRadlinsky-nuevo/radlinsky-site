#!/usr/bin/env python3
"""Швидка перевірка всіх статей перед викладенням (кілька секунд).
Запуск з папки сайту:  python3 _templates/dentart-tools/perevirka.py
Нічого не змінює. Якщо знайшла поломку, друкує її й повертає код 1."""
import collections, glob, json, os, re, sys
from html.parser import HTMLParser
from urllib.parse import unquote, urlparse
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
SITE = "https://radlinsky.com.ua"
VOID = set("area base br col embed hr img input link meta source track wbr path circle rect line polyline polygon use".split())
VIDOMI = {"Fу", "Fтр", "неREM"}          # змішані букви, так і має бути (індекси у формулах)
found = collections.defaultdict(list)


def add(kind, page, what=""):
    found[kind].append(f"{page}  {what}".rstrip())


class Page(HTMLParser):
    def __init__(self, name, raw):
        super().__init__()
        self.name, self.stack, self.ids, self.imgs, self.links = name, [], [], [], []
        self.classes, self.words, self.skip = set(), [], False
        self.feed(raw)
        if self.stack:
            add("не закрито теги", name, str(self.stack[:3]))

    def handle_starttag(self, t, attrs):
        d = dict(attrs)
        if len(d) != len(attrs):
            add("атрибут двічі в одному тегу", self.name, f"<{t}> рядок {self.getpos()[0]}")
        self.classes.update((d.get("class") or "").split())
        if "id" in d: self.ids.append(d["id"])
        if t == "img": self.imgs.append(d)
        if t == "a": self.links.append((d.get("href") or "", d.get("class") or ""))
        if t in ("script", "style"): self.skip = True
        if t not in VOID: self.stack.append(t)

    def handle_startendtag(self, t, attrs):
        self.handle_starttag(t, attrs)
        if t not in VOID: self.stack.pop()

    def handle_endtag(self, t):
        if t in ("script", "style"): self.skip = False
        if t in VOID: return
        if self.stack and self.stack[-1] == t: self.stack.pop()
        else: add("теги переплутано", self.name, f"</{t}> рядок {self.getpos()[0]}")

    def handle_data(self, x):
        if not self.skip: self.words.append(x)


raw = {os.path.basename(p): open(p, encoding="utf-8").read() for p in glob.glob(ROOT + "/*.html")}
arts = sorted(f for f in raw if f.startswith("statti"))
pages = {f: Page(f, raw[f]) for f in arts}
allids = {f: set(re.findall(r'\bid="([^"]+)"', t)) for f, t in raw.items()}
sizes = {}


def size(rel):
    if rel not in sizes:
        try:
            with Image.open(os.path.join(ROOT, rel)) as im: sizes[rel] = im.size
        except Exception: sizes[rel] = None
    return sizes[rel]


def target(href, cur):
    u = urlparse(href); p = unquote(u.path).lstrip("/")
    if not u.path: return cur, u.fragment
    if not p: return "index.html", u.fragment
    for c in (p, p + ".html", os.path.join(p, "index.html")):
        if os.path.isfile(os.path.join(ROOT, c)): return c, u.fragment
    return None, u.fragment


titles, descs = collections.defaultdict(list), collections.defaultdict(list)
for f, p in pages.items():
    t = raw[f]; head = t[:t.find("</head>")]; css = " ".join(re.findall(r"<style>(.*?)</style>", t, re.S))
    if not t.rstrip().endswith("</html>"): add("файл обірвано", f)
    for h, _ in p.links:
        if h.startswith("tel:") and h != "tel:+380661918300": add("телефон у низу сторінки не наш", f, h)
    twice = [k for k, c in collections.Counter(p.ids).items() if c > 1]
    if twice: add("однакові id", f, str(twice))
    m = re.search(r"<title>(.*?)</title>", head, re.S); titles[m[1].strip() if m else ""].append(f)
    m = re.search(r'name="description" content="([^"]*)"', head); descs[m[1].strip() if m else ""].append(f)
    m = re.search(r'rel="canonical" href="([^"]*)"', head)
    if "noindex" not in head and (not m or m[1] != f"{SITE}/{f[:-5]}"): add("canonical веде не на себе", f)
    m = re.search(r'og:image" content="%s/([^"]+)"' % SITE, head)
    if not m or not size(m[1]): add("немає картинки для месенджерів", f)
    elif size(m[1])[0] < 200: add("картинка для месенджерів замала", f, f"{m[1]} {size(m[1])}")
    for j in re.findall(r'application/ld\+json">(.*?)</script>', t, re.S):
        try: json.loads(j)
        except ValueError as e: add("JSON-LD не читається", f, str(e))
    for d in p.imgs:
        s = d.get("src") or ""
        if s.startswith("http"): continue
        z = size(s)
        if not z: add("немає файлу фото", f, s); continue
        if "alt" not in d: add("фото без alt", f, s)
        if (d.get("width") or "").isdigit() and (d.get("height") or "").isdigit():
            if abs(int(d["width"]) / int(d["height"]) / (z[0] / z[1]) - 1) > .03: add("розміри фото в коді не ті", f, s)
    for c in ("gal", "galc", "dtable"):
        if c in p.classes and "." + c not in css: add("клас є, а стилю немає (фото або таблиця зламаються)", f, "." + c)
    for h, _ in p.links:
        h = h.replace(SITE, "", 1) or "/"
        if h.startswith(("http", "mailto:", "tel:", "//")): continue
        g, a = target(h, f)
        if not g or h == "#": add("посилання нікуди", f, h)
        elif a and g in allids and a not in allids[g]: add("якоря немає", f, h)
    text = " ".join(p.words)
    for w in set(re.findall(r"[A-Za-zА-Яа-яіїєґІЇЄҐёЁ]+", text)) - VIDOMI:
        if re.search(r"[A-Za-z]", w) and re.search(r"[А-Яа-яіїєґІЇЄҐёЁ]", w): add("латинка й кирилиця в одному слові", f, w)
    for w in re.findall(r"\w+\u00ad\w+", text): add("м'який перенос у слові", f, w)

for name, d in (("title", titles), ("description", descs)):
    for v, fs in d.items():
        if not v or len(fs) > 1: add(f"{name} порожній або однаковий", " | ".join(fs), v[:80])

locs = re.findall(r"<loc>%s/([^<]*)</loc>" % SITE, open(ROOT + "/sitemap.xml", encoding="utf-8").read())
cards = {target(h, "")[0] for h, c in pages["statti.html"].links if "scard" in c}
for f in arts:
    if "noindex" in raw[f][:6000]: continue
    if f[:-5] not in locs: add("немає в sitemap.xml", f)
    if f not in cards and f not in ("statti.html", "statti-radlinsky.html", "statti-ponomarenko.html"): add("немає картки в архіві", f)
for y in sorted(set(re.findall(r"<span>(\d{4}) рік</span>", raw["statti.html"]))):
    if f'id="r{y}"' not in raw["statti.html"] or f'href="#r{y}"' not in raw["statti.html"]: add("рік без переходу вгорі архіву", "statti.html", y)

for k, v in found.items():
    print(f"\n{k}: {len(v)}")
    for x in v[:15]: print("   ", x)
print(f"\nПеревірено сторінок: {len(arts)}. " + ("Є що виправити." if found else "Усе гаразд."))
sys.exit(bool(found))

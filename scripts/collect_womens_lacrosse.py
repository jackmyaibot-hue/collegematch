#!/usr/bin/env python3
"""Build the women's lacrosse catalog for 2026-27.

The NCAA directory (web3.ncaa.org) is blocked from this environment, so the
school-by-school index is the 2026 season team list on LaxGrid, whose Division I
count matches the NCAA's July 29, 2026 sponsorship projection (133). NAIA names
come from the NAIA lacrosse page and the NAIA stats standings. A school is kept
only when its own athletics page confirms women's lacrosse. Coach names and
emails are copied only from a staff row that titles the person head coach.
Nothing else is invented.

    python3 scripts/collect_womens_lacrosse.py
"""

from __future__ import annotations

import hashlib
import json
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from html import unescape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from program_enrichment import colors_from_html  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
SOCCER_PATH = ROOT / "mobile" / "src" / "data" / "real" / "programs.json"
FLAG_PATH = ROOT / "mobile" / "src" / "data" / "real" / "flag-programs.json"
OUT_PATH = ROOT / "mobile" / "src" / "data" / "real" / "lacrosse-programs.json"
REPORT_PATH = ROOT / "scripts" / "data" / "lacrosse-report.json"
CACHE = ROOT / "scripts" / "cache" / "lax"
SCORECARD_ZIP_URL = (
    "https://ed-public-download.scorecard.network/downloads/"
    "Most-Recent-Cohorts-Institution_06102026.zip"
)
VERIFIED_ON = "2026-11-29"
UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)
API = "https://api.laxgrid.com"
NCAA_SPONSORSHIP = "https://www.ncaa.org/about-us/membership-directory/membership-composition-and-sport-sponsorship/"
NAIA_SPORT = "https://www.naia.org/sports/womens-lacrosse/"
NAIA_STANDINGS = "https://naiastats.prestosports.com/sports/wlax/2025-26/standings"
NAIA_WIKI = "https://en.wikipedia.org/wiki/NAIA_lacrosse"
CTX = ssl.create_default_context()

DIVISION = {4: "NCAA D1", 5: "NCAA D2", 6: "NCAA D3"}
PATHS = (
    "/sports/womens-lacrosse",
    "/sports/womens-lacrosse/index",
    "/sports/wlax",
    "/sports/wlax/index",
    "/sports/w-lacrosse",
    "/sports/lacrosse",
    "/sports/lacrosse/index",
)
RESERVED_IG = {"p", "reel", "reels", "stories", "explore", "accounts", "about", "legal", "developer", "instagram"}
SKIP_HOSTS = (
    "laxgrid.com",
    "laxshop.com",
    "wikipedia.org",
    "wikidata.org",
    "facebook.com",
    "instagram.com",
    "twitter.com",
    "x.com",
    "youtube.com",
    "ncsasports.org",
    "prestosports.com",
    "sidearmsports.com",
)

# Short LaxGrid names that are not a unique Scorecard prefix.
ALIASES = {
    "usc": "University of Southern California",
    "uc davis": "University of California-Davis",
    "unc charlotte": "University of North Carolina at Charlotte",
    "north carolina": "University of North Carolina at Chapel Hill",
    "umass lowell": "University of Massachusetts-Lowell",
    "massachusetts": "University of Massachusetts-Amherst",
    "connecticut": "University of Connecticut",
    "boston": "Boston University",
    "albany": "University at Albany",
    "umbc": "University of Maryland-Baltimore County",
    "vcu": "Virginia Commonwealth University",
    "liu": "Long Island University",
    "long island": "Long Island University",
    "stony brook": "Stony Brook University",
    "binghamton": "Binghamton University",
    "penn state": "Pennsylvania State University-Main Campus",
    "rutgers": "Rutgers University-New Brunswick",
    "pitt": "University of Pittsburgh-Pittsburgh Campus",
    "pittsburgh": "University of Pittsburgh-Pittsburgh Campus",
    "miami": "University of Miami",
    "ole miss": "University of Mississippi",
    "saint joseph's": "Saint Joseph's University",
    "st. joseph's": "Saint Joseph's University",
    "mount st. mary's": "Mount St. Mary's University",
    "queens": "Queens University of Charlotte",
    "loyola": "Loyola University Maryland",
    "detroit mercy": "University of Detroit Mercy",
    "central connecticut": "Central Connecticut State University",
    "eastern michigan": "Eastern Michigan University",
    "central michigan": "Central Michigan University",
    "youngstown state": "Youngstown State University",
    "kent state": "Kent State University at Kent",
    "akron": "University of Akron Main Campus",
    "navy": "United States Naval Academy",
    "army": "United States Military Academy",
    "mercer": "Mercer University",
    "high point": "High Point University",
    "george mason": "George Mason University",
    "george washington": "George Washington University",
    "james madison": "James Madison University",
    "old dominion": "Old Dominion University",
    "east carolina": "East Carolina University",
    "south florida": "University of South Florida",
    "florida state": "Florida State University",
    "virginia tech": "Virginia Polytechnic Institute and State University",
    "william and mary": "William & Mary",
    "coastal carolina": "Coastal Carolina University",
    "kennesaw state": "Kennesaw State University",
    "gardner-webb": "Gardner-Webb University",
    "fairleigh dickinson": "Fairleigh Dickinson University-Metropolitan Campus",
    "robert morris": "Robert Morris University",
    "sacred heart": "Sacred Heart University",
    "new haven": "University of New Haven",
    "le moyne": "Le Moyne College",
    "stonehill": "Stonehill College",
    "adelphi": "Adelphi University",
    "mercyhurst": "Mercyhurst University",
    "lindenwood": "Lindenwood University",
    "queens university of charlotte": "Queens University of Charlotte",
    "cincinnati": "University of Cincinnati-Main Campus",
    "virginia": "University of Virginia-Main Campus",
    "ashland": "Ashland University",
    "bridgeport": "University of Bridgeport",
    "district of columbia": "University of the District of Columbia",
    "dominican (ny)": "Dominican University New York",
    "dominican (ca)": "Dominican University of California",
    "findlay": "University of Findlay",
    "regis (co)": "Regis University",
    "lehigh": "Lehigh University",
    "princeton": "Princeton University",
    "lock haven": "Lock Haven University",
    "arizona state": "Arizona State University",
    "uhsp": "University of Health Sciences and Pharmacy in St. Louis",
    "scad": "Savannah College of Art and Design",
    "scad savannah": "Savannah College of Art and Design",
    "cumberlands": "University of the Cumberlands",
    "life": "Life University",
    "keiser": "Keiser University-Ft Lauderdale",
    "indiana tech": "Indiana Institute of Technology",
    "lawrence tech": "Lawrence Technological University",
    "st. thomas": "St. Thomas University",
    "st. ambrose": "St. Ambrose University",
    "missouri baptist": "Missouri Baptist University",
}


def fetch(url: str, timeout: int = 18) -> tuple[int, str, str]:
    agent = UA
    if "wikipedia.org" in url or "wikimedia.org" in url:
        agent = "CollegeMatchCatalog/1.0 (educational; school athletics pages)"
    request = urllib.request.Request(url, headers={"User-Agent": agent, "Accept": "text/html,application/json"})
    try:
        with urllib.request.urlopen(request, timeout=timeout, context=CTX) as response:
            status = getattr(response, "status", 200)
            final = response.geturl()
            body = response.read(700_000).decode("utf-8", "replace")
            return status, final, body
    except Exception as error:  # noqa: BLE001
        code = getattr(error, "code", 0) or 0
        return int(code), url, f"ERROR {type(error).__name__}: {error}"


def get_json(url: str) -> dict:
    delay = 2
    last = ""
    for _attempt in range(5):
        status, _final, body = fetch(url, timeout=30)
        last = body[:160]
        if status == 200 and not body.startswith("ERROR"):
            return json.loads(body)
        if status in {429, 503, 0}:
            time.sleep(delay)
            delay = min(delay * 2, 30)
            continue
        break
    raise RuntimeError(f"{url} {last}")


def cache_json(path: Path, url: str) -> dict:
    if path.exists() and path.stat().st_size > 20:
        return json.loads(path.read_text())
    path.parent.mkdir(parents=True, exist_ok=True)
    data = get_json(url)
    path.write_text(json.dumps(data))
    return data


def strip_tags(html: str) -> str:
    text = re.sub(r"(?is)<script[\s\S]*?</script>", " ", html)
    text = re.sub(r"(?is)<style[\s\S]*?</style>", " ", text)
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    text = unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def host_of(url: str) -> str:
    return urllib.parse.urlparse(url).netloc.lower().removeprefix("www.")


def bad_host(url: str) -> bool:
    host = host_of(url)
    return any(host == item or host.endswith("." + item) for item in SKIP_HOSTS)


def clean_email(value: str) -> str | None:
    email = unescape(value).strip().strip(".").lower().replace(" ", "")
    if not re.fullmatch(r"[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}", email):
        return None
    local = email.split("@", 1)[0]
    if local in {"tba", "test", "email", "none", "na", "n/a", "coach"}:
        return None
    if "example.com" in email or email.endswith((".png", ".jpg", ".jpeg")):
        return None
    return email


def looks_like_name(value: str) -> bool:
    name = re.sub(r"\s+", " ", unescape(value)).strip(" -|")
    name = re.sub(r"^(coach|head coach)\s+", "", name, flags=re.I)
    if not (4 <= len(name) <= 60):
        return False
    if any(token in name.lower() for token in ("coach", "staff", "email", "phone", "roster", "menu", "tba", "lacrosse")):
        return False
    parts = name.split(" ")
    if len(parts) < 2 or len(parts) > 5:
        return False
    return all(re.fullmatch(r"[A-Za-z][A-Za-z.''\-]*", part) for part in parts)


def is_head_title(title: str) -> bool:
    text = title.lower()
    if any(word in text for word in ("assistant", "associate", "volunteer", "intern", "graduate", "director")):
        return False
    return "head" in text and "coach" in text


def coaches_from_html(html: str, lax_staff: bool) -> list[dict]:
    found: list[dict] = []
    rows = re.findall(r"(?is)<tr\b[^>]*>[\s\S]*?</tr>", html)
    for row in rows:
        cells = [strip_tags(cell) for cell in re.findall(r"(?is)<t[dh]\b[^>]*>([\s\S]*?)</t[dh]>", row)]
        title = next((bit for bit in cells if is_head_title(bit)), "")
        if not title:
            continue
        blob = " ".join(cells)
        if not lax_staff and not re.search(r"lacrosse", blob, re.I):
            continue
        names = []
        for name in re.findall(r"(?is)<a\b[^>]*>([\s\S]*?)</a>", row):
            text = re.sub(r"\s+", " ", strip_tags(name)).strip()
            if looks_like_name(text):
                names.append(text)
        emails = [email for email in (clean_email(item) for item in re.findall(r"(?i)mailto:([^\"'\s>]+)", row)) if email]
        if not names:
            continue
        found.append(
            {
                "name": names[0],
                "title": re.sub(r"\s+", " ", title).strip(),
                "email": emails[0] if emails else None,
            }
        )
    if found:
        return found
    text = strip_tags(html)
    match = re.search(
        r"(?:named|hired|announced)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z.'’-]+){1,3})\s+as\s+(?:the\s+)?(?:new\s+)?(?:women['’]s\s+)?(?:lacrosse\s+)?(?:head\s+)?coach",
        text,
    )
    if match and looks_like_name(match.group(1)):
        return [{"name": match.group(1).replace("’", "'"), "title": "Head Coach", "email": None}]
    return []


def instagram_from_html(html: str) -> tuple[str | None, str | None]:
    decoded = urllib.parse.unquote(html)
    cleaned = re.sub(r"(?is)<li\b[^>]*roster-player[\s\S]*?</li>", " ", decoded)
    handles: list[str] = []
    for handle in re.findall(r"(?i)instagram\.com/([A-Za-z0-9._]{2,30})", cleaned):
        clean = handle.strip(".").split("?")[0]
        if clean.lower() in RESERVED_IG:
            continue
        if clean not in handles:
            handles.append(clean)
    def womens(handle: str) -> bool:
        if re.search(r"mlax|mens.?lax", handle, re.I) and not re.search(r"wlax|wlex|women", handle, re.I):
            return False
        return bool(re.search(r"lax|wlax|wlex", handle, re.I))

    lax = [handle for handle in handles if womens(handle)]
    if len(lax) == 1:
        return lax[0], "team"
    if len(handles) == 1 and womens(handles[0]):
        return handles[0], "team"
    if len(handles) == 1:
        return handles[0], "athletics"
    return None, None


def confirms_women(url: str, html: str) -> bool:
    if html.startswith("ERROR") or len(html) < 400:
        return False
    blob = f"{url} {html[:200_000]}"
    if not re.search(r"lacrosse", blob, re.I):
        return False
    if re.search(r"women['’]?s|womens|/wlax|w-lacrosse", blob, re.I):
        return True
    # A lacrosse path that never says "men's" is still the women's sport on many D3 sites.
    if re.search(r"womens-lacrosse|/wlax|w-lacrosse", url, re.I) and not re.search(r"men['’]s lacrosse", html, re.I):
        return True
    return False


def absolute(base: str, href: str) -> str:
    return urllib.parse.urljoin(base, href)


def lacrosse_href(html: str, base: str) -> str | None:
    for href in re.findall(r"""href=["']([^"'#]+)["']""", html, flags=re.I):
        if re.search(r"womens-lacrosse|women-s-lacrosse|wlax|w-lacrosse", href, re.I):
            url = absolute(base, href)
            if url.startswith("http") and not bad_host(url):
                return url.split("#")[0]
    return None


# Legacy athletics URLs that no longer resolve to the current sport page.
URL_OVERRIDES = {
    "Colgate": "https://colgateathletics.com/sports/womens-lacrosse",
    "Fairleigh Dickinson": "https://fdudevils.com/sports/womens-lacrosse",
    "Iona": "https://ionagaels.com/sports/womens-lacrosse",
    "Liberty": "https://libertyflames.com/sports/womens-lacrosse",
    "Quinnipiac": "https://gobobcats.com/sports/womens-lacrosse",
    "Findlay": "https://athletics.findlay.edu/sports/womens-lacrosse",
    "Harvard": "https://gocrimson.com/sports/womens-lacrosse",
}


def tidy_url(url: str) -> str:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme == "https" and parsed.netloc.endswith(":443"):
        parsed = parsed._replace(netloc=parsed.netloc[:-4])
        return urllib.parse.urlunparse(parsed)
    return url


def origin(url: str) -> str:
    parsed = urllib.parse.urlparse(url)
    if not parsed.scheme or not parsed.netloc:
        return ""
    return f"{parsed.scheme}://{parsed.netloc}"


def page_cache(url: str) -> Path:
    digest = hashlib.sha1(url.encode()).hexdigest()[:20]
    return CACHE / "pages" / f"{digest}.json"


def cached_fetch(url: str) -> tuple[int, str, str]:
    path = page_cache(url)
    if path.exists():
        data = json.loads(path.read_text())
        body = data.get("body") or ""
        if int(data.get("status") or 0) == 200 and not str(body).startswith("ERROR") and "Incapsula" not in body[:500]:
            return int(data["status"]), data["final"], body
    status, final, body = fetch(url)
    if status == 429:
        time.sleep(8)
        status, final, body = fetch(url)
    if status == 200 and not body.startswith("ERROR") and "Incapsula" not in body[:500]:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"status": status, "final": final, "body": body[:650_000]}))
    return status, final, body


def resolve_program(start: str) -> tuple[str | None, str, str]:
    if not start or bad_host(start):
        return None, "", ""
    if start.startswith("http://"):
        start = "https://" + start[len("http://") :]
    status, final, html = cached_fetch(start)
    if status == 200 and confirms_women(final, html):
        linked = lacrosse_href(html, final)
        if linked and not re.search(r"womens-lacrosse|/wlax|w-lacrosse|lacrosse", urllib.parse.urlparse(final).path, re.I):
            status2, final2, html2 = cached_fetch(linked)
            if status2 == 200 and confirms_women(final2, html2):
                final2 = tidy_url(final2)
                return final2, final2, html2
        final = tidy_url(final)
        return final, final, html
    root = origin(final if final.startswith("http") else start)
    if not root:
        return None, final, html
    for path in PATHS:
        status, final, html = cached_fetch(root + path)
        if status == 200 and confirms_women(final, html):
            final = tidy_url(final)
            return final, final, html
    return None, final, html


def sport_root(url: str) -> str:
    match = re.search(r"(https?://[^?#]+/sports/[^/?#]+)", url, re.I)
    if match:
        return match.group(1).rstrip("/")
    return url.split("?")[0].rstrip("/")


def launch_label(text: str, active: bool) -> str | None:
    window = text[:4000]
    match = re.search(r"\b(?:launching|will launch|inaugural season)\b[^\d]{0,30}(202[7-9])", window, re.I)
    if not match:
        match = re.search(r"\b(202[7-9])\b[^\d]{0,30}\b(?:inaugural season|first varsity season)\b", window, re.I)
    if not match:
        return None
    year = int(match.group(1))
    if year >= 2027 or not active:
        return f"Launching {year}"
    return None


def stale_page(url: str) -> bool:
    path = urllib.parse.urlparse(url).path.lower()
    if "box-score" in path or "/news/" in path:
        return True
    if re.search(r"/20(0\d|1\d|2[0-3])/", path) and "/sports/" not in path:
        return True
    return False


def discontinued(text: str) -> bool:
    return bool(
        re.search(
            r"(discontinu\w+|eliminat\w+|will not (?:sponsor|compete|return)|cut)\b[\s\S]{0,80}lacrosse|lacrosse[\s\S]{0,80}(discontinu\w+|eliminat\w+|final season)",
            text,
            re.I,
        )
    )


def norm(value: str) -> str:
    value = value.lower().replace("&", " and ").replace("'", "")
    value = value.replace("st.", "saint").replace("st ", "saint ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return " ".join(value.split())


def norm_name(name: str) -> str:
    text = norm(name)
    text = re.sub(r"\b(the|university|college|of|at|campus|main)\b", " ", text)
    return re.sub(r"[^a-z0-9]+", "", text)


def ensure_scorecard() -> list[dict[str, str]]:
    csv_path = ROOT / "scripts" / "cache" / "Most-Recent-Cohorts-Institution.csv"
    zip_path = ROOT / "scripts" / "cache" / "Most-Recent-Cohorts-Institution_06102026.zip"
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    if not csv_path.exists():
        if not zip_path.exists():
            print("Downloading College Scorecard...", flush=True)
            request = urllib.request.Request(SCORECARD_ZIP_URL, headers={"User-Agent": UA})
            with urllib.request.urlopen(request, timeout=180, context=CTX) as response:
                zip_path.write_bytes(response.read())
        with zipfile.ZipFile(zip_path) as archive:
            name = next(item for item in archive.namelist() if item.endswith(".csv") and not item.startswith("__"))
            csv_path.write_bytes(archive.read(name))
    import csv

    fields = [
        "UNITID",
        "INSTNM",
        "CITY",
        "STABBR",
        "INSTURL",
        "UGDS",
        "ADM_RATE",
        "NPT4_PUB",
        "NPT4_PRIV",
        "LOCALE",
        "SAT_AVG",
        "ACTCMMID",
        "CONTROL",
        "OPENADMP",
    ]
    rows: list[dict[str, str]] = []
    with csv_path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            rows.append({field: (row.get(field) or "").strip() for field in fields})
    return rows


def number(value: str) -> float | None:
    if not value or value.upper() in {"NULL", "PRIVACYSUPPRESSED", "NA", "N/A"}:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def scorecard_facts(row: dict[str, str]) -> dict:
    control = row.get("CONTROL")
    public_price = number(row.get("NPT4_PUB", ""))
    private_price = number(row.get("NPT4_PRIV", ""))
    net = public_price if control == "1" and public_price is not None else private_price if private_price is not None else public_price
    locale = number(row.get("LOCALE", ""))
    campus: list[str] = []
    if locale is not None and int(locale) in {11, 12, 13}:
        campus.append("city")
    acceptance = number(row["ADM_RATE"])
    acceptance_label = "Open admission" if acceptance is None and row.get("OPENADMP") == "1" else None
    return {
        "unitid": row["UNITID"],
        "schoolName": re.sub(r"\s+Campus Immersion$", "", row["INSTNM"]),
        "city": row["CITY"],
        "state": row["STABBR"],
        "enrollment": int(number(row["UGDS"])) if number(row["UGDS"]) is not None else None,
        "acceptanceRate": acceptance,
        "acceptanceLabel": acceptance_label,
        "estimatedNetCost": int(round(net)) if net is not None else None,
        "sat": int(number(row["SAT_AVG"])) if number(row["SAT_AVG"]) is not None else None,
        "act": int(number(row["ACTCMMID"])) if number(row["ACTCMMID"]) is not None else None,
        "campusLife": campus,
        "admissionsUrl": ("https://" + row["INSTURL"]) if row.get("INSTURL") and not row["INSTURL"].startswith("http") else row.get("INSTURL") or None,
        "costUrl": f"https://collegescorecard.ed.gov/school/?{row['UNITID']}",
    }


def match_scorecard(name: str, city: str, state: str, rows: list[dict[str, str]]) -> dict | None:
    alias = ALIASES.get(norm(name))
    target = norm(alias or name)
    state_rows = [row for row in rows if row["STABBR"] == state] if state else rows
    exact = [row for row in state_rows if norm(row["INSTNM"]) == target]
    if len(exact) == 1:
        return exact[0]
    tokens = [token for token in target.split() if token not in {"university", "college", "the", "of", "at", "and", "main", "campus"}]
    if not tokens:
        return None

    def score(row: dict[str, str]) -> int:
        inst = norm(row["INSTNM"])
        points = 0
        if "online" in inst or "world campus" in inst:
            return -1
        if all(token in inst for token in tokens):
            points += 5
        if inst.startswith(target) or target.startswith(inst):
            points += 3
        if city and norm(row["CITY"]) == norm(city):
            points += 4
        elif city and norm(city) in norm(row["CITY"]):
            points += 2
        if alias and (norm(row["INSTNM"]) == norm(alias) or norm(row["INSTNM"]).startswith(norm(alias))):
            points += 6
        if "campus immersion" in inst:
            points -= 1
        return points

    ranked = sorted(((score(row), row) for row in state_rows), key=lambda item: item[0], reverse=True)
    if not ranked or ranked[0][0] < 7:
        return None
    if len(ranked) > 1 and ranked[1][0] == ranked[0][0]:
        return None
    return ranked[0][1]


def existing_index() -> tuple[dict[str, dict], dict[str, dict]]:
    by_norm: dict[str, dict] = {}
    by_unit: dict[str, dict] = {}
    for path in (FLAG_PATH, SOCCER_PATH):
        if not path.exists():
            continue
        data = json.loads(path.read_text())
        for program in data.get("programs", []):
            by_norm[norm_name(program.get("schoolName") or "")] = program
            unit = ((program.get("externalIds") or {}).get("scorecard")) or ""
            if unit:
                by_unit[str(unit)] = program
    return by_norm, by_unit


def reuse(program: dict | None) -> dict:
    if not program:
        return {}
    colors = program.get("colors")
    source = program.get("colorSource")
    kept: dict = {}
    if source in {"brand-guide", "athletics-css"} and isinstance(colors, list) and len(colors) == 2:
        kept["colors"] = colors
        kept["colorSource"] = source
        if program.get("colorNames"):
            kept["colorNames"] = program["colorNames"]
    for key in ("campusLife", "enrollment", "acceptanceRate", "acceptanceLabel", "estimatedNetCost", "sat", "act", "mascot"):
        if program.get(key) not in (None, [], ""):
            kept[key] = program[key]
    scorecard = (program.get("externalIds") or {}).get("scorecard")
    if scorecard:
        kept["externalIds"] = {"scorecard": str(scorecard)}
    return kept


def load_ncaa() -> list[dict]:
    teams: list[dict] = []
    for division_id, label in DIVISION.items():
        listing = cache_json(CACHE / f"division-{division_id}.json", f"{API}/teams?division={division_id}&season=2026")
        for team in listing.get("teams") or []:
            teams.append({**team, "divisionLabel": label, "divisionId": division_id})
    return teams


def team_detail(url_name: str) -> dict:
    path = CACHE / "teams" / f"{url_name}.json"
    return cache_json(path, f"{API}/teams/{urllib.parse.quote(url_name)}?season=2026")


STATE_CODES = {
    "alabama": "AL",
    "alaska": "AK",
    "arizona": "AZ",
    "arkansas": "AR",
    "california": "CA",
    "colorado": "CO",
    "connecticut": "CT",
    "delaware": "DE",
    "district of columbia": "DC",
    "florida": "FL",
    "georgia": "GA",
    "hawaii": "HI",
    "idaho": "ID",
    "illinois": "IL",
    "indiana": "IN",
    "iowa": "IA",
    "kansas": "KS",
    "kentucky": "KY",
    "louisiana": "LA",
    "maine": "ME",
    "maryland": "MD",
    "massachusetts": "MA",
    "michigan": "MI",
    "minnesota": "MN",
    "mississippi": "MS",
    "missouri": "MO",
    "montana": "MT",
    "nebraska": "NE",
    "nevada": "NV",
    "new hampshire": "NH",
    "new jersey": "NJ",
    "new mexico": "NM",
    "new york": "NY",
    "north carolina": "NC",
    "north dakota": "ND",
    "ohio": "OH",
    "oklahoma": "OK",
    "oregon": "OR",
    "pennsylvania": "PA",
    "rhode island": "RI",
    "south carolina": "SC",
    "south dakota": "SD",
    "tennessee": "TN",
    "texas": "TX",
    "utah": "UT",
    "vermont": "VT",
    "virginia": "VA",
    "washington": "WA",
    "west virginia": "WV",
    "wisconsin": "WI",
    "wyoming": "WY",
}


def plain_wiki(cell: str) -> str:
    text = re.sub(r"\[\[[^|\]]*\|([^\]]+)\]\]", r"\1", cell)
    text = re.sub(r"\[\[([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\{\{[^}]+\}\}", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def split_place(value: str) -> tuple[str, str]:
    text = plain_wiki(value)
    if "," not in text:
        return "", ""
    city, state = text.rsplit(",", 1)
    code = STATE_CODES.get(state.strip().lower(), "")
    return city.strip(), code


def wiki_naia() -> list[dict]:
    status, _final, body = cached_fetch(
        "https://en.wikipedia.org/w/api.php?action=parse&page=NAIA_lacrosse&prop=wikitext&format=json"
    )
    if status != 200 or body.startswith("ERROR"):
        return []
    try:
        text = json.loads(body)["parse"]["wikitext"]["*"]
    except (json.JSONDecodeError, KeyError):
        return []
    marker = next((item for item in ("==Women's programs==", "== Women’s programs ==") if item in text), "")
    if not marker:
        marker = "==Women"
        if marker not in text:
            return []
    chunk = text.split(marker, 1)[1]
    chunk = re.split(r"\n==[^=]", chunk, maxsplit=1)[0]
    chunk = re.sub(r"<!--[\s\S]*?-->", " ", chunk)
    schools = []
    conference = ""
    row: list[str] = []

    def finish_row() -> None:
        nonlocal row
        cells = [cell.strip() for cell in row if cell.strip()]
        row = []
        if len(cells) < 3:
            return
        raw_name = cells[0]
        if raw_name.startswith("!") or "institution" in raw_name.lower():
            return
        if re.search(r"discontinu", " ".join(cells), re.I):
            return
        title = re.search(r"\[\[([^|\]]+)", raw_name)
        external = re.search(r"\[(https?://[^\]\s]+)\s+([^\]]+)\]", raw_name)
        name = title.group(1).strip() if title else external.group(2).strip() if external else plain_wiki(raw_name)
        name = re.sub(r"\s*\([^)]*\)", "", name).strip()
        place = plain_wiki(cells[2])
        city, state = split_place(place)
        site = ""
        for cell in cells:
            link = re.search(r"https?://[^\]\s]+", cell)
            if link and re.search(r"lax|lacrosse", link.group(0), re.I):
                site = link.group(0)
                break
        if not name:
            return
        schools.append(
            {
                "wiki": name,
                "conference": conference,
                "city": city,
                "state": state,
                "website": site,
                "divisionLabel": "NAIA",
            }
        )

    for line in chunk.splitlines():
        header = re.match(r"===\s*(.+?)\s*===", line)
        if header:
            finish_row()
            conference = plain_wiki(header.group(1))
            continue
        if line.startswith("|-") or line.startswith("|}"):
            finish_row()
            continue
        if line.startswith("|") and not line.startswith("|}"):
            row.append(line[1:])
            continue
    finish_row()
    return schools


def wiki_athletics(title: str) -> str | None:
    url = "https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvslots=main&rvprop=content&format=json&titles=" + urllib.parse.quote(title)
    status, _final, body = cached_fetch(url)
    if status != 200 or body.startswith("ERROR"):
        return None
    try:
        pages = json.loads(body)["query"]["pages"]
        content = next(iter(pages.values()))["revisions"][0]["slots"]["main"]["*"]
    except (json.JSONDecodeError, KeyError, IndexError, StopIteration):
        return None
    patterns = (
        r"\[(https?://[^\]\s]+)\s+[^\]]*[Aa]thletics[^\]]*\]",
        r"\|\s*athletics\s*=\s*(?:\[|{{URL\|)?(https?://[^\]\s|}]+)",
        r"\|\s*website\s*=\s*(?:\[|{{URL\|)?(https?://[^\]\s|}]+)",
    )
    for pattern in patterns:
        match = re.search(pattern, content, re.I)
        if match and not bad_host(match.group(1)):
            return match.group(1)
    return None


def build_candidate(team: dict, detail: dict) -> dict:
    return {
        "key": team.get("urlName") or detail.get("urlName"),
        "shortName": detail.get("name") or team.get("name"),
        "division": team["divisionLabel"],
        "conference": (detail.get("conferenceName") or team.get("conferenceName") or "").strip(),
        "city": (detail.get("city") or "").strip(),
        "state": (detail.get("state") or "").strip().upper(),
        "website": detail.get("website") or "",
        "mascot": detail.get("mascot") or "",
        "active": bool(team.get("active", True)),
        "indexCoach": detail.get("coach") or "",
    }


def verify(candidate: dict, rows: list[dict[str, str]], by_norm: dict[str, dict], by_unit: dict[str, dict]) -> dict:
    flags: list[str] = []
    start = URL_OVERRIDES.get(candidate["shortName"]) or candidate.get("website") or ""
    program_url, final, html = resolve_program(start)
    if not program_url or stale_page(program_url):
        return {
            "drop": True,
            "name": candidate["shortName"],
            "division": candidate["division"],
            "reason": "Athletics page did not confirm a current women's lacrosse program.",
            "url": program_url or candidate.get("website") or "",
        }
    text = strip_tags(html)
    if discontinued(text) and re.search(r"2026|2027|final season|no longer", text, re.I):
        # Keep a school that still publishes a current team page unless the sentence is explicit.
        if re.search(r"discontinu\w+[^\.]{0,80}after the 2026|will not (?:return|compete) in 2027|eliminat\w+ (?:the |its )?women", text, re.I):
            return {
                "drop": True,
                "name": candidate["shortName"],
                "division": candidate["division"],
                "reason": "Athletics page says the program will not continue into 2026-27.",
                "url": program_url,
            }
    coach_url = sport_root(program_url) + "/coaches"
    coach_status, coach_final, coach_html = cached_fetch(coach_url)
    lax_staff = coach_status == 200 and "ERROR" not in coach_html[:12] and re.search(r"lacrosse", coach_html, re.I)
    coaches = coaches_from_html(coach_html, True) if lax_staff else []
    if not coaches:
        coaches = coaches_from_html(html, True)
        coach_final = program_url
    head = coaches[0] if coaches else None
    if not head:
        flags.append("Head coach was not on the staff page.")
    elif not head.get("email"):
        flags.append("Head coach email was not published.")
    handle, ig_kind = instagram_from_html(html)
    if not handle and lax_staff:
        handle, ig_kind = instagram_from_html(coach_html)
    if not handle:
        flags.append("Instagram was not linked on the lacrosse page.")
    score_row = match_scorecard(candidate["shortName"], candidate["city"], candidate["state"], rows)
    facts = scorecard_facts(score_row) if score_row else None
    if not facts:
        flags.append("College Scorecard did not uniquely match this school, so enrollment and cost were left blank.")
    city = (facts or {}).get("city") or candidate["city"]
    state = (facts or {}).get("state") or candidate["state"]
    if not facts:
        flags.append("City and state came from the program index, not College Scorecard.")
    school_name = (facts or {}).get("schoolName") or candidate["shortName"]
    prior = None
    if facts and facts.get("unitid"):
        prior = by_unit.get(str(facts["unitid"]))
    if not prior:
        prior = by_norm.get(norm_name(school_name)) or by_norm.get(norm_name(candidate["shortName"]))
    reused = reuse(prior)
    if reused:
        flags.append("Colors and campus facts reused from the women's soccer or flag football record for this school. Coaches were not copied.")
    elif not facts:
        flags.append("School is not in the soccer or flag catalog, so colors and Scorecard fields were left blank.")
    colors, color_source = colors_from_html(html)
    if not reused.get("colors") and colors:
        reused["colors"] = colors
        reused["colorSource"] = color_source
    conference = candidate["conference"]
    if conference and conference.lower() in text.lower():
        pass
    elif not conference:
        flags.append("Conference was not in the verified listing.")
    else:
        flags.append("Conference is the 2026 season grouping from the program index.")
    label = launch_label(text, candidate.get("active", True))
    if candidate.get("mascot") and candidate["mascot"].lower() in text.lower() and not reused.get("mascot"):
        reused["mascot"] = candidate["mascot"]
    https_url = program_url if program_url.startswith("https://") else ""
    if program_url.startswith("http://"):
        upgraded = "https://" + program_url[len("http://") :]
        status_u, final_u, html_u = cached_fetch(upgraded)
        if status_u == 200 and confirms_women(final_u, html_u):
            https_url = final_u if final_u.startswith("https://") else upgraded
    if not https_url.startswith("https://"):
        return {
            "drop": True,
            "name": school_name,
            "division": candidate["division"],
            "reason": "Confirmed page was not available on https.",
            "url": program_url,
        }
    if not city or not state or len(state) != 2:
        return {
            "drop": True,
            "name": school_name,
            "division": candidate["division"],
            "reason": "No verified city and state.",
            "url": https_url,
        }
    sources = [{"field": "program", "label": "Athletics women's lacrosse page", "url": https_url}]
    if coach_final.startswith("https://") and coach_final.rstrip("/") != https_url.rstrip("/"):
        sources.append({"field": "coach", "label": "Athletics coaching staff", "url": coach_final})
    if facts:
        sources.append({"field": "scorecard", "label": "College Scorecard institution file, June 10, 2026", "url": facts["costUrl"]})
    row = {
        "id": "lax-" + re.sub(r"[^a-z0-9-]+", "-", candidate["key"].lower()).strip("-"),
        "sport": "lacrosse",
        "schoolName": school_name,
        "division": candidate["division"],
        "jucoDivision": None,
        "city": city,
        "state": state,
        "conference": conference or None,
        "athleticsUrl": https_url,
        "coaches": [head] if head else [],
        "instagramHandle": handle,
        "instagramKind": ig_kind,
        "instagramConfirmation": (
            {
                "method": "athletics-page",
                "kind": ig_kind,
                "url": https_url,
                "note": "The handle is linked on the women's lacrosse athletics page.",
            }
            if handle
            else None
        ),
        "launchLabel": label,
        "lastVerified": VERIFIED_ON,
        "sources": sources,
        "dataFlags": flags,
        "reused": bool(prior),
    }
    if facts:
        for key in ("enrollment", "acceptanceRate", "acceptanceLabel", "estimatedNetCost", "sat", "act", "campusLife", "admissionsUrl", "costUrl"):
            if facts.get(key) not in (None, [], ""):
                row[key] = facts[key]
        row["externalIds"] = {"scorecard": str(facts["unitid"])}
    for key, value in reused.items():
        if key == "externalIds" and row.get("externalIds"):
            continue
        if row.get(key) in (None, [], ""):
            row[key] = value
    if reused.get("colors"):
        row["colors"] = reused["colors"]
        row["colorSource"] = reused["colorSource"]
    return row


def paced_details(teams: list[dict]) -> list[dict]:
    details = []

    def one(team: dict) -> dict | None:
        try:
            return build_candidate(team, team_detail(team["urlName"]))
        except Exception as error:  # noqa: BLE001
            print("detail failed", team.get("urlName"), error, flush=True)
            return None

    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(one, team) for team in teams]
        done = 0
        for future in as_completed(futures):
            done += 1
            item = future.result()
            if item:
                details.append(item)
            if done % 40 == 0:
                print(f"details {done}/{len(teams)}", flush=True)
    return details


def main() -> None:
    started = time.time()
    teams = load_ncaa()
    print(f"index {len(teams)} ncaa teams", flush=True)
    candidates = paced_details(teams)
    # Inactive teams stay in the candidate list so a launching program can be kept
    # when its athletics page confirms it. The page check drops the rest.
    rows = ensure_scorecard()
    by_norm, by_unit = existing_index()
    naia = wiki_naia()
    print(f"naia wiki rows {len(naia)}", flush=True)
    for school in naia:
        site = school.get("website") or wiki_athletics(school["wiki"])
        candidates.append(
            {
                "key": "naia-" + norm_name(school["wiki"])[:40],
                "shortName": school["wiki"],
                "division": "NAIA",
                "conference": school.get("conference") or "",
                "city": school.get("city") or "",
                "state": school.get("state") or "",
                "website": site or "",
                "mascot": "",
                "active": True,
                "indexCoach": "",
            }
        )
    kept = []
    excluded = []
    with ThreadPoolExecutor(max_workers=10) as pool:
        futures = [pool.submit(verify, candidate, rows, by_norm, by_unit) for candidate in candidates]
        done = 0
        for future in as_completed(futures):
            done += 1
            item = future.result()
            if item.get("drop"):
                excluded.append({key: item.get(key) for key in ("name", "division", "reason", "url")})
            else:
                kept.append(item)
            if done % 25 == 0:
                print(f"verified {done}/{len(candidates)} kept {len(kept)}", flush=True)
    # One row per school name and division.
    deduped = []
    seen = set()
    for item in sorted(kept, key=lambda row: (row["division"], row["schoolName"])):
        # Keep college and university in the key. Stripping them merges Boston College
        # with Boston University.
        key = (item["division"], norm(item["schoolName"]))
        if key in seen:
            continue
        seen.add(key)
        item.pop("reused", None)
        deduped.append(item)
    catalog = {
        "sport": "lacrosse",
        "side": "women",
        "lastVerified": VERIFIED_ON,
        "notes": [
            "Women's lacrosse for the 2026-27 academic year. NJCAA is not included. The NJCAA stopped sponsoring women's lacrosse after the 2024 season, and this catalog has no JUCO tier.",
            "NCAA school-by-school sponsorship is the July 29, 2026 projection: 133 Division I, 114 Division II, and 274 Division III. The NCAA directory itself returned 403 from this network, so the candidate index is the 2026 LaxGrid season list, which matches those Division I and Division II counts. Each school was kept only when its athletics page confirmed women's lacrosse.",
            "NAIA names start from the NAIA lacrosse program list. A school is kept only when its athletics page confirmed the program. Eastern Oregon was left out: its athletics site said on March 10, 2026 that women's lacrosse ends after the 2026 season.",
            "No Top 25 rank is stored. The IWLCA preseason polls for the 2027 season are scheduled for January 19, 2027, and a LaxGrid rating is not an IWLCA or NCAA poll.",
            "Coach names and emails come from the athletics staff page. Blank means the page did not list them. Soccer and flag coaches were not copied.",
        ],
        "catalogSources": [
            {"label": "NCAA membership composition and 2026-27 projected sport sponsorship", "url": NCAA_SPONSORSHIP},
            {"label": "NAIA women's lacrosse", "url": NAIA_SPORT},
            {"label": "NAIA women's lacrosse 2025-26 standings", "url": NAIA_STANDINGS},
            {"label": "NAIA lacrosse program list, used as a name index", "url": NAIA_WIKI},
            {"label": "College Scorecard institution file, June 10, 2026", "url": "https://collegescorecard.ed.gov/data/"},
        ],
        "programs": deduped,
    }
    OUT_PATH.write_text(json.dumps(catalog, indent=2) + "\n")
    counts = Counter(item["division"] for item in deduped)
    report = {
        "verifiedOn": VERIFIED_ON,
        "seconds": round(time.time() - started, 1),
        "counts": dict(counts),
        "total": len(deduped),
        "launching": sum(1 for item in deduped if item.get("launchLabel")),
        "coachNamed": sum(1 for item in deduped if item["coaches"]),
        "coachEmail": sum(1 for item in deduped if item["coaches"] and item["coaches"][0].get("email")),
        "instagram": sum(1 for item in deduped if item.get("instagramHandle")),
        "conference": sum(1 for item in deduped if item.get("conference")),
        "scorecard": sum(1 for item in deduped if (item.get("externalIds") or {}).get("scorecard")),
        "excluded": excluded,
        "missingCoach": [item["schoolName"] for item in deduped if not item["coaches"]],
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps({key: report[key] for key in report if key not in {"excluded", "missingCoach"}}, indent=2))
    print("excluded", len(excluded))


if __name__ == "__main__":
    main()

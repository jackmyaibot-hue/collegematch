#!/usr/bin/env python3
"""Build the men's lacrosse catalog for 2026-27.

NCAA and NAIA only. MCLA club programs are not included. A school is kept only
when its own athletics page confirms men's lacrosse. Coach names and emails
come from a staff row titled head coach.

    python3 scripts/collect_mens_lacrosse.py
"""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import collect_womens_lacrosse as w  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "mobile" / "src" / "data" / "real" / "mens-lacrosse-programs.json"
REPORT_PATH = ROOT / "scripts" / "data" / "mens-lacrosse-report.json"
VERIFIED_ON = "2026-11-29"
DIVISION = {1: "NCAA D1", 2: "NCAA D2", 3: "NCAA D3"}
MENS_PATHS = (
    "/sports/mens-lacrosse",
    "/sports/mens-lacrosse/index",
    "/sports/mlax",
    "/sports/mlax/index",
    "/sports/m-lacrosse",
    "/sports/lacrosse",
)
NCAA_SPONSORSHIP = "https://www.ncaa.org/about-us/membership-directory/membership-composition-and-sport-sponsorship/"
NAIA_WIKI = "https://en.wikipedia.org/wiki/NAIA_lacrosse"
MCLA_NOTE = "https://mcla.us/"
URL_OVERRIDES = {
    "Syracuse": "https://cuse.com/sports/mens-lacrosse",
    "Harvard": "https://gocrimson.com/sports/mens-lacrosse",
    "Colgate": "https://colgateathletics.com/sports/mens-lacrosse",
    "Quinnipiac": "https://gobobcats.com/sports/mens-lacrosse",
    "Saint Anselm": "https://athletics.anselm.edu/sports/mens-lacrosse",
    "Williams": "https://ephsports.williams.edu/sports/mens-lacrosse",
    "Anna Maria": "https://goamcats.com/sports/mens-lacrosse",
    "Colby": "https://colbyathletics.com/sports/mens-lacrosse",
    "Calvin": "https://athletics.calvin.edu/sports/mens-lacrosse",
    "Illinois Tech": "https://illinoistechathletics.com/sports/mens-lacrosse",
    "Hope": "https://athletics.hope.edu/sports/mens-lacrosse",
    "Randolph": "https://randolphwildcats.com/sports/mens-lacrosse",
    "SUNY Morrisville": "https://morrisvillemustangs.com/sports/mens-lacrosse",
    "Southern Virginia": "https://svuathletics.com/sports/mens-lacrosse",
    "Thomas": "https://thomasterriers.com/sports/mens-lacrosse",
    "Virginia Wesleyan": "https://vwuathletics.com/sports/mens-lacrosse",
    "Wheaton": "https://athletics.wheatoncollege.edu/sports/mens-lacrosse",
    "Trinity (CT)": "https://bantamsports.com/sports/mens-lacrosse",
}


def confirms_men(url: str, html: str) -> bool:
    if html.startswith("ERROR") or len(html) < 400:
        return False
    path = urllib.parse.urlparse(url).path.lower()
    if re.search(r"womens-lacrosse|/wlax|w-lacrosse", path):
        return False
    blob = f"{url} {html[:200_000]}"
    if not re.search(r"lacrosse", blob, re.I):
        return False
    if re.search(r"men['’]?s|mens-lacrosse|/mlax|m-lacrosse", blob, re.I):
        return True
    return bool(re.search(r"mens-lacrosse|/mlax|m-lacrosse", url, re.I))


def mens_href(html: str, base: str) -> str | None:
    for href in re.findall(r"""href=["']([^"'#]+)["']""", html, flags=re.I):
        if re.search(r"womens-lacrosse|/wlax|w-lacrosse", href, re.I):
            continue
        if re.search(r"mens-lacrosse|men-s-lacrosse|/mlax|m-lacrosse|path=mlax", href, re.I):
            url = urllib.parse.urljoin(base, href)
            if url.startswith("http") and not w.bad_host(url):
                return url.split("#")[0]
    return None


def resolve_men(start: str) -> tuple[str | None, str, str]:
    if not start or w.bad_host(start):
        return None, "", ""
    if start.startswith("http://"):
        start = "https://" + start[len("http://") :]
    status, final, html = w.cached_fetch(start)
    if status == 200 and confirms_men(final, html):
        linked = mens_href(html, final)
        path = urllib.parse.urlparse(final).path
        if linked and not re.search(r"mens-lacrosse|/mlax|m-lacrosse|lacrosse", path, re.I):
            status2, final2, html2 = w.cached_fetch(linked)
            if status2 == 200 and confirms_men(final2, html2):
                final2 = w.tidy_url(final2)
                return final2, final2, html2
        final = w.tidy_url(final)
        return final, final, html
    root = w.origin(final if final.startswith("http") else start)
    if not root:
        return None, final, html
    for path in MENS_PATHS:
        status, final, html = w.cached_fetch(root + path)
        if status == 200 and confirms_men(final, html):
            final = w.tidy_url(final)
            return final, final, html
    return None, final, html


def instagram_men(html: str) -> tuple[str | None, str | None]:
    decoded = urllib.parse.unquote(html)
    cleaned = re.sub(r"(?is)<li\b[^>]*roster-player[\s\S]*?</li>", " ", decoded)
    handles: list[str] = []
    for handle in re.findall(r"(?i)instagram\.com/([A-Za-z0-9._]{2,30})", cleaned):
        clean = handle.strip(".").split("?")[0]
        if clean.lower() in w.RESERVED_IG:
            continue
        if re.search(r"wlax|wlex|womenslax", clean, re.I):
            continue
        if clean not in handles:
            handles.append(clean)
    mens = [handle for handle in handles if re.search(r"mlax|mens.?lax|lacrosse", handle, re.I)]
    if len(mens) == 1:
        return mens[0], "team"
    if len(handles) == 1:
        kind = "team" if re.search(r"lax", handles[0], re.I) else "athletics"
        return handles[0], kind
    return None, None


def wiki_naia_men() -> list[dict]:
    status, _final, body = w.cached_fetch(
        "https://en.wikipedia.org/w/api.php?action=parse&page=NAIA_lacrosse&prop=wikitext&format=json"
    )
    if status != 200 or body.startswith("ERROR"):
        return []
    try:
        text = json.loads(body)["parse"]["wikitext"]["*"]
    except (json.JSONDecodeError, KeyError):
        return []
    if "==Men's programs==" not in text:
        return []
    chunk = text.split("==Men's programs==", 1)[1].split("==Women's programs==", 1)[0]
    chunk = re.sub(r"<!--[\s\S]*?-->", " ", chunk)
    schools: list[dict] = []
    conference = ""
    skip = False
    row: list[str] = []

    def finish_row() -> None:
        nonlocal row
        cells = [cell.strip() for cell in row if cell.strip()]
        row = []
        if skip or len(cells) < 3:
            return
        raw_name = cells[0]
        if raw_name.startswith("!") or "institution" in raw_name.lower():
            return
        if re.search(r"mcla|club team|discontinu", " ".join(cells), re.I):
            return
        title = re.search(r"\[\[([^|\]]+)", raw_name)
        external = re.search(r"\[(https?://[^\]\s]+)\s+([^\]]+)\]", raw_name)
        name = title.group(1).strip() if title else external.group(2).strip() if external else w.plain_wiki(raw_name)
        name = re.sub(r"\s*\([^)]*\)", "", name).strip()
        city, state = w.split_place(w.plain_wiki(cells[2]))
        site = ""
        for cell in cells:
            link = re.search(r"https?://[^\]\s]+", cell)
            if link and re.search(r"mlax|mens-lacrosse|lacrosse", link.group(0), re.I) and not re.search(r"wlax|womens", link.group(0), re.I):
                site = link.group(0)
                break
        if name:
            schools.append({"wiki": name, "conference": conference, "city": city, "state": state, "website": site})

    for line in chunk.splitlines():
        header = re.match(r"===\s*(.+?)\s*===", line)
        if header:
            finish_row()
            conference = w.plain_wiki(header.group(1))
            skip = bool(re.search(r"club", conference, re.I))
            continue
        if line.startswith("|-") or line.startswith("|}"):
            finish_row()
            continue
        if line.startswith("|"):
            row.append(line[1:])
    finish_row()
    return schools


def verify(candidate: dict, rows: list[dict], by_norm: dict, by_unit: dict) -> dict:
    flags: list[str] = []
    program_url, _final, html = resolve_men(URL_OVERRIDES.get(candidate["shortName"]) or candidate.get("website") or "")
    if not program_url or w.stale_page(program_url):
        return {
            "drop": True,
            "name": candidate["shortName"],
            "division": candidate["division"],
            "reason": "Athletics page did not confirm a current men's lacrosse program.",
            "url": program_url or candidate.get("website") or "",
        }
    text = w.strip_tags(html)
    if w.discontinued(text) and re.search(r"discontinu\w+[^\.]{0,80}after the 2026|will not (?:return|compete) in 2027", text, re.I):
        return {
            "drop": True,
            "name": candidate["shortName"],
            "division": candidate["division"],
            "reason": "Athletics page says the program will not continue into 2026-27.",
            "url": program_url,
        }
    coach_url = w.sport_root(program_url) + "/coaches"
    coach_status, coach_final, coach_html = w.cached_fetch(coach_url)
    lax_staff = coach_status == 200 and not coach_html.startswith("ERROR") and re.search(r"lacrosse", coach_html, re.I)
    coaches = w.coaches_from_html(coach_html, True) if lax_staff else []
    if not coaches:
        coaches = w.coaches_from_html(html, True)
        coach_final = program_url
    head = coaches[0] if coaches else None
    if not head:
        flags.append("Head coach was not on the staff page.")
    elif not head.get("email"):
        flags.append("Head coach email was not published.")
    handle, ig_kind = instagram_men(html)
    if not handle and lax_staff:
        handle, ig_kind = instagram_men(coach_html)
    if not handle:
        flags.append("Instagram was not linked on the lacrosse page.")
    score_row = w.match_scorecard(candidate["shortName"], candidate["city"], candidate["state"], rows)
    facts = w.scorecard_facts(score_row) if score_row else None
    if not facts:
        flags.append("College Scorecard did not uniquely match this school, so enrollment and cost were left blank.")
    city = (facts or {}).get("city") or candidate["city"]
    state = (facts or {}).get("state") or candidate["state"]
    if not facts:
        flags.append("City and state came from the program index, not College Scorecard.")
    school_name = (facts or {}).get("schoolName") or candidate["shortName"]
    prior = by_unit.get(str(facts["unitid"])) if facts and facts.get("unitid") else None
    if not prior:
        prior = by_norm.get(w.norm_name(school_name)) or by_norm.get(w.norm_name(candidate["shortName"]))
    reused = w.reuse(prior)
    if reused:
        flags.append("Colors and campus facts reused from an existing school record. Coaches were not copied.")
    elif not facts:
        flags.append("School is not in the soccer or flag catalog, so colors and Scorecard fields were left blank.")
    colors, color_source = w.colors_from_html(html)
    if not reused.get("colors") and colors:
        reused["colors"] = colors
        reused["colorSource"] = color_source
    conference = candidate["conference"]
    if not conference:
        flags.append("Conference was not in the verified listing.")
    elif conference.lower() not in text.lower():
        flags.append("Conference is the 2026 season grouping from the program index.")
    if candidate.get("mascot") and candidate["mascot"].lower() in text.lower() and not reused.get("mascot"):
        reused["mascot"] = candidate["mascot"]
    https_url = program_url if program_url.startswith("https://") else ""
    if program_url.startswith("http://"):
        upgraded = "https://" + program_url[len("http://") :]
        status_u, final_u, html_u = w.cached_fetch(upgraded)
        if status_u == 200 and confirms_men(final_u, html_u):
            https_url = w.tidy_url(final_u if final_u.startswith("https://") else upgraded)
    if not https_url.startswith("https://"):
        return {"drop": True, "name": school_name, "division": candidate["division"], "reason": "Confirmed page was not available on https.", "url": program_url}
    if not city or not state or len(state) != 2:
        return {"drop": True, "name": school_name, "division": candidate["division"], "reason": "No verified city and state.", "url": https_url}
    sources = [{"field": "program", "label": "Athletics men's lacrosse page", "url": https_url}]
    if isinstance(coach_final, str) and coach_final.startswith("https://") and coach_final.rstrip("/") != https_url.rstrip("/"):
        sources.append({"field": "coach", "label": "Athletics coaching staff", "url": coach_final})
    if facts:
        sources.append({"field": "scorecard", "label": "College Scorecard institution file, June 10, 2026", "url": facts["costUrl"]})
    row = {
        "id": "mlax-" + re.sub(r"[^a-z0-9-]+", "-", str(candidate["key"]).lower()).strip("-"),
        "sport": "lacrosse",
        "side": "men",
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
            {"method": "athletics-page", "kind": ig_kind, "url": https_url, "note": "The handle is linked on the men's lacrosse athletics page."}
            if handle
            else None
        ),
        "launchLabel": w.launch_label(text, candidate.get("active", True)),
        "lastVerified": VERIFIED_ON,
        "sources": sources,
        "dataFlags": flags,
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


def main() -> None:
    started = time.time()
    teams = []
    for division_id, label in DIVISION.items():
        listing = w.cache_json(w.CACHE / f"division-{division_id}.json", f"{w.API}/teams?division={division_id}&season=2026")
        for team in listing.get("teams") or []:
            teams.append({**team, "divisionLabel": label})
    print(f"index {len(teams)} ncaa teams", flush=True)
    candidates = []

    def one(team: dict) -> dict | None:
        try:
            return w.build_candidate(team, w.team_detail(team["urlName"]))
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
                candidates.append(item)
            if done % 40 == 0:
                print(f"details {done}/{len(teams)}", flush=True)
    rows = w.ensure_scorecard()
    by_norm, by_unit = w.existing_index()
    naia = wiki_naia_men()
    print(f"naia men {len(naia)}", flush=True)
    for school in naia:
        site = school.get("website") or w.wiki_athletics(school["wiki"])
        candidates.append(
            {
                "key": "naia-" + w.norm_name(school["wiki"])[:40],
                "shortName": school["wiki"],
                "division": "NAIA",
                "conference": school.get("conference") or "",
                "city": school.get("city") or "",
                "state": school.get("state") or "",
                "website": site or "",
                "mascot": "",
                "active": True,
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
    deduped = []
    seen = set()
    for item in sorted(kept, key=lambda row: (row["division"], row["schoolName"])):
        key = (item["division"], w.norm(item["schoolName"]))
        if key in seen:
            continue
        seen.add(key)
        deduped.append(item)
    catalog = {
        "sport": "lacrosse",
        "side": "men",
        "lastVerified": VERIFIED_ON,
        "notes": [
            "Men's lacrosse for the 2026-27 academic year. NCAA and NAIA only.",
            "MCLA is club lacrosse, not an NCAA or NAIA varsity tier, so those programs are not in this catalog.",
            "NCAA projected sponsorship as of July 29, 2026 is 77 Division I, 81 Division II, and 236 Division III. The NCAA directory returned 403 from this network, so the candidate index is the 2026 season list. Each school was kept only when its athletics page confirmed men's lacrosse.",
            "No Top 25 rank is stored. The 2027 preseason polls are not out yet.",
            "Coach names and emails come from the athletics staff page. Blank means the page did not list them.",
        ],
        "catalogSources": [
            {"label": "NCAA membership composition and 2026-27 projected sport sponsorship", "url": NCAA_SPONSORSHIP},
            {"label": "NAIA lacrosse program list, used as a name index. Club and MCLA sections were not used.", "url": NAIA_WIKI},
            {"label": "MCLA, noted and excluded", "url": MCLA_NOTE},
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
        "coachNamed": sum(1 for item in deduped if item["coaches"]),
        "coachEmail": sum(1 for item in deduped if item["coaches"] and item["coaches"][0].get("email")),
        "instagram": sum(1 for item in deduped if item.get("instagramHandle")),
        "excluded": excluded,
        "mcla": "skipped",
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps({key: report[key] for key in report if key != "excluded"}, indent=2))
    print("excluded", len(excluded))


if __name__ == "__main__":
    main()

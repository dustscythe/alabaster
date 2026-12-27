"""Drives the real page in Chrome against a pretend GitHub and forecast. Nothing leaves this computer.

Run: python3 tests/browser/check.py [folder for screenshots]
Needs Playwright (pip install playwright) and Chrome.
"""
import base64
import functools
import http.server
import json
import re
import sys
import threading
from datetime import UTC, datetime
from pathlib import Path

from playwright.sync_api import Page, Route, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
CONFIG = {"owner": "someone", "repo": "alabaster", "branch": "main", "token": "made-up"}


class GitHub:
    """One file and its sha, answering the way GitHub's contents API does."""

    def __init__(self, text: str) -> None:
        self.text, self.sha, self.saves, self.before_put = text, "sha0", [], None
        self.photos: list[str] = []

    @property
    def db(self) -> dict:
        return json.loads(self.text[self.text.index("{"):self.text.rindex("}") + 1])

    def edit(self, change) -> None:
        db = self.db
        change(db)
        db["rev"] = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        self.text = "window.ALABASTER = " + json.dumps(db, ensure_ascii=False) + ";\n"
        self.sha += "x"

    def answer(self, route: Route) -> None:
        url, method = route.request.url, route.request.method
        if "/contents/inbox" in url:
            if method == "PUT":
                self.photos.append(url.rsplit("/", 1)[-1])
                return route.fulfill(status=201, json={})
            return route.fulfill(status=404, json={}) if "_request" in url else route.fulfill(
                json=[{"name": n, "sha": "p", "download_url": "http://localhost/none.jpg"} for n in self.photos])
        if method == "PUT":
            if self.before_put:
                act, self.before_put = self.before_put, None
                act()
            body = route.request.post_data_json
            if body["sha"] != self.sha:
                return route.fulfill(status=409, json={})
            self.text, self.sha = base64.b64decode(body["content"]).decode(), self.sha + "s"
            self.saves.append(self.text)
            return route.fulfill(json={})
        return route.fulfill(json={"sha": self.sha, "content": base64.encodebytes(self.text.encode()).decode()})


def forecast(route: Route) -> None:
    hours = [f"2026-12-26T{h:02}:00" for h in range(24)]
    route.fulfill(json={"hourly": {"time": hours, "apparent_temperature": [2 + h / 6 for h in range(24)],
                                   "precipitation_probability": [70] * 24, "precipitation": [0.4] * 24, "snowfall": [0] * 24}})


def main() -> None:
    handler = functools.partial(type("Quiet", (http.server.SimpleHTTPRequestHandler,), {"log_message": lambda *a: None}), directory=ROOT)
    server = http.server.ThreadingHTTPServer(("localhost", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://localhost:{server.server_port}/index.html"
    data = (ROOT / "data.js").read_text(encoding="utf-8")
    failures: list[str] = []

    def check(what: str, good: bool) -> None:
        print(("ok    " if good else "FAIL  ") + what)
        if not good:
            failures.append(what)

    with sync_playwright() as play:
        browser = play.chromium.launch(channel="chrome")

        def visit(hub: GitHub, width: int = 1280, url: str = base, config: bool = True) -> Page:
            context = browser.new_context(viewport={"width": width, "height": 860}, device_scale_factor=1)
            page = context.new_page()
            page.errors = []
            page.on("pageerror", lambda e: page.errors.append(str(e)))
            page.route(re.compile(r"api\.github\.com"), hub.answer)
            page.route(re.compile(r"open-meteo\.com/v1/forecast"), forecast)
            page.route(re.compile(r"geocoding-api"), lambda r: r.fulfill(json={"results": [{"name": "St Andrews", "latitude": 56.34, "longitude": -2.8}]}))
            page.route(re.compile(r"fonts\.g|loc\.gov|shopify|wikimedia"), lambda r: r.abort())
            page.goto(url)
            if config:
                page.evaluate("c => localStorage.setItem('alabaster_gh', JSON.stringify(c))", CONFIG)
                page.reload()
            return page

        def shot(page: Page, name: str, full: bool = False) -> None:
            if SHOTS:
                page.wait_for_timeout(500)
                page.screenshot(path=SHOTS / f"{name}.png", full_page=full)

        hub = GitHub(data)
        page = visit(hub)
        page.get_by_role("button", name="Set place").click()
        page.get_by_label("Town or city").fill("St Andrews")
        page.get_by_role("button", name="Use this place").click()
        page.get_by_text("St Andrews: feels").wait_for()
        check("the forecast sets the temperature and the rain", page.locator(".dial .chip").get_attribute("aria-pressed") == "true")
        check("an outfit has at least a top, bottoms and shoes", page.locator(".worn.big").count() >= 3)
        shot(page, "today-wide")
        first = page.locator(".worn.big .worn-text > span:first-child").first.inner_text()
        page.locator(".worn.big").first.get_by_role("button", name="Not this").click()
        check("a refused piece goes", first not in page.locator(".outfit").inner_text())
        kept = page.locator(".worn.big .worn-text > span:first-child").last.inner_text()
        page.locator(".worn.big").last.get_by_role("button", name="Keep").click()
        check("a kept piece stays in every option", all(kept in (page.locator(".choice").nth(i).click() or page.locator(".outfit").inner_text())
                                                        for i in range(page.locator(".choice").count())))
        page.get_by_role("button", name="Wearing this").click()
        check("wearing it leaves something to save", page.locator("#save").inner_text() == "Save")

        hub.edit(lambda db: db["closet"].append({**db["closet"][0], "id": "cNEW", "name": "Filed by Claude"}))
        page.locator("#save").click()
        page.get_by_text("Saved, together").wait_for()
        names = {item["name"] for item in hub.db["closet"]}
        check("saving keeps what Claude filed meanwhile", "Filed by Claude" in names and any(i.get("lastWorn") for i in hub.db["closet"]))
        check("the file keeps its shape", hub.text.startswith("// ALABASTER wardrobe database\n") and '\n  "rev": ' in hub.text)

        page.get_by_role("link", name="Closet").click()
        shot(page, "closet-wide")
        page.get_by_label("Search closet").type("filed by")
        check("search narrows as you type and keeps its place", page.locator(".card").count() == 1 and page.evaluate("document.activeElement.type") == "search")
        page.get_by_role("button", name="Filed by Claude").click()
        page.get_by_label("Name", exact=True).fill("Renamed here")
        page.get_by_role("button", name="Wore it today").click()
        check("a message shows above the open sheet", page.locator("#toast").is_visible())
        shot(page, "detail-wide")
        hub.before_put = lambda: hub.edit(lambda db: db["wishlist"].append({**db["wishlist"][0], "id": "wNEW", "slot": "Raced in"}))
        page.keyboard.press("Escape")
        page.locator("#save").click()
        page.get_by_text("Saved, together").wait_for()
        check("a save that loses a race is joined and sent again", any(i["slot"] == "Raced in" for i in hub.db["wishlist"])
              and any(i["name"] == "Renamed here" for i in hub.db["closet"]))

        page.get_by_label("Search closet").fill("")
        page.get_by_label("Search closet").type("renamed here")
        page.get_by_role("button", name="Renamed here").click()
        page.get_by_role("button", name="Delete piece").click()
        check("deleting takes it off the list", page.locator(".card").count() == 0)
        page.locator("#toast button").click()
        check("undo brings it back", page.locator(".card").count() == 1)
        page.get_by_role("link", name="Wishlist").click()
        shot(page, "wishlist-wide")
        slots = page.locator(".card").count()
        page.locator(".card .cover").first.click(position={"x": 60, "y": 8})
        page.get_by_text("I bought this").click()
        page.get_by_role("button", name="Something else").click()
        check("buying a slot moves it to the closet", page.locator(".card").count() == slots - 1)
        page.reload()
        page.get_by_text("unsaved edits are back").wait_for()
        check("unsaved edits come back after a reload", page.locator(".card").count() == slots - 1
              and page.evaluate("Store.db.closet.some(item => item.name === 'Renamed here')"))
        page.get_by_role("link", name="Outfits").click()
        page.get_by_role("button", name="Add", exact=True).click()
        page.get_by_label("Name", exact=True).fill("<img src=x onerror=window.bad=1>")
        page.locator(".rows input").first.check()
        page.get_by_role("button", name="Add outfit").click()
        check("a name is never run as code", page.evaluate("window.bad") is None and page.get_by_text("<img src=x").count() >= 1)
        shot(page, "outfits-wide")
        for view in ("Lookbook", "Guide"):
            page.get_by_role("link", name=view).click()
            shot(page, view.lower() + "-wide")
        page.get_by_role("link", name="Inbox").click()
        page.get_by_text("0 photos waiting").wait_for()
        page.locator("#photos").set_input_files(str(next((ROOT / "photos").rglob("*.jpg"))))
        page.get_by_text("1 photo waiting").wait_for()
        check("a photo reaches the inbox", len(hub.photos) == 1)
        page.locator("#settings").click()
        check("the token is not shown again", page.get_by_label("Token").input_value() == "")
        shot(page, "settings-wide")
        check("no errors on a computer", not page.errors)

        phone = visit(GitHub(data), 390)
        phone.evaluate("localStorage.setItem('alabaster_place', JSON.stringify({name:'St Andrews',lat:56.34,lon:-2.8}))")
        phone.reload()
        phone.get_by_text("St Andrews: feels").wait_for()
        for view in ("today", "closet", "wishlist", "outfits"):
            phone.evaluate("v => { location.hash = v }", view)
            shot(phone, view + "-phone")
            check(f"{view} fits a phone", phone.evaluate("document.documentElement.scrollWidth") <= 390)
        phone.locator(".card .cover").first.click(position={"x": 60, "y": 8})
        shot(phone, "detail-phone")
        check("no errors on a phone", not phone.errors)

        alone = visit(GitHub(data), url=(ROOT / "index.html").as_uri(), config=False)
        check("it opens from a folder with no server", alone.locator(".worn.big").count() >= 3 and not alone.errors)
        browser.close()
    server.shutdown()
    print(f"{len(failures)} failed" if failures else "All passed")
    sys.exit(bool(failures))


if __name__ == "__main__":
    main()

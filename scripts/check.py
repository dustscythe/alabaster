"""Checks that Alabaster's wardrobe database and page are intact. Run: python scripts/check.py

Exits 1 and lists every problem if anything is wrong. Standard library only, so it runs on any
Python 3.8+ (Ben's laptop, GitHub's runner, a Claude session). Takes well under a second.
"""
import json
import os
import re
import shutil
import subprocess
import sys
from collections import Counter
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEADER = "// ALABASTER wardrobe database\n// Edited in-app and by Claude. Keep this file next to index.html.\nwindow.ALABASTER = "
LISTS = ("closet", "wishlist", "outfits", "lookbook", "guide")
problems = []


def check_data():
    with open(os.path.join(ROOT, "data.js"), encoding="utf-8") as f:
        text = f.read()
    # The app writes exactly this shape (serialize() in index.html); anything else means a bad hand edit.
    if not text.startswith(HEADER) or not text.endswith(";\n"):
        problems.append("data.js: not in the app's format (the two comment lines, 'window.ALABASTER = ', JSON, ';')")
        return
    try:
        db = json.loads(text[len(HEADER):-2])
    except json.JSONDecodeError as e:
        problems.append(f"data.js: the JSON does not parse: {e}")
        return

    rev = db.get("rev", "")
    try:
        datetime.strptime(rev, "%Y-%m-%dT%H:%M:%S.%fZ")
    except ValueError:
        problems.append(f"data.js: rev {rev!r} is not an ISO time like 2026-12-18T14:00:00.000Z")

    for name in LISTS:
        if not isinstance(db.get(name), list):
            problems.append(f"data.js: '{name}' is missing or not a list")
            return

    ids = Counter(x.get("id") for name in LISTS for x in db[name] if isinstance(x, dict) and "id" in x)
    for dup in sorted(i for i, n in ids.items() if n > 1):
        problems.append(f"data.js: id {dup} is used {ids[dup]} times")

    closet = set()
    for item in db["closet"]:
        cid = item.get("id", "?")
        closet.add(cid)
        for key in ("id", "name", "lane", "status"):
            if not item.get(key):
                problems.append(f"data.js: closet item {cid} has no {key}")
        image = item.get("image")
        if image and not os.path.isfile(os.path.join(ROOT, image)):
            problems.append(f"data.js: closet item {cid} points to {image}, which does not exist")

    for outfit in db["outfits"]:
        for piece in outfit.get("pieces", []):
            if piece not in closet:
                problems.append(f"data.js: outfit {outfit.get('id')} uses {piece}, which is not in the closet")


def check_files():
    tracked = subprocess.run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True)
    names = [n for n in tracked.stdout.split("\0") if n] if tracked.returncode == 0 else os.listdir(ROOT)
    for name in names:
        path = os.path.join(ROOT, name)
        if os.path.isfile(path) and os.path.getsize(path) == 0 and not name.endswith(".gitkeep"):
            problems.append(f"{name}: empty file (probably left behind by a broken command)")
        if name == "sync-token.txt" or re.search(r"(^|/)\.env$", name):
            problems.append(f"{name}: a secret file is committed")

    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        html = f.read()
    for ref in set(re.findall(r'(?:src|href)="([^"\':#]+)"', html)):
        if not os.path.isfile(os.path.join(ROOT, ref)):
            problems.append(f"index.html: refers to {ref}, which does not exist")

    # The app's own script must still parse. Only checked where Node is installed.
    node = shutil.which("node")
    if node:
        scripts = re.findall(r"<script>(.*?)</script>", html, flags=re.S)
        result = subprocess.run([node, "--check", "--input-type=commonjs", "-"], input="\n".join(scripts),
                                capture_output=True, text=True)
        if result.returncode != 0:
            problems.append("index.html: the script does not parse:\n" + result.stderr.strip()[:800])


check_data()
check_files()
if problems:
    print("Alabaster check FAILED:")
    print("\n".join(f"- {p}" for p in problems))
    sys.exit(1)
print("Alabaster check passed.")

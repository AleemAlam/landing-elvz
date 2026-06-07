#!/usr/bin/env python3
"""Localize framerusercontent.com assets referenced by site/index.html.

Downloads each asset under site/<path> (query stripped for the filename) and
rewrites the HTML references to relative paths so the page renders offline.
"""
import os
import re
import sys
import urllib.request

HTML = os.path.join(os.path.dirname(__file__), "index.html")
BASE = os.path.dirname(__file__)
CDN = "https://framerusercontent.com/"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36"

with open(HTML, "r", encoding="utf-8") as fh:
    html = fh.read()

# Match full CDN URLs, including optional query string, stopping at delimiters.
url_re = re.compile(r"https://framerusercontent\.com/[^\s\"'()\\]+")
urls = sorted(set(url_re.findall(html)))
print(f"found {len(urls)} unique framerusercontent URLs")

downloaded, failed, replacements = 0, 0, {}
for url in urls:
    path = url[len(CDN):]            # e.g. assets/abc.woff2  OR  images/x.png?scale-down-to=512
    local_rel = path.split("?", 1)[0]  # strip query for the on-disk filename
    local_abs = os.path.join(BASE, local_rel)
    os.makedirs(os.path.dirname(local_abs), exist_ok=True)
    replacements[url] = local_rel
    if os.path.exists(local_abs) and os.path.getsize(local_abs) > 0:
        continue
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = resp.read()
        with open(local_abs, "wb") as out:
            out.write(data)
        downloaded += 1
        print(f"  ok  {local_rel} ({len(data)} bytes)")
    except Exception as exc:  # noqa: BLE001 - report and continue
        failed += 1
        print(f"  FAIL {url} -> {exc}", file=sys.stderr)

# Rewrite longest URLs first so query-string variants don't get partially replaced.
for url in sorted(replacements, key=len, reverse=True):
    html = html.replace(url, replacements[url])

with open(HTML, "w", encoding="utf-8") as fh:
    fh.write(html)

print(f"\ndownloaded={downloaded} failed={failed} rewritten={len(replacements)}")

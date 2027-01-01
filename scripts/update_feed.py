#!/usr/bin/env python3
"""Rebuild data/feed.json for the Catalyst Flow site's Latest Posts + Podcast sections.

Reads the public Substack RSS feed and splits items into:
  - posts:    items whose enclosure is an image (written/video posts with a thumbnail)
  - episodes: items whose enclosure is audio (podcast episodes)
Newest first, KEEP items of each. If the feed can't be fetched, the script exits
without touching the existing file so the site keeps its last good data.
"""
import datetime
import email.utils
import json
import os
import urllib.request
import xml.etree.ElementTree as ET

FEED_URL = "https://vanceroberts.substack.com/feed"
KEEP = 6
OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "feed.json")


def iso_date(pub):
    try:
        return email.utils.parsedate_to_datetime(pub).date().isoformat()
    except (TypeError, ValueError):
        return None


def main():
    req = urllib.request.Request(FEED_URL, headers={"User-Agent": "catalyst-flow-feed-bot/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        root = ET.fromstring(resp.read())

    posts, episodes = [], []
    for item in root.find("channel").findall("item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        enc = item.find("enclosure")
        if not title or not link or enc is None:
            continue
        kind, url = enc.get("type", ""), enc.get("url", "")
        entry = {"title": title, "url": link, "date": iso_date(item.findtext("pubDate"))}
        if kind.startswith("audio/") and len(episodes) < KEEP:
            entry["audio"] = url
            episodes.append(entry)
        elif kind.startswith("image/") and len(posts) < KEEP:
            entry["image"] = url
            posts.append(entry)

    if not posts and not episodes:
        raise SystemExit("Feed had no usable items; keeping existing data.")

    out = {"updated": datetime.date.today().isoformat(), "posts": posts, "episodes": episodes}
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w") as f:
        json.dump(out, f, indent=2)
    print(f"Wrote {OUT_PATH}: {len(posts)} posts, {len(episodes)} episodes")


if __name__ == "__main__":
    main()

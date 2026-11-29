#!/usr/bin/env python3
"""Rebuild site/data/market.json for the TattedTrading site.

Pulls free, keyless daily closes from Stooq for the mega cap tape symbols and
writes (a) each symbol's last close and day change, used as the fallback when no
live API key is set, and (b) the last 60 SPY closes for the hero chart.

To change the tape, edit SYMBOLS here and in site/config.js.
"""
import datetime
import json
import os
import urllib.error
import urllib.request

SYMBOLS = ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "SPY", "QQQ"]
CHART_SYMBOL = "SPY"
CHART_SESSIONS = 60
LOOKBACK_DAYS = 120

OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "site", "data", "market.json")


def fetch_closes(symbol):
    """Return a date-sorted list of (date_str, close_float) from Stooq."""
    start = (datetime.date.today() - datetime.timedelta(days=LOOKBACK_DAYS)).strftime("%Y%m%d")
    url = "https://stooq.com/q/d/l/?s=" + symbol.lower() + ".us&d1=" + start + "&i=d"
    req = urllib.request.Request(url, headers={"User-Agent": "tattedtrading-market-bot/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        text = resp.read().decode("utf-8")

    lines = text.strip().splitlines()
    if not lines or not lines[0].lower().startswith("date"):
        raise RuntimeError(f"Unexpected response for {symbol}: {text[:150]!r}")

    rows = []
    for line in lines[1:]:
        parts = line.split(",")
        if len(parts) < 5:
            continue
        try:
            rows.append((parts[0], float(parts[4])))
        except ValueError:
            continue
    rows.sort()
    if len(rows) < 2:
        raise RuntimeError(f"Not enough price rows for {symbol}")
    return rows


def main():
    symbols = {}
    chart_rows = None
    errors = []
    as_of = ""

    for sym in SYMBOLS:
        try:
            rows = fetch_closes(sym)
        except (urllib.error.URLError, RuntimeError, TimeoutError) as exc:
            errors.append(f"{sym}: {exc}")
            continue
        (prev_date, prev), (last_date, last) = rows[-2], rows[-1]
        symbols[sym] = {
            "last": round(last, 2),
            "prev": round(prev, 2),
            "changePct": round((last / prev - 1) * 100, 2),
            "date": last_date,
        }
        as_of = max(as_of, last_date)
        if sym == CHART_SYMBOL:
            chart_rows = rows[-CHART_SESSIONS:]

    if chart_rows is None or len(symbols) < len(SYMBOLS) // 2:
        raise SystemExit(
            "Not enough data fetched; keeping the last good file.\n" + "\n".join(errors)
        )

    out = {
        "updated": datetime.date.today().isoformat(),
        "asOf": as_of,
        "source": "Stooq daily closes",
        "symbols": symbols,
        "spy": {
            "dates": [d for d, _ in chart_rows],
            "closes": [round(c, 2) for _, c in chart_rows],
        },
    }
    if errors:
        out["errors"] = errors

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w") as f:
        json.dump(out, f, indent=2)

    print(f"Wrote {OUT_PATH}: {len(symbols)} symbols, as of {as_of}")
    for e in errors:
        print(" - warning:", e)


if __name__ == "__main__":
    main()

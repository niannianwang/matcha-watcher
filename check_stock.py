#!/usr/bin/env python3
"""
Marukyu Koyamaen 'Principal matcha' restock watcher.

Checks each product page for the phrase that appears only when a product
is sold out. When a product flips from "out of stock" -> "in stock", it
sends a push notification via ntfy.sh (free, no account needed) so you
can jump on it before it sells out again.

State (what was in/out of stock last run) is persisted to state.json so
we only notify on a *change*, not on every single run.
"""

import json
import os
import re
import sys
import time
import urllib.request
import urllib.error

# --- Configuration -----------------------------------------------------

# ntfy.sh topic - set this via the NTFY_TOPIC environment variable
# (GitHub Actions secret). Pick a hard-to-guess topic name since anyone
# who knows it can read/post to it. e.g. "matcha-alerts-8f2k1x"
NTFY_TOPIC = os.environ.get("NTFY_TOPIC", "")

STATE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "state.json")

OUT_OF_STOCK_MARKER = "currently out of stock and unavailable"

PRODUCTS = [
    ("Kiwami Choan", "https://www.marukyu-koyamaen.co.jp/english/shop/products/1g36020c1"),
    ("Unkaku",        "https://www.marukyu-koyamaen.co.jp/english/shop/products/1141020c1"),
    ("Wako",          "https://www.marukyu-koyamaen.co.jp/english/shop/products/1161020c1"),
    ("Tenju",         "https://www.marukyu-koyamaen.co.jp/english/shop/products/1111020c1"),
    ("Choan",         "https://www.marukyu-koyamaen.co.jp/english/shop/products/1121020c1"),
    ("Eiju",          "https://www.marukyu-koyamaen.co.jp/english/shop/products/1131020c1"),
    ("Kinrin",        "https://www.marukyu-koyamaen.co.jp/english/shop/products/1151020c1"),
    ("Yugen",         "https://www.marukyu-koyamaen.co.jp/english/shop/products/1171020c1"),
    ("Chigi no Shiro","https://www.marukyu-koyamaen.co.jp/english/shop/products/1181040c1"),
    ("Isuzu",         "https://www.marukyu-koyamaen.co.jp/english/shop/products/1191040c1"),
    ("Aoarashi",      "https://www.marukyu-koyamaen.co.jp/english/shop/products/11a1040c1"),
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
}


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def read_stock(html: str):
    """Return True (in stock), False (sold out) or None (the page does not say).

    A missing sold out phrase is not proof of stock. In November 2026 the shop
    stopped showing the phrase, and every product looked in stock for weeks.
    """
    if OUT_OF_STOCK_MARKER in html.lower():
        return False
    buttons = [
        tag for tag in re.findall(r"<(?:button|input)\b[^>]*>", html, re.I)
        if "single_add_to_cart_button" in tag
    ]
    if not buttons:
        return None
    return any(not re.search(r"\bdisabled\b", tag.replace('aria-disabled="false"', ""), re.I) for tag in buttons)


def load_state() -> dict:
    if not os.path.exists(STATE_FILE):
        return {}
    try:
        with open(STATE_FILE, "r") as f:
            raw = json.load(f)
    except (json.JSONDecodeError, OSError):
        return {}
    if not isinstance(raw, dict):
        return {}
    # Older runs could save a bare bool, so convert those to the dict shape.
    return {
        name: v if isinstance(v, dict) else {"in_stock": bool(v), "checked_at": 0}
        for name, v in raw.items()
    }

def save_state(state: dict) -> None:
    with open(STATE_FILE, "w") as f:
        json.dump(state, f, indent=2)


def notify(title: str, message: str, url: str) -> None:
    if not NTFY_TOPIC:
        print(f"[NOTIFY - no NTFY_TOPIC set] {title}: {message}")
        return
    # Use ntfy's JSON publish API (not custom HTTP headers) so emoji/UTF-8
    # in the title/message don't break header encoding (headers are
    # latin-1 only; JSON body is UTF-8 safe).
    payload = json.dumps({
        "topic": NTFY_TOPIC,
        "title": title,
        "message": message,
        "priority": 5,
        "tags": ["tea", "rotating_light"],
        "click": url,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://ntfy.sh/",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=15)
        print(f"Notification sent: {title}")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        print(f"Failed to send notification: HTTP {e.code} - {body}")
    except urllib.error.URLError as e:
        print(f"Failed to send notification: {e}")


def main() -> None:
    state = load_state()
    new_state = {}
    changes = []
    unreadable = []

    for name, url in PRODUCTS:
        try:
            html = fetch(url)
        except Exception as e:
            print(f"Error fetching {name} ({url}): {e}")
            # Keep previous known state if fetch fails, don't wipe it out
            new_state[name] = state.get(name, {"in_stock": False, "checked_at": 0})
            continue

        old = state.get(name, {})
        # Entries saved before "readable" existed may be false "in stock" values.
        was_in_stock = old.get("in_stock", False) if "readable" in old else False
        in_stock = read_stock(html)
        if in_stock is None:
            print(f"{name}: page does not show stock status")
            unreadable.append(name)
            new_state[name] = {"in_stock": was_in_stock, "readable": False, "checked_at": int(time.time())}
            time.sleep(1)
            continue
        new_state[name] = {"in_stock": in_stock, "readable": True, "checked_at": int(time.time())}

        status = "IN STOCK" if in_stock else "out of stock"
        print(f"{name}: {status}")

        if in_stock and not was_in_stock:
            changes.append((name, url))

        time.sleep(1)  # be polite to their server

    save_state(new_state)

    if changes:
        try:
            if len(changes) == 1:
                name, url = changes[0]
                notify(
                    f"🍵 {name} is back in stock!",
                    f"{name} just restocked on Marukyu Koyamaen. Go go go!",
                    url,
                )
            else:
                names = ", ".join(n for n, _ in changes)
                notify(
                    f"🍵 {len(changes)} matcha products restocked!",
                    f"Back in stock: {names}",
                    "https://www.marukyu-koyamaen.co.jp/english/shop/products/catalog/matcha/principal",
                )
        except Exception as e:
            # Never let a notification failure crash the run - state is
            # already saved above, and we'd rather log the error than
            # silently get stuck re-trying (and failing) every 5 minutes.
            print(f"Notification error (state was still saved): {e}")
    else:
        print("No changes since last check.")

    # Fail the run the first time no page is readable, so GitHub emails the owner.
    already_known = all(state.get(n, {}).get("readable") is False for n, _ in PRODUCTS)
    if len(unreadable) == len(PRODUCTS) and not already_known:
        sys.exit("Could not read stock status on any page. The shop may have changed its site.")


if __name__ == "__main__":
    main()

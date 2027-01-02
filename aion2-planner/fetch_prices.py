#!/usr/bin/env python3
"""Bake aion2-planner/prices.json: the lowest listing of Amplify Stone (Unique) on every Global server, with the four
Manastones, the item level 36 gold pieces, the Heroic Amplify Stone and the crafting materials the page plans with.

    python aion2-planner/fetch_prices.py

Source: aion2.exchange's public JSON (one small request per server, spaced out). The site sends no CORS headers,
so the page cannot ask it directly; this file is the page's copy. A run that reads fewer than half the servers
keeps the old file and exits 1, so a dead feed never wipes good prices.
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone

BASE = "https://aion2.exchange/api"
ITEM = 516530001  # Amplify Stone (Unique)
UA = "Mozilla/5.0 (compatible; loseii-kpd-bake/1.0; +https://www.loseii.com/aion2-planner/)"
STONE_CATEGORY = 50  # Manastones & soulstones
STONES = {"Superior Manastone": "mana:superior", "Intermediate Manastone": "mana:intermediate",
          "Superior Soulstone": "soul:superior", "Intermediate Soulstone": "soul:intermediate"}
# The item level 36 Unique sets a gold piece is bought from (kpd.js, goldPlan), and the page's key for each category.
GOLD_SETS = ("Wisdom", "Fantasy")
GOLD_KEYS = {"Guards": "guard", "Helms": "helm", "Pauldrons": "shoulders", "Breastplates": "chest", "Greaves": "legs",
             "Gloves": "gloves", "Boots": "boots", "Cloaks": "cloak", "Greatswords": "greatsword",
             "Longswords": "longsword", "Daggers": "dagger", "Maces": "mace", "Bows": "bow", "Staves": "staff",
             "Orbs": "orb", "Spellbooks": "spellbook"}
# Season 2: Amplify Stone (Heroic), and the crafting materials the Dragon Lord recipes take (kpd.js MATS keys)
AMP_CATEGORY = 46
AMP_HEROIC = "Amplify Stone (Heroic)"
MAT_CATEGORY = 54  # Crafting materials
MAT_KEYS = {"Artisan's Ultimate Refining Stone": "stone", "Wrathful Mind": "mind", "Wrathful Will": "will", "Wrathful Ego": "ego",
            "Maddened Wrathful Curse": "curse", "Rampaging Fearsome Mind": "fmind"}
for _i, _g in enumerate(("Thick", "Hard", "Durable", "Robust")):
    MAT_KEYS[f"Fine {_g} Balaur Horn"] = f"horn{_i}"
    MAT_KEYS[f"Tanned {_g} Balaur Leather"] = f"leather{_i}"
    MAT_KEYS[f"Enhanced {_g} Balaur Scale"] = f"scale{_i}"
# What the activity page (aion2-activities/model.js, PRICES keys) values rewards with. Searched by name.
ACT_SEARCHES = ("Yggdrasil Log", "Odyle", "Refining Stone", "Balaur's Essence")
ACT_KEYS = {"Yggdrasil Log": "log", "Fine Yggdrasil Log": "logFine", "Pure Yggdrasil Log": "logPure", "Radiant Yggdrasil Log": "logRadiant",
            "Odyle": "odyle", "Fine Odyle": "odyleFine", "Pure Odyle": "odylePure", "Radiant Odyle": "odyleRadiant",
            "Refining Stone": "refining", "Expert's Refining Stone": "expert", "Artisan's Refining Stone": "artisan",
            "Balaur's Essence": "essence"}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "prices.json")


def get(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def main():
    servers = get("/servers")["servers"]
    out, failed = {}, 0
    for s in servers:
        if not s.get("has_data"):
            continue
        try:
            d = get(f"/items/{ITEM}?server={s['server_id']}")
            price = d.get("price")
            if d.get("on_market") and price and price > 0:
                out[str(s["game_server_key"])] = {
                    "name": s["name"], "region": s["region"], "faction": s["faction"],
                    "amp": int(round(price)), "listings": d.get("listings"), "at": d.get("captured_at"),
                }
                try:  # the four stones the page plans with; a miss leaves the page on its built-in prices
                    time.sleep(0.25)
                    stones = {}
                    for it in get(f"/items?category={STONE_CATEGORY}&server={s['server_id']}&limit=50").get("items", []):
                        key = STONES.get(it.get("name"))
                        if key and it.get("listed") and it.get("price") and it["price"] > 0:
                            stones[key] = int(round(it["price"]))
                    if stones:
                        out[str(s["game_server_key"])]["stones"] = stones
                except Exception as e:
                    print(f"  {s['name']} ({s['region']}) stones: {e}", file=sys.stderr)
                try:  # Season 2: the Heroic Amplify Stone and the crafting materials; a miss leaves the page on its built-in prices
                    time.sleep(0.25)
                    for it in get(f"/items?category={AMP_CATEGORY}&server={s['server_id']}&limit=20").get("items", []):
                        if it.get("name") == AMP_HEROIC and it.get("listed") and it.get("price") and it["price"] > 0:
                            out[str(s["game_server_key"])]["ampH"] = int(round(it["price"]))
                    time.sleep(0.25)
                    mats = {}
                    for it in get(f"/items?category={MAT_CATEGORY}&server={s['server_id']}&limit=100").get("items", []):
                        key = MAT_KEYS.get(it.get("name"))
                        # one or two listings are often a stray low one
                        if key and it.get("listed") and it.get("price") and it["price"] > 0 and (it.get("listings") or 0) >= 3:
                            mats[key] = int(round(it["price"]))
                    if mats:
                        out[str(s["game_server_key"])]["mats"] = mats
                except Exception as e:
                    print(f"  {s['name']} ({s['region']}) Season 2 prices: {e}", file=sys.stderr)
                try:  # the activity page's materials; a miss leaves that page on its built-in prices
                    act = {}
                    for q in ACT_SEARCHES:
                        time.sleep(0.25)
                        for it in get(f"/items?q={urllib.parse.quote(q)}&server={s['server_id']}&limit=100").get("items", []):
                            key = ACT_KEYS.get(it.get("name"))
                            if key and it.get("listed") and it.get("price") and it["price"] > 0 and (it.get("listings") or 0) >= 3:
                                act[key] = int(round(it["price"]))
                    if act:
                        out[str(s["game_server_key"])]["act"] = act
                except Exception as e:
                    print(f"  {s['name']} ({s['region']}) activity prices: {e}", file=sys.stderr)
                try:  # item level 36 gold pieces: the lowest listing per slot across the two sets
                    gold = {}
                    for name in GOLD_SETS:
                        time.sleep(0.25)
                        for it in get(f"/items?q={name}&server={s['server_id']}&limit=50").get("items", []):
                            key = GOLD_KEYS.get((it.get("category") or {}).get("name"))
                            if key and str(it.get("name", "")).startswith(name + " ") and it.get("listed") and it.get("price") and it["price"] > 0:
                                gold[key] = min(gold.get(key, float("inf")), int(round(it["price"])))
                    if gold:
                        out[str(s["game_server_key"])]["gold"] = gold
                except Exception as e:
                    print(f"  {s['name']} ({s['region']}) gold pieces: {e}", file=sys.stderr)
        except Exception as e:  # one server failing must not sink the rest
            failed += 1
            print(f"  {s['name']} ({s['region']}): {e}", file=sys.stderr)
        time.sleep(0.25)
    if len(out) < len(servers) / 2:
        print(f"only {len(out)} of {len(servers)} servers answered; keeping the old file", file=sys.stderr)
        return 1
    doc = {
        "read": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "https://aion2.exchange",
        "item": "Amplify Stone (Unique)",
        "servers": out,
    }
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(doc, f, indent=1, sort_keys=True)
        f.write("\n")
    print(f"wrote {len(out)} servers ({failed} failed) to {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

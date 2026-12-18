#!/usr/bin/env python3
"""Fetch OSM data via Overpass with mirror fallbacks. Splits heavy queries."""
import json, subprocess, time

MIRRORS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
BB = "21.115,105.835,21.175,105.882"

QUERIES = {
    "roads": f'[out:json][timeout:90];way["highway"]({BB});out geom;',
    "buildings": f'[out:json][timeout:120];way["building"]({BB});out geom;',
    "water": f'[out:json][timeout:90];(way["natural"="water"]({BB});way["waterway"]({BB});relation["natural"="water"]({BB}););out geom;',
    "barriers": f'[out:json][timeout:60];way["barrier"]({BB});out geom;',
    "poi_ways": f'[out:json][timeout:90];(way["leisure"]({BB});way["amenity"]["name"]({BB});way["shop"]["name"]({BB}););out geom;',
    "poi_nodes": f'[out:json][timeout:60];(node["place"]({BB});node["amenity"]["name"]({BB});node["shop"]["name"]({BB});node["leisure"]["name"]({BB});node["historic"]["name"]({BB}););out;',
}


def post(query: str) -> str | None:
    for attempt in range(2):
        for url in MIRRORS:
            try:
                r = subprocess.run(
                    ["curl", "-s", "-m", "150", "-X", "POST", "--data-urlencode", f"data={query}", url],
                    capture_output=True, text=True, timeout=160,
                )
                out = r.stdout
                if out.startswith("{"):
                    json.loads(out)  # validate
                    return out
                status = out[:80].replace("\n", " ")
                print(f"  fail {url.split('/')[2]}: {status}", flush=True)
            except Exception as e:
                print(f"  err {url.split('/')[2]}: {e}", flush=True)
        time.sleep(5)
    return None


def main():
    import os
    results = {}
    path = "/home/z/my-project/work/osm_all.json"
    if os.path.exists(path):
        results = json.load(open(path))
    for name, q in QUERIES.items():
        if results.get(name, {}).get("elements"):
            print(f"{name}: already have {len(results[name]['elements'])}, skip")
            continue
        print(f"fetching {name} ...", flush=True)
        out = post(q)
        if out is None:
            print(f"!! {name} FAILED", flush=True)
            results[name] = {"elements": []}
        else:
            results[name] = json.loads(out)
            print(f"  ok, {len(results[name]['elements'])} elements", flush=True)
        time.sleep(3)
    with open("/home/z/my-project/work/osm_all.json", "w") as f:
        json.dump(results, f)
    total = sum(len(v["elements"]) for v in results.values())
    print(f"TOTAL elements: {total}", flush=True)


if __name__ == "__main__":
    main()

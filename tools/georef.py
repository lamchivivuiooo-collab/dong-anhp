#!/usr/bin/env python3
"""Georeference the 5 prepped screenshots to a local ENU meter frame.

Model per image:  world_x = px * s + tx ;  world_y = -py * s + ty
(px, py in prep-image pixel coords; north-up, no rotation)

Steps:
1. OSM -> polylines/polygons in ENU meters (origin lat0/lon0).
2. IMG_9953 anchored via the dome of Nha thi dau Dong Anh:
   - dome center/radius detected in image (bright blob)
   - dome center/radius from OSM sports_centre polygon (min enclosing circle)
   -> s, tx, ty for 9953.
3. Other images chained via multi-scale template matching on overlaps.
4. OSM road-correlation refinement (translation + small scale) per image.
5. Saves work/georef.json with per-image params + prints diagnostics.
"""
import cv2
import json
import numpy as np
import os

WORK = "/home/z/my-project/work"
PREP = os.path.join(WORK, "prep")
LAT0, LON0 = 21.145, 105.858
COSLAT = np.cos(np.radians(LAT0))
MX = 111320.0 * COSLAT   # meters per degree lon
MY = 111320.0            # meters per degree lat

FILES = ["IMG_9953.png", "IMG_9954.png", "IMG_9955.png", "IMG_9956.png", "IMG_9957.png"]


def to_enu(lat, lon):
    return (lon - LON0) * MX, (lat - LAT0) * MY


def load_osm():
    d = json.load(open(os.path.join(WORK, "osm_all.json")))
    roads, named = [], []
    for e in d["roads"]["elements"]:
        g = e.get("geometry") or []
        pts = np.array([(p["lon"], p["lat"]) for p in g]) if len(g) > 1 else None
        if pts is None:
            continue
        xy = np.column_stack([(pts[:, 0] - LON0) * MX, (pts[:, 1] - LAT0) * MY])
        tags = e.get("tags", {})
        rec = {"pts": xy, "cls": tags.get("highway", "road"),
               "name": tags.get("name", ""), "service": tags.get("service", "")}
        roads.append(rec)
        if rec["name"]:
            named.append(rec)
    pois = []
    for e in d["poi_ways"]["elements"]:
        t = e.get("tags", {})
        g = e.get("geometry") or []
        if not t.get("name") or not g:
            continue
        xy = np.array([to_enu(p["lat"], p["lon"]) for p in g])
        pois.append({"name": t["name"], "kind": t.get("amenity") or t.get("leisure") or t.get("shop") or "poi",
                     "pts": xy, "center": xy.mean(axis=0)})
    return roads, named, pois


def find_osm_dome(pois):
    for p in pois:
        if "nhà thi đấu" in p["name"].lower() and "đông anh" in p["name"].lower():
            c = cv2.minEnclosingCircle(p["pts"].astype(np.float32))
            return {"name": p["name"], "center": np.array(c[0]), "r": c[1]}
    return None


def detect_dome_in_image(img):
    """Bright circular dome of Nha thi dau Dong Anh in bottom-left of IMG_9953.
    Only used as a TRANSLATION prior; scale comes from OSM-road correlation."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    x1, x2, y1, y2 = 120, 450, 1280, 1600
    reg = gray[y1:y2, x1:x2]
    _, th = cv2.threshold(reg, 160, 255, cv2.THRESH_BINARY)
    th = cv2.morphologyEx(th, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, cent = cv2.connectedComponentsWithStats(th)
    best, bestA = None, 0
    for i in range(1, n):
        a = stats[i, cv2.CC_STAT_AREA]
        w, h = stats[i, cv2.CC_STAT_WIDTH], stats[i, cv2.CC_STAT_HEIGHT]
        if a > bestA and a > 2500:
            best, bestA = i, a
    if best is None:
        return None
    cx, cy = cent[best]
    mask = (lab == best).astype(np.uint8)
    c, r = cv2.minEnclosingCircle(np.column_stack(np.nonzero(mask))[:, ::-1].astype(np.float32))
    fill = bestA / (np.pi * r * r)
    return {"px": cx + x1, "py": cy + y1, "r": r, "fill": fill, "area": bestA}


def downscale(img, f):
    h, w = img.shape[:2]
    return cv2.resize(img, (w // f, h // f), interpolation=cv2.INTER_AREA)


def roadness(img, f=1):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY) if img.ndim == 3 else img
    if f > 1:
        gray = downscale(gray, f)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, 3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, 3)
    mag = np.sqrt(gx * gx + gy * gy)
    return np.clip(mag / max(mag.max(), 1e-6), 0, 1)


def multiscale_pair_match(imgA, imgB, f=3):
    """Grid of patches in A matched into B across scale ratios.
    Returns list of {score, ratio, A:[px,py], B:[px,py]} sorted by score."""
    A = cv2.cvtColor(downscale(imgA, f), cv2.COLOR_BGR2GRAY)
    B = cv2.cvtColor(downscale(imgB, f), cv2.COLOR_BGR2GRAY)
    hA, wA = A.shape[:2]
    hB, wB = B.shape[:2]
    ph, pw = int(hA * 0.16), int(wA * 0.20)
    results = []
    for ty in range(int(hA * 0.10), hA - ph, int(ph * 0.9)):
        for tx in range(int(wA * 0.08), wA - pw, int(pw * 0.85)):
            tpl = A[ty:ty + ph, tx:tx + pw]
            if tpl.std() < 18:  # skip featureless patches
                continue
            best = None
            for ratio in np.arange(0.80, 1.25, 0.02):
                t = cv2.resize(tpl, None, fx=1.0 / ratio, fy=1.0 / ratio, interpolation=cv2.INTER_AREA)
                if t.shape[0] < 24 or t.shape[1] < 24 or t.shape[0] >= hB or t.shape[1] >= wB:
                    continue
                res = cv2.matchTemplate(B, t, cv2.TM_CCOEFF_NORMED)
                _, mx, _, loc = cv2.minMaxLoc(res)
                if best is None or mx > best[0]:
                    best = (mx, ratio, loc, t.shape)
            if best and best[0] > 0.55:
                score, ratio, (lx, ly), (th_, tw_) = best
                ax = (tx + pw / 2) * f
                ay = (ty + ph / 2) * f
                bx = (lx + tw_ / 2) * f
                by = (ly + th_ / 2) * f
                results.append({"score": float(score), "ratio": float(ratio),
                                "A": [float(ax), float(ay)], "B": [float(bx), float(by)]})
    results.sort(key=lambda r: -r["score"])
    return results


def render_roads(roads, s, w, h, tx, ty, thickness=3, ds=1):
    """Render OSM roads into an image-space canvas (size w/ds x h/ds)."""
    canvas = np.zeros((h // ds, w // ds), np.float32)
    for rec in roads:
        pts = rec["pts"]
        px = ((pts[:, 0] - tx) / s) / ds
        py = ((-pts[:, 1] + ty) / s) / ds
        ok = (px > -40) & (px < w / ds + 40) & (py > -40) & (py < h / ds + 40)
        if ok.sum() < 2:
            continue
        pxi = px[ok].astype(np.int32)
        pyi = py[ok].astype(np.int32)
        cv2.polylines(canvas, [np.column_stack([pxi, pyi])], False, 1.0, max(1, thickness // ds))
    return canvas


def ncc_peak(a, b):
    """Normalized cross-correlation via FFT, returns (score, dy, dx)."""
    fa = np.fft.rfft2(a - a.mean())
    fb = np.fft.rfft2(b - b.mean())
    corr = np.fft.irfft2(fa * np.conj(fb), s=a.shape)
    corr = corr / (np.linalg.norm(a - a.mean()) * np.linalg.norm(b - b.mean()) + 1e-9)
    idx = np.unravel_index(np.argmax(corr), corr.shape)
    dy, dx = idx
    if dy > a.shape[0] // 2:
        dy -= a.shape[0]
    if dx > a.shape[1] // 2:
        dx -= a.shape[1]
    return float(corr[idx]), dy, dx


def refine_against_osm(img, roads, s, tx, ty, ds=2, span_s=0.06, step_s=0.015):
    """Correlation of image roadness with OSM road raster; small scale + shift."""
    h, w = img.shape[:2]
    irn = roadness(img, f=ds)
    best = (-1, s, tx, ty)
    for dscale in np.arange(-span_s, span_s + 1e-9, step_s):
        s2 = s * (1 + dscale)
        raster = render_roads(roads, s2, w, h, tx, ty, thickness=6, ds=ds)
        sc, dy, dx = ncc_peak(irn, np.clip(raster, 0, 1))
        tx2 = tx + dx * ds * s2
        ty2 = ty + dy * ds * s2
        if sc > best[0]:
            best = (sc, s2, tx2, ty2)
    return best


def absolute_scale_search(img, roads, dome_img, dome_osm, ds=3):
    """Coarse-to-fine scale search; translation re-derived from dome anchor
    at each scale, residual shift found by FFT correlation."""
    h, w = img.shape[:2]
    irn = roadness(img, f=ds)
    Xd, Yd = dome_osm["center"]
    best = None
    for s in np.arange(0.30, 1.70, 0.02):
        tx = Xd - dome_img["px"] * s
        ty = Yd + dome_img["py"] * s
        raster = render_roads(roads, s, w, h, tx, ty, thickness=6, ds=ds)
        sc, dy, dx = ncc_peak(irn, np.clip(raster, 0, 1))
        if best is None or sc > best[0]:
            best = (sc, float(s), float(tx + dx * ds * s), float(ty + dy * ds * s))
    sc, s0, tx0, ty0 = best
    print(f"coarse best: ncc={sc:.3f} s={s0:.3f}")
    # polish
    for s in np.arange(s0 - 0.03, s0 + 0.031, 0.005):
        tx = Xd - dome_img["px"] * s
        ty = Yd + dome_img["py"] * s
        raster = render_roads(roads, s, w, h, tx, ty, thickness=6, ds=2)
        irn2 = roadness(img, f=2)
        sc, dy, dx = ncc_peak(irn2, np.clip(raster, 0, 1))
        if sc > best[0]:
            best = (sc, float(s), float(tx + dx * 2 * s), float(ty + dy * 2 * s))
    return best


def main():
    roads, named, pois = load_osm()
    print(f"osm roads: {len(roads)} (named {len(named)}), pois {len(pois)}")
    dome_osm = find_osm_dome(pois)
    print("osm dome:", dome_osm["name"], dome_osm["center"], round(dome_osm["r"], 1), "m")

    imgs = {f: cv2.imread(os.path.join(PREP, f)) for f in FILES}
    dome_img = detect_dome_in_image(imgs["IMG_9953.png"])
    print("img dome:", dome_img)

    P = {}
    if dome_img:
        print(f"img dome: px={dome_img['px']:.0f} py={dome_img['py']:.0f} r={dome_img['r']:.0f} fill={dome_img['fill']:.2f}")
        sc, s, tx, ty = absolute_scale_search(imgs["IMG_9953.png"], roads, dome_img, dome_osm)
        P["IMG_9953.png"] = {"s": s, "tx": tx, "ty": ty}
        print(f"9953 absolute: ncc={sc:.3f} s={s:.4f} m/px tx={tx:.0f} ty={ty:.0f}")
    else:
        raise SystemExit("dome not found in 9953")

    # chain the rest
    pairs = [("IMG_9953.png", "IMG_9954.png"), ("IMG_9953.png", "IMG_9955.png"),
             ("IMG_9953.png", "IMG_9956.png"), ("IMG_9955.png", "IMG_9957.png"),
             ("IMG_9956.png", "IMG_9957.png"), ("IMG_9954.png", "IMG_9955.png")]
    pair_results = {}
    for a, b in pairs:
        res = multiscale_pair_match(imgs[a], imgs[b])
        pair_results[(a, b)] = res
        ratios = [round(r["ratio"], 3) for r in res[:6]]
        scores = [round(r["score"], 2) for r in res[:6]]
        print(f"pair {a[-8:]}->{b[-8:]}: n={len(res)} ratios={ratios} scores={scores}")

    # solve params for images paired with 9953 using their best result
    ref = P["IMG_9953.png"]
    for b in ["IMG_9954.png", "IMG_9955.png", "IMG_9956.png"]:
        r = pair_results[("IMG_9953.png", b)][0]
        sb = ref["s"] / r["ratio"]
        # world point at A(px) == B(px_b): px_A*sA + txA = px_B*sB + txB
        tx = ref["tx"] + r["A"][0] * ref["s"] - r["B"][0] * sb
        ty = ref["ty"] - r["A"][1] * ref["s"] + r["B"][1] * sb
        P[b] = {"s": float(sb), "tx": float(tx), "ty": float(ty)}
    # 9957 chained via 9955
    r = pair_results[("IMG_9955.png", "IMG_9957.png")][0]
    s57 = P["IMG_9955.png"]["s"] / r["ratio"]
    tx = P["IMG_9955.png"]["tx"] + r["A"][0] * P["IMG_9955.png"]["s"] - r["B"][0] * s57
    ty = P["IMG_9955.png"]["ty"] - r["A"][1] * P["IMG_9955.png"]["s"] + r["B"][1] * s57
    P["IMG_9957.png"] = {"s": float(s57), "tx": float(tx), "ty": float(ty)}

    for f, p in P.items():
        print(f"{f}: s={p['s']:.4f} tx={p['tx']:.0f} ty={p['ty']:.0f}")

    # refinement against OSM roads
    print("\nrefining against OSM roads...")
    for f in FILES:
        sc, s2, tx2, ty2 = refine_against_osm(imgs[f], roads, P[f]["s"], P[f]["tx"], P[f]["ty"])
        P[f] = {"s": float(s2), "tx": float(tx2), "ty": float(ty2), "ncc": round(sc, 4)}
        print(f"{f}: ncc={sc:.3f} s={s2:.4f} tx={tx2:.0f} ty={ty2:.0f}")

    with open(os.path.join(WORK, "georef.json"), "w") as fh:
        json.dump({f: P[f] for f in FILES}, fh, indent=1)
    print("\nsaved work/georef.json")


if __name__ == "__main__":
    main()

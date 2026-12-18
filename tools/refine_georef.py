#!/usr/bin/env python3
"""Refine georef using the round stadium building (building=stadium in OSM)
as the absolute scale anchor, chain translations from pair matching only
(no weak NCC refine), and render a verification overlay."""
import cv2
import json
import numpy as np
import os

WORK = "/home/z/my-project/work"
PREP = os.path.join(WORK, "prep")
LAT0, LON0 = 21.145, 105.858
MX = 111320.0 * np.cos(np.radians(LAT0))
MY = 111320.0
FILES = ["IMG_9953.png", "IMG_9954.png", "IMG_9955.png", "IMG_9956.png", "IMG_9957.png"]


def enu(lat, lon):
    return np.array([(lon - LON0) * MX, (lat - LAT0) * MY])


def load_osm():
    d = json.load(open(os.path.join(WORK, "osm_all.json")))
    roads = []
    for e in d["roads"]["elements"]:
        g = e.get("geometry") or []
        if len(g) < 2:
            continue
        pts = np.array([enu(p["lat"], p["lon"]) for p in g])
        roads.append({"pts": pts, "cls": e["tags"].get("highway", "road"),
                      "name": e["tags"].get("name", "")})
    stadium = None
    for e in d["buildings"]["elements"]:
        if e.get("tags", {}).get("building") == "stadium":
            g = e.get("geometry") or []
            pts = np.array([enu(p["lat"], p["lon"]) for p in g])
            if stadium is None or np.hypot(*pts.mean(axis=0)) < 2000:
                stadium = pts
    pitches = []
    for e in d["poi_ways"]["elements"]:
        t = e.get("tags", {})
        if t.get("leisure") == "pitch":
            g = e.get("geometry") or []
            pitches.append({"pts": np.array([enu(p["lat"], p["lon"]) for p in g]), "tags": t})
    schools = []
    for e in d["poi_ways"]["elements"]:
        t = e.get("tags", {})
        if t.get("name") and ("Uy Nỗ" in t["name"] or "học" in t.get("amenity", "")):
            g = e.get("geometry") or []
            schools.append({"name": t["name"], "c": np.array([enu(p["lat"], p["lon"]) for p in g]).mean(axis=0)})
    return roads, stadium, pitches, schools


def hough_dome(img):
    """Find the round white dome in IMG_9953 via HoughCircles."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    x1, y1, x2, y2 = 60, 1240, 520, 1660
    crop = gray[y1:y2, x1:x2]
    blur = cv2.medianBlur(crop, 7)
    circles = cv2.HoughCircles(blur, cv2.HOUGH_GRADIENT, dp=1.2, minDist=200,
                               param1=90, param2=42, minRadius=60, maxRadius=170)
    best = None
    if circles is not None:
        for c in circles[0]:
            cx, cy, r = c
            # brightness inside must be high (white roof)
            m = np.zeros_like(crop, np.uint8)
            cv2.circle(m, (int(cx), int(cy)), int(r * 0.75), 255, -1)
            mean_b = cv2.mean(crop, mask=m)[0]
            score = mean_b
            if best is None or score > best[0]:
                best = (score, cx + x1, cy + y1, r)
    return best  # (brightness, px, py, r)


def windowed_refine(imgs, roads, P, win=24, ds=4, step=3):
    """Translation-only refinement: search shift within +-win px around current
    params, maximizing NCC between image roadness and OSM road raster."""
    out = {}
    for f in FILES:
        img = imgs[f]
        p = P[f]
        h, w = img.shape[:2]
        irn = roadness_full(img, ds)
        hh, ww = irn.shape
        best = (-1, p["tx"], p["ty"])
        s = p["s"]
        for dy in range(-win, win + 1, step):
            for dx in range(-win, win + 1, step):
                tx2 = p["tx"] + dx * ds * s
                ty2 = p["ty"] + dy * ds * s
                raster = render_roads_ds(roads, s, ww, hh, tx2, ty2, thickness=5)
                # score = correlation of edge maps restricted (plain dot product of
                # normalized maps is fine inside a small window)
                a = irn - irn.mean()
                b = raster - raster.mean()
                sc = float((a * b).sum() / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))
                if sc > best[0]:
                    best = (sc, tx2, ty2)
        out[f] = {"s": p["s"], "tx": best[1], "ty": best[2], "ncc": round(best[0], 4)}
        print(f"{f}: refined ncc={best[0]:.3f} dtx={best[1]-p['tx']:.0f} dty={best[2]-p['ty']:.0f}")
    return out


def roadness_full(img, ds):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    if ds > 1:
        gray = cv2.resize(gray, (w := gray.shape[1] // ds, gray.shape[0] // ds),
                          interpolation=cv2.INTER_AREA)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, 3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, 3)
    mag = np.sqrt(gx * gx + gy * gy)
    return mag / max(mag.max(), 1e-6)


def render_roads_ds(roads, s, ww, hh, tx, ty, thickness=5):
    canvas = np.zeros((hh, ww), np.float32)
    for rec in roads:
        pts = rec["pts"]
        px = ((pts[:, 0] - tx) / s)
        py = ((-pts[:, 1] + ty) / s)
        ok = (px > -20) & (px < ww + 20) & (py > -20) & (py < hh + 20)
        if ok.sum() < 2:
            continue
        cv2.polylines(canvas, [np.column_stack([px[ok], py[ok]]).astype(np.int32)],
                      False, 1.0, thickness)
    return canvas


def main():
    roads, stadium, pitches, schools = load_osm()
    sc = stadium.mean(axis=0)
    R_osm = float(np.mean(np.linalg.norm(stadium - sc, axis=1)))
    print(f"osm stadium: center={np.round(sc,1)} R={R_osm:.1f}m (n={len(stadium)})")

    imgs = {f: cv2.imread(os.path.join(PREP, f)) for f in FILES}
    dome = hough_dome(imgs["IMG_9953.png"])
    print("hough dome:", dome)
    if dome is None:
        raise SystemExit("no dome")
    bri, px, py, r = dome
    s = R_osm / r
    print(f"absolute scale s = {R_osm:.1f}m / {r:.1f}px = {s:.4f} m/px")

    tx53 = sc[0] - px * s
    ty53 = sc[1] + py * s
    print(f"9953: s={s:.4f} tx={tx53:.0f} ty={ty53:.0f}")
    P = {"IMG_9953.png": {"s": float(s), "tx": float(tx53), "ty": float(ty53)}}

    # chain via pair matching (reuse georef.py functions)
    import sys
    sys.path.insert(0, "/home/z/my-project/scripts")
    from georef import multiscale_pair_match

    pairs = [("IMG_9953.png", "IMG_9954.png"), ("IMG_9953.png", "IMG_9955.png"),
             ("IMG_9953.png", "IMG_9956.png"), ("IMG_9955.png", "IMG_9957.png")]
    for a, b in pairs:
        res = multiscale_pair_match(imgs[a], imgs[b])
        if not res:
            print(f"!! pair {a}->{b} no result")
            continue
        rbest = res[0]
        ratio = 1.0 if abs(rbest["ratio"] - 1.0) < 0.05 else rbest["ratio"]
        sb = P[a]["s"] / ratio
        tx = P[a]["tx"] + rbest["A"][0] * P[a]["s"] - rbest["B"][0] * sb
        ty = P[a]["ty"] - rbest["A"][1] * P[a]["s"] + rbest["B"][1] * sb
        P[b] = {"s": float(sb), "tx": float(tx), "ty": float(ty)}
        print(f"{b}: via {a} ratio={ratio:.3f} score={rbest['score']:.2f} -> s={sb:.4f} tx={tx:.0f} ty={ty:.0f}")

    for f in FILES:
        p = P[f]
        print(f"{f}: s={p['s']:.4f} tx={p['tx']:.1f} ty={p['ty']:.1f}")

    print("\n(windowed translation refinement disabled - chain params kept)")
    # P = windowed_refine(imgs, roads, P)

    with open(os.path.join(WORK, "georef.json"), "w") as fh:
        json.dump(P, fh, indent=1)

    # ---- verification overlay ----
    # world bounds of all images
    corners = []
    for f in FILES:
        p = P[f]
        h, w = imgs[f].shape[:2]
        for (a, b) in [(0, 0), (w, 0), (0, h), (w, h)]:
            corners.append([a * p["s"] + p["tx"], -b * p["s"] + p["ty"]])
    corners = np.array(corners)
    xmin, ymin = corners.min(axis=0)
    xmax, ymax = corners.max(axis=0)
    print(f"world bounds: x [{xmin:.0f},{xmax:.0f}] y [{ymin:.0f},{ymax:.0f}] "
          f"({(xmax-xmin)/1000:.2f} x {(ymax-ymin)/1000:.2f} km)")

    out_scale = 2.6  # m/px for overview check
    W = int((xmax - xmin) / out_scale) + 1
    H = int((ymax - ymin) / out_scale) + 1
    mosaic = np.zeros((H, W, 3), np.uint8)
    for f in FILES:
        p = P[f]
        h, w = imgs[f].shape[:2]
        # sample image into mosaic: for each mosaic pixel -> image px
        mx0 = xmin + np.arange(W) * out_scale              # world x per col
        my0 = ymax - np.arange(H) * out_scale              # world y per row
        PX = ((mx0[None, :] - p["tx"]) / p["s"]).astype(np.float32)   # image px per col
        PY = ((p["ty"] - my0[:, None]) / p["s"]).astype(np.float32)   # image py per row
        map_x = np.tile(PX, (H, 1))
        map_y = np.tile(PY, (1, W))
        warped = cv2.remap(imgs[f], map_x, map_y, cv2.INTER_LINEAR,
                           borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
        mask = cv2.remap(np.ones((h, w), np.float32), map_x, map_y, cv2.INTER_LINEAR,
                         borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        m3 = (mask > 0.5)[..., None]
        mosaic = np.where(m3 > 0, warped, mosaic)
    # draw OSM roads in cyan
    for rec in roads:
        pts = rec["pts"]
        pxs = ((pts[:, 0] - xmin) / out_scale).astype(np.int32)
        pys = ((ymax - pts[:, 1]) / out_scale).astype(np.int32)
        cv2.polylines(mosaic, [np.column_stack([pxs, pys])], False, (255, 255, 0), 1)
    # draw landmarks
    def mark(pt, color, label):
        x, y = int((pt[0] - xmin) / out_scale), int((ymax - pt[1]) / out_scale)
        cv2.circle(mosaic, (x, y), 5, color, -1)
        cv2.putText(mosaic, label, (x + 8, y), cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
    mark(sc, (0, 0, 255), "stadium")
    for pt in pitches:
        mark(pt["pts"].mean(axis=0), (0, 200, 0), "pitch")
    for scl in schools:
        mark(scl["c"], (255, 0, 255), "school")

    cv2.imwrite(os.path.join(WORK, "verify_overlay.jpg"), mosaic,
                [cv2.IMWRITE_JPEG_QUALITY, 85])
    print("overlay:", mosaic.shape, "->", os.path.join(WORK, "verify_overlay.jpg"))


if __name__ == "__main__":
    main()

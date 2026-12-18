#!/usr/bin/env python3
"""Build all game map assets:
- Feathered mosaic of the 5 georeferenced screenshots at 3 zoom levels,
  saved as flat JPEG tiles.
- roads.json / obstacles.json / labels.json in game world frame
  (x east 0..W, y SOUTH 0..H, origin = footprint top-left corner).
- Red-roof building detection to augment sparse OSM buildings.
- PWA icons (192/512/maskable/apple-touch).
Outputs to /home/z/my-project/game/public/.
"""
import cv2
import json
import numpy as np
import os

WORK = "/home/z/my-project/work"
PREP = os.path.join(WORK, "prep")
OUT = "/home/z/my-project/game/public"
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, "icons"), exist_ok=True)

FILES = ["IMG_9953.png", "IMG_9954.png", "IMG_9955.png", "IMG_9956.png", "IMG_9957.png"]
LAT0, LON0 = 21.145, 105.858
MX = 111320.0 * np.cos(np.radians(LAT0))
MY = 111320.0

P = json.load(open(os.path.join(WORK, "georef.json")))
imgs = {f: cv2.imread(os.path.join(PREP, f)) for f in FILES}

# inpainted (low quality) strips that other images should cover when possible
BTN_BOXES = [(1046, 145, 1242, 328), (1046, 306, 1242, 468),
             (1046, 452, 1242, 598), (1046, 582, 1242, 762)]
WEATHER_BOX = (960, 2225, 1242, 2365)
CROP_TOP = 100


def valid_mask(im):
    h, w = im.shape[:2]
    m = np.ones((h, w), np.float32)
    for (x1, y1, x2, y2) in BTN_BOXES + [WEATHER_BOX]:
        m[max(0, y1 - CROP_TOP):max(0, y2 - CROP_TOP), max(0, x1):min(w, x2)] = 0.0
    return m


VALID = {f: valid_mask(imgs[f]) for f in FILES}


def corners_world(p):
    h, w = imgs[next(iter(P))].shape[:2]  # same size for all
    out = []
    for (x, y) in [(0, 0), (w, 0), (0, h), (w, h)]:
        out.append((x * p["s"] + p["tx"], -y * p["s"] + p["ty"]))
    return out


allc = []
for f in FILES:
    allc += corners_world(P[f])
allc = np.array(allc)
XMIN, YMAX = allc[:, 0].min(), allc[:, 1].max()
XMAX, YMIN = allc[:, 0].max(), allc[:, 1].min()
W_M = XMAX - XMIN
H_M = YMAX - YMIN
print(f"footprint: {W_M:.0f} x {H_M:.0f} m")

# game frame: gx = wx - XMIN, gy = YMAX - wy
def to_game(pts):
    return np.column_stack([pts[:, 0] - XMIN, YMAX - pts[:, 1]])


def enu_game(lat, lon):
    return ((lon - LON0) * MX - XMIN, YMAX - (lat - LAT0) * MY)


def composite(scale_mpp):
    """Feathered mosaic at given meters-per-pixel. Returns RGB uint8 + weight."""
    W = int(np.ceil(W_M / scale_mpp))
    H = int(np.ceil(H_M / scale_mpp))
    acc = np.zeros((H, W, 3), np.float32)
    wacc = np.zeros((H, W), np.float32)
    gx0 = np.arange(W, dtype=np.float32) * scale_mpp + scale_mpp / 2
    gy0 = np.arange(H, dtype=np.float32) * scale_mpp + scale_mpp / 2
    for f in FILES:
        p = P[f]
        im = imgs[f]
        h, w = im.shape[:2]
        map_x = np.broadcast_to((gx0[None, :] + XMIN - p["tx"]) / p["s"],
                                (H, W)).astype(np.float32)
        map_y = np.broadcast_to((p["ty"] - (YMAX - gy0[:, None])) / p["s"],
                                (H, W)).astype(np.float32)
        warped = cv2.remap(im, map_x, map_y, cv2.INTER_AREA,
                           borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
        # feather: distance to nearest image edge (px), full weight after 40px
        fx = np.minimum(np.arange(w), np.arange(w)[::-1])[None, :].astype(np.float32)
        fy = np.minimum(np.arange(h), np.arange(h)[::-1])[:, None].astype(np.float32)
        feather = np.clip(np.minimum(fx, fy) / 40.0, 0, 1)
        wm_src = VALID[f] * feather
        wm = cv2.remap(wm_src, map_x, map_y, cv2.INTER_LINEAR,
                       borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        wm3 = wm[..., None]
        acc += warped * wm3
        wacc += wm
    ok = wacc > 0.02
    mosaic = np.zeros((H, W, 3), np.uint8)
    mosaic[ok] = (acc[ok] / wacc[ok][..., None]).astype(np.uint8)
    mosaic[~ok] = (32, 42, 30)  # dark grass tone for no-coverage areas (BGR)
    cover = wacc.copy()
    cover[cover > 0.02] = 1
    return mosaic, cover


# levels: 0 = 1.394 m/px, 1 = 0.697, 2 = native 0.3486
S_NATIVE = P["FILES" in P and "IMG_9953.png" or "IMG_9953.png"]["s"]
LEVELS = [
    {"id": 0, "s": S_NATIVE * 4},
    {"id": 1, "s": S_NATIVE * 2},
    {"id": 2, "s": S_NATIVE},
]
TILE = 1216
tile_manifest = []
mosaic2 = None
for lv in LEVELS:
    m, cover = composite(lv["s"])
    H, W = m.shape[:2]
    cols = (W + TILE - 1) // TILE
    rows = (H + TILE - 1) // TILE
    for ty_ in range(rows):
        for tx_ in range(cols):
            x0, y0 = tx_ * TILE, ty_ * TILE
            x1, y1 = min(W, x0 + TILE), min(H, y0 + TILE)
            tile = m[y0:y1, x0:x1]
            c = cover[y0:y1, x0:x1]
            # fully-empty tiles are skipped
            if c.sum() < 100:
                continue
            name = f"map{lv['id']}_{tx_}_{ty_}.jpg"
            cv2.imwrite(os.path.join(OUT, name), tile,
                        [cv2.IMWRITE_JPEG_QUALITY, 82, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
            tile_manifest.append({"l": lv["id"], "x": tx_, "y": ty_, "file": name,
                                  "w": x1 - x0, "h": y1 - y0})
    print(f"level {lv['id']}: {W}x{H}px -> {cols}x{rows} tiles")
    if lv["id"] == 2:
        mosaic2 = m

json.dump(tile_manifest, open(os.path.join(WORK, "tiles.json"), "w"))

# ---------- red roof detection on the detail mosaic ----------
m2 = mosaic2
s2 = LEVELS[2]["s"]
h2, w2 = m2.shape[:2]
hsv = cv2.cvtColor(m2, cv2.COLOR_BGR2HSV)
Hc, Sc, Vc = hsv[..., 0], hsv[..., 1], hsv[..., 2]
roof_mask = (((Hc <= 14) | (Hc >= 172)) & (Sc > 95) & (Vc > 70) & (Vc < 210)).astype(np.uint8) * 255
roof_mask = cv2.morphologyEx(roof_mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
roof_mask = cv2.morphologyEx(roof_mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
cnts, _ = cv2.findContours(roof_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
min_area_px = (40.0 / (s2 * s2))  # 40 m2
roofs_game = []
for c in cnts:
    a = cv2.contourArea(c)
    if a < min_area_px or a > 90000:
        continue
    poly = cv2.approxPolyDP(c, 1.6, True)[:, 0, :].astype(np.float32)
    # to meters
    poly_m = poly * s2
    if len(poly_m) < 4:
        # small buildings: use rotated rect
        rect = cv2.minAreaRect(c)
        box = cv2.boxPoints(rect)
        poly_m = box * s2
    roofs_game.append(poly_m.round(1).tolist())
print(f"red-roof footprints detected: {len(roofs_game)}")
cv2.imwrite(os.path.join(WORK, "roof_mask_debug.jpg"),
            cv2.resize(roof_mask, (w2 // 4, h2 // 4)),
            [cv2.IMWRITE_JPEG_QUALITY, 70])

# ---------- OSM data -> game frame ----------
d = json.load(open(os.path.join(WORK, "osm_all.json")))


def simplify(pts, tol=1.0):
    if len(pts) < 3:
        return pts
    p = pts.astype(np.float32).reshape(-1, 1, 2)
    q = cv2.approxPolyDP(p, tol, False).reshape(-1, 2)
    return q if len(q) >= 2 else pts


ROAD_W = {"motorway": 12, "trunk": 11, "primary": 10, "secondary": 9, "tertiary": 8,
          "residential": 6.5, "unclassified": 5.5, "service": 4.0, "track": 3.5,
          "living_street": 5.5, "pedestrian": 3.0, "footway": 0, "path": 0,
          "steps": 0, "cycleway": 0, "motorway_link": 8, "trunk_link": 8,
          "primary_link": 7, "secondary_link": 6, "tertiary_link": 5, "road": 5.0}

roads = []
road_labels = []
for e in d["roads"]["elements"]:
    t = e.get("tags", {})
    g = e.get("geometry") or []
    if len(g) < 2:
        continue
    cls = t.get("highway", "road")
    wdt = ROAD_W.get(cls, 5.0)
    if wdt == 0:
        continue
    pts = np.array([enu_game(p["lat"], p["lon"]) for p in g])
    pts = to_game(pts)  # identity, enu_game already returns game coords
    pts = simplify(pts, 1.2)
    if len(pts) < 2:
        continue
    length = float(np.sum(np.linalg.norm(np.diff(pts, axis=0), axis=1)))
    if length < 6:
        continue
    rec = {"pts": np.round(pts, 1).tolist(), "w": wdt, "c": cls,
           "n": t.get("name", "")}
    roads.append(rec)
    if t.get("name") and length > 45:
        i = len(pts) // 2
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        ang = float(np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0])))
        if ang > 90:
            ang -= 180
        if ang < -90:
            ang += 180
        road_labels.append({"n": t["name"], "x": float(pts[i, 0]), "y": float(pts[i, 1]),
                            "a": round(ang, 0), "c": cls, "len": round(length, 0)})

# ---------- validate OSM buildings against imagery before use ----------
roof_pts_tree = []
roof_mask_f = (roof_mask > 0).astype(np.float32)

def poly_px_mask(pts, shape):
    m = np.zeros(shape, np.uint8)
    pxi = (pts / s2).astype(np.int32)
    cv2.fillPoly(m, [pxi], 1)
    return m

validated_obstacles = []
kept_osm, dropped_osm = 0, 0
for e in d["buildings"]["elements"]:
    g = e.get("geometry") or []
    if len(g) < 3:
        continue
    pts = np.array([enu_game(p["lat"], p["lon"]) for p in g])
    if np.linalg.norm(pts[0] - pts[-1]) > 0.5:
        pts = np.vstack([pts, pts[0]])
    pts = simplify(pts, 1.0)
    area = 0.5 * abs(np.dot(pts[:-1, 0], pts[1:, 1]) - np.dot(pts[:-1, 1], pts[1:, 0]))
    if area < 25:
        continue
    # inside footprint?
    if pts[:, 0].min() < 0 or pts[:, 0].max() > W_M or pts[:, 1].min() < 0 or pts[:, 1].max() > H_M:
        dropped_osm += 1
        continue
    pm = poly_px_mask(pts, (h2, w2))
    frac_roof = float((roof_mask_f * pm).sum() / max(pm.sum(), 1))
    if frac_roof < 0.12:  # not sitting on an actual (red) roof in imagery
        dropped_osm += 1
        continue
    validated_obstacles.append({"t": "b", "pts": np.round(pts, 1).tolist()})
    kept_osm += 1
print(f"OSM buildings kept {kept_osm}, dropped (off-image/misaligned) {dropped_osm}")
obstacles = validated_obstacles

# add red-roof footprints that don't already overlap an OSM building
def poly_center(p):
    p = np.array(p)
    return p.mean(axis=0)

def poly_iou_like(a, b):
    # sample-based: fraction of a's points inside b's bbox-expanded polygon test via bbox
    pa, pb = np.array(a), np.array(b)
    ca, cb = pa.mean(axis=0), pb.mean(axis=0)
    da = pa.max(axis=0) - pa.min(axis=0)
    db = pb.max(axis=0) - pb.min(axis=0)
    ox = max(0, min(pa[:, 0].max(), pb[:, 0].max()) - max(pa[:, 0].min(), pb[:, 0].min()))
    oy = max(0, min(pa[:, 1].max(), pb[:, 1].max()) - max(pa[:, 1].min(), pb[:, 1].min()))
    inter = ox * oy
    aa = abs(np.dot(pa[:-1, 0], pa[1:, 1]) - np.dot(pa[:-1, 1], pa[1:, 0])) / 2 + 1e-6
    ab = abs(np.dot(pb[:-1, 0], pb[1:, 1]) - np.dot(pb[:-1, 1], pb[1:, 0])) / 2 + 1e-6
    return inter / min(aa, ab)

added = 0
for rp in roofs_game:
    dup = False
    for ob in obstacles:
        if ob["t"] == "b" and poly_iou_like(rp, ob["pts"]) > 0.35:
            dup = True
            break
    if not dup:
        obstacles.append({"t": "b", "pts": rp})
        added += 1
print(f"buildings: osm_validated={len(obstacles)} + roof_detected={added}")

# water validation mask (dark green/blue, SMOOTH surface - excludes trees by texture)
Vf = Vc.astype(np.float32)
k = np.ones((11, 11), np.float32) / 121.0
mu = cv2.filter2D(Vf, -1, k)
mu2 = cv2.filter2D(Vf * Vf, -1, k)
std = np.sqrt(np.maximum(mu2 - mu * mu, 0))
water_mask = ((Hc > 25) & (Hc < 105) & (Sc > 30) & (Vc < 165) & (std < 10)).astype(np.float32)
n_water = 0
for e in d["water"]["elements"]:
    t = e.get("tags", {})
    g = e.get("geometry") or []
    if len(g) < 3:
        continue
    pts = np.array([enu_game(p["lat"], p["lon"]) for p in g])
    if np.linalg.norm(pts[0] - pts[-1]) > 0.5:
        pts = np.vstack([pts, pts[0]])
    pts = simplify(pts, 1.5)
    area = 0.5 * abs(np.dot(pts[:-1, 0], pts[1:, 1]) - np.dot(pts[:-1, 1], pts[1:, 0]))
    if area < 120:
        continue
    if pts[:, 0].min() < 0 or pts[:, 0].max() > W_M or pts[:, 1].min() < 0 or pts[:, 1].max() > H_M:
        continue
    pm = poly_px_mask(pts, (h2, w2))
    frac_w = float((water_mask * pm).sum() / max(pm.sum(), 1))
    if frac_w < 0.30:  # not actually water-looking in imagery
        continue
    obstacles.append({"t": "w", "pts": np.round(pts, 1).tolist()})
    n_water += 1
print(f"water polygons (validated): {n_water}")

# ---------- imagery water detection to catch unmapped ponds ----------
wm2 = ((Hc > 25) & (Hc < 105) & (Sc > 28) & (Vc < 175) & (std < 14)).astype(np.uint8) * 255
wm2 = cv2.morphologyEx(wm2, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
wm2 = cv2.morphologyEx(wm2, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
# exclude areas near roads (roads are dark but not green; safety for bridges)
road_mask_img = np.zeros((h2, w2), np.uint8)
for rec in roads:
    pts = np.array(rec["pts"], np.float32)
    px = (pts[:, 0] / s2).astype(np.int32)
    py = (pts[:, 1] / s2).astype(np.int32)
    cv2.polylines(road_mask_img, [np.column_stack([px, py])], False, 255,
                  max(2, int(rec["w"] / s2) + 6))
wm2[road_mask_img > 0] = 0
cnts_w, _ = cv2.findContours(wm2, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
min_w_area = 170.0 / (s2 * s2)
n_img_water = 0
for c in cnts_w:
    a = cv2.contourArea(c)
    if a < min_w_area or a > 400000:
        continue
    hull_area = cv2.contourArea(cv2.convexHull(c))
    if hull_area > 0 and a / hull_area < 0.45:  # very irregular = probably trees
        continue
    poly = cv2.approxPolyDP(c, 2.2, True)[:, 0, :].astype(np.float32) * s2
    if len(poly) < 3:
        continue
    dup = False
    for ob in obstacles:
        if ob["t"] == "w" and poly_iou_like(poly.tolist(), ob["pts"]) > 0.3:
            dup = True
            break
    if not dup:
        obstacles.append({"t": "w", "pts": np.round(poly, 1).tolist()})
        n_img_water += 1
print(f"imagery water polygons added: {n_img_water}")

for e in d["barriers"]["elements"]:
    g = e.get("geometry") or []
    if len(g) < 2:
        continue
    t = e.get("tags", {}).get("barrier", "")
    if t not in ("wall", "fence", "hedge", "building"):
        continue
    pts = np.array([enu_game(p["lat"], p["lon"]) for p in g])
    obstacles.append({"t": "l", "pts": np.round(simplify(pts, 1.0), 1).tolist()})

pois = []
for e in d["poi_ways"]["elements"]:
    t = e.get("tags", {})
    g = e.get("geometry") or []
    if not t.get("name") or not g:
        continue
    pts = np.array([enu_game(p["lat"], p["lon"]) for p in g])
    c = pts.mean(axis=0)
    if not (0 <= c[0] <= W_M and 0 <= c[1] <= H_M):
        continue
    pois.append({"n": t["name"], "k": t.get("amenity") or t.get("leisure") or t.get("shop") or "poi",
                 "x": round(float(c[0]), 1), "y": round(float(c[1]), 1)})

data = {
    "origin": {"lat": float(LAT0), "lon": float(LON0)},
    "size": {"w": round(float(W_M), 1), "h": round(float(H_M), 1)},
    "native": float(S_NATIVE),
    "levels": [{"id": lv["id"], "s": round(float(lv["s"]), 4)} for lv in LEVELS],
    "tile": TILE,
    "tiles": tile_manifest,
    "roads": roads,
    "obstacles": obstacles,
    "roadLabels": road_labels,
    "pois": pois,
    "attrib": "Bản đồ: ảnh chụp Apple Maps (người dùng cung cấp) + dữ liệu đường/bất động sản © OpenStreetMap contributors (ODbL)",
}
with open(os.path.join(WORK, "gamedata.json"), "w") as fh:
    json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
print("gamedata size:", os.path.getsize(os.path.join(WORK, "gamedata.json")) // 1024, "KB")

# ---------- PWA icons ----------
def draw_icon(size, maskable=False):
    img = np.zeros((size, size, 3), np.uint8)
    pad = int(size * 0.14) if maskable else 0
    # vertical gradient background (dark blue -> teal)
    top = np.array([26, 22, 18], np.float32)      # BGR dark
    bot = np.array([120, 96, 42], np.float32)
    for i in range(size):
        t = i / max(1, size - 1)
        img[i, :] = (top * (1 - t) + bot * t).astype(np.uint8)
    # road ribbon
    c = size // 2
    lane = int(size * 0.10)
    cv2.fillPoly(img, [np.array([[c - lane * 1.6, size], [c - lane * 0.5, size // 2],
                                 [c + lane * 0.5, size // 2], [c + lane * 1.6, size]], np.int32)],
                 (70, 62, 58))
    # car (top-down) centered
    L, Wd = int(size * 0.34), int(size * 0.19)
    cx, cy = c, int(size * 0.42)
    body = (60, 40, 210)      # BGR red car
    shadow = (0, 0, 0)
    cv2.ellipse(img, (cx + pad // 3, cy + pad // 3), (Wd // 2 + size // 60, L // 2 + size // 60),
                0, 0, 360, shadow, -1)
    cv2.rectangle(img, (cx - Wd // 2 + pad, cy - L // 2 + pad), (cx + Wd // 2 - pad, cy + L // 2 - pad), body, -1,
                  lineType=cv2.LINE_AA)
    cv2.ellipse(img, (cx, cy - L // 5), (int(Wd * 0.38), int(L * 0.16)), 0, 0, 360, (230, 230, 230), -1, cv2.LINE_AA)
    cv2.ellipse(img, (cx, cy + L // 5), (int(Wd * 0.38), int(L * 0.14)), 0, 0, 360, (100, 60, 20), -1, cv2.LINE_AA)
    cv2.rectangle(img, (cx - Wd // 2 + pad, cy - L // 2 + pad),
                  (cx + Wd // 2 - pad, cy - L // 2 + pad + size // 22), (60, 30, 180), -1)
    return img

for sz, name in [(192, "icons/icon-192.png"), (512, "icons/icon-512.png"),
                 (512, "icons/icon-maskable-512.png"), (180, "icons/apple-touch-icon.png")]:
    im = draw_icon(sz, maskable="maskable" in name or name == "icons/apple-touch-icon.png")
    cv2.imwrite(os.path.join(OUT, name), im)
print("icons written")

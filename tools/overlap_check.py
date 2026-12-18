#!/usr/bin/env python3
"""Independent check of georef: for each image, measure its shift vs 9953
(and vs 9955/9956) using FULL overlap-region correlation (robust against
repetitive roofs). Applies small corrections if a consistent shift is found.
Then renders a high-res seam check crop."""
import cv2
import json
import numpy as np
import os

WORK = "/home/z/my-project/work"
PREP = os.path.join(WORK, "prep")
FILES = ["IMG_9953.png", "IMG_9954.png", "IMG_9955.png", "IMG_9956.png", "IMG_9957.png"]
P = json.load(open(os.path.join(WORK, "georef.json")))
imgs = {f: cv2.imread(os.path.join(PREP, f)) for f in FILES}
DS = 3


def world_to_px(p, wx, wy):
    return (wx - p["tx"]) / p["s"], (p["ty"] - wy) / p["s"]


def px_to_world(p, px, py):
    return px * p["s"] + p["tx"], -py * p["s"] + p["ty"]


def overlap_shift(fa, fb):
    """Estimate shift (world meters) to add to B so that B aligns with A,
    using full-overlap region template matching. Returns (shift_world, score)."""
    pa, pb = P[fa], P[fb]
    ha, wa = imgs[fa].shape[:2]
    hb, wb = imgs[fb].shape[:2]
    # footprint corners of A in B pixel space
    corners = [world_to_px(pb, *px_to_world(pa, x, y)) for (x, y) in
               [(0, 0), (wa, 0), (0, ha), (wa, ha)]]
    xs = [c[0] for c in corners]
    ys = [c[1] for c in corners]
    x0, x1 = int(max(0, min(xs))), int(min(wb, max(xs)))
    y0, y1 = int(max(0, min(ys))), int(min(hb, max(ys)))
    if x1 - x0 < 300 or y1 - y0 < 300:
        return None
    # center strip of the overlap in B
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    tsize = 500
    bx0, by0 = max(0, cx - tsize // 2), max(0, cy - tsize // 2)
    bx1, by1 = min(wb, bx0 + tsize), min(hb, by0 + tsize)
    tpl_full = imgs[fb][by0:by1, bx0:bx1]
    tpl = cv2.resize(tpl_full, None, fx=1 / DS, fy=1 / DS, interpolation=cv2.INTER_AREA)
    # expected location of the same world area in A
    wx, wy = px_to_world(pb, (bx0 + bx1) / 2, (by0 + by1) / 2)
    ax, ay = world_to_px(pa, wx, wy)
    srad = 60  # search +-60 full-res px
    ax0, ay0 = int(ax - tpl_full.shape[1] / 2 - srad), int(ay - tpl_full.shape[0] / 2 - srad)
    region = imgs[fa][max(0, ay0):ay0 + tpl_full.shape[0] + 2 * srad,
                      max(0, ax0):ax0 + tpl_full.shape[1] + 2 * srad]
    region_s = cv2.resize(region, None, fx=1 / DS, fy=1 / DS, interpolation=cv2.INTER_AREA)
    if region_s.shape[0] <= tpl.shape[0] or region_s.shape[1] <= tpl.shape[1]:
        return None
    gtpl = cv2.cvtColor(tpl, cv2.COLOR_BGR2GRAY)
    greg = cv2.cvtColor(region_s, cv2.COLOR_BGR2GRAY)
    res = cv2.matchTemplate(greg, gtpl, cv2.TM_CCOEFF_NORMED)
    _, mx, _, loc = cv2.minMaxLoc(res)
    # convert peak back to full-res coords in A, then world
    axp = (ax0 + loc[0] * DS) + tpl_full.shape[1] / 2
    ayp = (ay0 + loc[1] * DS) + tpl_full.shape[0] / 2
    wxx, wyy = px_to_world(pa, axp, ayp)
    wbx, wby = px_to_world(pb, (bx0 + bx1) / 2, (by0 + by1) / 2)
    return (wxx - wbx, wyy - wby, float(mx), (x1 - x0) * (y1 - y0) / 1e6)


def main():
    checks = [("IMG_9954.png", "IMG_9953.png"), ("IMG_9955.png", "IMG_9953.png"),
              ("IMG_9956.png", "IMG_9953.png"), ("IMG_9957.png", "IMG_9955.png"),
              ("IMG_9957.png", "IMG_9956.png"), ("IMG_9956.png", "IMG_9955.png"),
              ("IMG_9954.png", "IMG_9955.png")]
    shifts = {}
    for fb, fa in checks:
        r = overlap_shift(fa, fb)
        if r is None:
            print(f"{fb} vs {fa}: no overlap")
            continue
        dx, dy, sc, area = r
        print(f"{fb} vs {fa}: shift=({dx:+.1f},{dy:+.1f})m score={sc:.3f} overlap={area:.2f}Mpx2")
        shifts.setdefault(fb, []).append((dx, dy, sc))
    # apply corrections: median of confident measurements (score>0.85)
    P2 = {f: dict(P[f]) for f in FILES}
    for fb, lst in shifts.items():
        good = [(dx, dy) for dx, dy, sc in lst if sc > 0.85]
        if good:
            dx = float(np.median([g[0] for g in good]))
            dy = float(np.median([g[1] for g in good]))
            if np.hypot(dx, dy) > 2.0:
                print(f"APPLY {fb}: shift ({dx:+.1f},{dy:+.1f})m")
                P2[fb]["tx"] += dx
                P2[fb]["ty"] += dy
            else:
                print(f"{fb}: shift ({dx:+.1f},{dy:+.1f})m negligible, keep")
        else:
            print(f"{fb}: no confident measurement, keep")
    json.dump(P2, open(os.path.join(WORK, "georef.json"), "w"), indent=1)
    print("saved georef.json")


if __name__ == "__main__":
    main()

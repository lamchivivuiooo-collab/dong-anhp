#!/usr/bin/env python3
"""Step A (v2): crop Apple Maps UI chrome and inpaint screen overlays.
Masks are built on the FULL-size image (coords include the status bar),
then the image is cropped. Buttons are auto-detected as dark blobs in the
top-right corner; blue location dots and red route marks detected by color.
"""
import cv2
import numpy as np
import os

SRC = "/home/z/my-project/upload"
DST = "/home/z/my-project/work/prep"
os.makedirs(DST, exist_ok=True)

CROP_TOP = 100
CROP_BOTTOM = 2355

FILES = ["IMG_9953.png", "IMG_9954.png", "IMG_9955.png", "IMG_9956.png", "IMG_9957.png"]
# floating map-control buttons (globe/track/3D/compass) fixed boxes, measured
# on the 1242-wide originals (column at x 1060-1230, y 150-760)
BTN_BOXES = [(1046, 145, 1242, 328), (1046, 306, 1242, 468),
             (1046, 452, 1242, 598), (1046, 582, 1242, 762)]
# weather pill (17°) fixed generous box
WEATHER_BOX = (960, 2225, 1242, 2365)
# blue location dot search windows per image
BLUE_WINDOWS = {
    "IMG_9953.png": [(500, 1000, 720, 1460)],
    "IMG_9956.png": [(0, 1290, 160, 1620)],
}
# red route marks search windows per image (route line / no-entry circles)
RED_WINDOWS = {
    "IMG_9953.png": [(0, 1700, 780, 2120)],
    "IMG_9956.png": [(0, 2040, 140, 2230)],
}


def detect_red(img, window):
    x1, y1, x2, y2 = window
    b, g, r = img[:, :, 0].astype(int), img[:, :, 1].astype(int), img[:, :, 2].astype(int)
    m = ((r > 90) & (r - g > 35) & (r - b > 35)).astype(np.uint8) * 255
    cut = np.zeros_like(m)
    cut[y1:y2, x1:x2] = m[y1:y2, x1:x2]
    cut = cv2.dilate(cut, np.ones((11, 11), np.uint8))
    return cut


def detect_blue(img, window):
    x1, y1, x2, y2 = window
    b, g, r = img[:, :, 0].astype(int), img[:, :, 1].astype(int), img[:, :, 2].astype(int)
    m = ((b > 140) & (b - r > 50) & (b - g > 30)).astype(np.uint8) * 255
    cut = np.zeros_like(m)
    cut[y1:y2, x1:x2] = m[y1:y2, x1:x2]
    cut = cv2.dilate(cut, np.ones((21, 21), np.uint8))
    return cut


def main():
    for fname in FILES:
        img = cv2.imread(os.path.join(SRC, fname))
        assert img is not None
        h, w = img.shape[:2]
        mask = np.zeros((h, w), np.uint8)

        for (a, b_, c, d) in BTN_BOXES + [WEATHER_BOX]:
            mask[max(0, b_):min(h, d), max(0, a):min(w, c)] = 255

        for win in RED_WINDOWS.get(fname, []):
            mask |= detect_red(img, win)
        for win in BLUE_WINDOWS.get(fname, []):
            mask |= detect_blue(img, win)

        print(fname, "mask px:", int((mask > 0).sum()))
        res = cv2.inpaint(img, mask, 8, cv2.INPAINT_TELEA)
        res = res[CROP_TOP:CROP_BOTTOM, :]
        out = os.path.join(DST, fname)
        cv2.imwrite(out, res, [cv2.IMWRITE_PNG_COMPRESSION, 6])
        print("  ->", res.shape[1], res.shape[0])


if __name__ == "__main__":
    main()

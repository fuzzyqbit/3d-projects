#!/usr/bin/env python3
"""Draws the Paint by Number pictures and turns them into outlined shapes (pictures.json).

Each picture is painted on a 480x480 canvas with palette numbers, big flat areas are split into facets, and every
connected area becomes one shape: a smooth outline plus the spot where its number goes. Pure Python + Pillow.
Run:  python3 tools/make_pictures.py
"""
import json, math, random, sys
from collections import deque, defaultdict
from PIL import Image, ImageDraw

W = 480
MIN_AREA = 170  # smaller areas are merged into a neighbour

# ---------------------------------------------------------------- palette
class Pal:
    def __init__(self): self.colors = []
    def add(self, rgb):
        rgb = tuple(max(0, min(255, int(v))) for v in rgb)
        if rgb not in self.colors: self.colors.append(rgb)
        return self.colors.index(rgb)
def tone(rgb, f):
    return tuple(v + (255 - v) * f if f > 0 else v * (1 + f) for v in rgb)

class Art:
    def __init__(self, name, id, bg):
        self.name, self.id = name, id
        self.pal = Pal()
        self.img = Image.new("L", (W, W), self.pal.add(bg))
        self.d = ImageDraw.Draw(self.img)
    def c(self, rgb): return self.pal.add(rgb)
    def poly(self, pts, rgb): self.d.polygon(pts, fill=self.c(rgb))
    def ell(self, cx, cy, rx, ry, rgb): self.d.ellipse((cx-rx, cy-ry, cx+rx, cy+ry), fill=self.c(rgb))
    def rect(self, x0, y0, x1, y1, rgb): self.d.rectangle((x0, y0, x1, y1), fill=self.c(rgb))
    def rrect(self, x0, y0, x1, y1, r, rgb): self.d.rounded_rectangle((x0, y0, x1, y1), radius=r, fill=self.c(rgb))
    def sym(self, pts, rgb, cx=240):
        self.poly(pts, rgb); self.poly([(2*cx-x, y) for x, y in pts], rgb)
    def blob(self, pts, rgb, closed=True):
        self.poly(spline(pts), rgb)
    def facets(self, color_rgb, target, tones, seed=1):
        """Split every large area of this colour into patches coloured with the given tones."""
        idx = self.c(color_rgb)
        tone_idx = [self.c(t) for t in tones]
        lab, comps = components(self.img)
        rnd = random.Random(seed)
        px = self.img.load()
        for pix in comps:
            if self.img.getpixel(pix[0]) != idx or len(pix) < target * 1.6: continue
            k = max(2, round(len(pix) / target))
            seeds = [pix[rnd.randrange(len(pix))] for _ in range(k * 3)]
            # keep seeds that are far apart
            chosen = []
            for s in seeds:
                if all((s[0]-t[0])**2 + (s[1]-t[1])**2 > (target ** 0.5 * 0.55) ** 2 for t in chosen): chosen.append(s)
                if len(chosen) >= k: break
            for (x, y) in pix:
                best = min(range(len(chosen)), key=lambda i: (x-chosen[i][0])**2 + (y-chosen[i][1])**2)
                px[x, y] = tone_idx[(best * 7 + seed) % len(tone_idx)]

def spline(pts, n=14):
    """Closed Catmull-Rom curve through the points, as a polygon."""
    out = []
    m = len(pts)
    for i in range(m):
        p0, p1, p2, p3 = pts[(i-1) % m], pts[i], pts[(i+1) % m], pts[(i+2) % m]
        for s in range(n):
            t = s / n
            out.append(tuple(0.5 * ((2*p1[j]) + (-p0[j]+p2[j])*t + (2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t*t + (-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t**3) for j in (0, 1)))
    return out

# ---------------------------------------------------------------- shapes from the painting
def components(img):
    """4-connected areas of one colour. Returns (label list, list of pixel lists)."""
    px = img.load()
    lab = [-1] * (W * W)
    comps = []
    for y in range(W):
        for x in range(W):
            if lab[y*W+x] != -1: continue
            col = px[x, y]; q = deque([(x, y)]); lab[y*W+x] = len(comps); pix = []
            while q:
                cx, cy = q.popleft(); pix.append((cx, cy))
                for nx, ny in ((cx+1, cy), (cx-1, cy), (cx, cy+1), (cx, cy-1)):
                    if 0 <= nx < W and 0 <= ny < W and lab[ny*W+nx] == -1 and px[nx, ny] == col:
                        lab[ny*W+nx] = len(comps); q.append((nx, ny))
            comps.append(pix)
    return lab, comps

def merge_small(img):
    """Repaint areas under MIN_AREA with the colour of the neighbour they share the most border with."""
    px = img.load()
    while True:
        lab, comps = components(img)
        small = [i for i, p in enumerate(comps) if len(p) < MIN_AREA]
        if not small: return
        for i in sorted(small, key=lambda i: len(comps[i])):
            count = defaultdict(int)
            for x, y in comps[i]:
                for nx, ny in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)):
                    if 0 <= nx < W and 0 <= ny < W and lab[ny*W+nx] != i: count[px[nx, ny]] += 1
            if count:
                best = max(count, key=count.get)
                for x, y in comps[i]: px[x, y] = best
            break   # recompute areas after each repaint

def loops_of(pix):
    """Boundary loops (outer and holes) of an area, following pixel edges."""
    s = set(pix)
    nxt = defaultdict(list)
    for x, y in pix:
        if (x, y-1) not in s: nxt[(x, y)].append((x+1, y))
        if (x+1, y) not in s: nxt[(x+1, y)].append((x+1, y+1))
        if (x, y+1) not in s: nxt[(x+1, y+1)].append((x, y+1))
        if (x-1, y) not in s: nxt[(x, y+1)].append((x, y))
    loops = []
    while nxt:
        start = next(iter(nxt)); loop = [start]; cur = start
        while True:
            outs = nxt[cur]; nx = outs.pop()
            if not outs: del nxt[cur]
            if nx == start: break
            loop.append(nx); cur = nx
        loops.append(loop)
    return loops

def drop_collinear(loop):
    n = len(loop); out = []
    for i in range(n):
        a, b, c = loop[i-1], loop[i], loop[(i+1) % n]
        if (b[0]-a[0], b[1]-a[1]) != (c[0]-b[0], c[1]-b[1]): out.append(b)
    return out

def dp(pts, tol):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1e-9
    best, bi = -1, 0
    for i in range(1, len(pts)-1):
        d = abs(dy*(pts[i][0]-a[0]) - dx*(pts[i][1]-a[1])) / L
        if d > best: best, bi = d, i
    if best <= tol: return [a, b]
    return dp(pts[:bi+1], tol)[:-1] + dp(pts[bi:], tol)

def simplify_closed(loop, tol=1.0):
    loop = drop_collinear(loop)
    if len(loop) < 4: return loop
    # split at the point farthest from the first so both halves are open curves
    far = max(range(len(loop)), key=lambda i: (loop[i][0]-loop[0][0])**2 + (loop[i][1]-loop[0][1])**2)
    a = dp(loop[:far+1], tol); b = dp(loop[far:] + [loop[0]], tol)
    return a[:-1] + b[:-1]

def smooth_path(poly):
    """Quadratic curve through edge midpoints; long edges get extra points so straight sides stay straight."""
    pts = []
    n = len(poly)
    for i in range(n):
        p, q = poly[i], poly[(i+1) % n]
        pts.append(p)
        L = math.hypot(q[0]-p[0], q[1]-p[1])
        if L > 14:
            ux, uy = (q[0]-p[0])/L, (q[1]-p[1])/L
            pts.append((p[0]+ux*5, p[1]+uy*5)); pts.append((q[0]-ux*5, q[1]-uy*5))
    m = len(pts)
    f = lambda v: ("%.1f" % v).rstrip("0").rstrip(".")
    mid = lambda a, b: ((a[0]+b[0])/2, (a[1]+b[1])/2)
    s = mid(pts[-1], pts[0])
    d = "M" + f(s[0]) + " " + f(s[1])
    for i in range(m):
        c, e = pts[i], mid(pts[i], pts[(i+1) % m])
        d += "Q" + f(c[0]) + " " + f(c[1]) + " " + f(e[0]) + " " + f(e[1])
    return d + "Z"

def label_spot(pix):
    xs = [p[0] for p in pix]; ys = [p[1] for p in pix]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    w, h = x1-x0+3, y1-y0+3
    INF = 10**6
    dist = [[0]*w for _ in range(h)]
    for x, y in pix: dist[y-y0+1][x-x0+1] = INF
    for y in range(1, h-1):
        for x in range(1, w-1):
            if dist[y][x]:
                dist[y][x] = min(dist[y][x], dist[y-1][x]+3, dist[y][x-1]+3, dist[y-1][x-1]+4, dist[y-1][x+1]+4)
    for y in range(h-2, 0, -1):
        for x in range(w-2, 0, -1):
            if dist[y][x]:
                dist[y][x] = min(dist[y][x], dist[y+1][x]+3, dist[y][x+1]+3, dist[y+1][x+1]+4, dist[y+1][x-1]+4)
    best, bx, by = -1, 0, 0
    for y in range(1, h-1):
        for x in range(1, w-1):
            if dist[y][x] > best: best, bx, by = dist[y][x], x, y
    return bx + x0 - 1 + 0.5, by + y0 - 1 + 0.5, best / 3.0

def build(art):
    merge_small(art.img)
    lab, comps = components(art.img)
    px = art.img.load()
    regions = []
    for pix in comps:
        loops = [smooth_path(simplify_closed(l)) for l in loops_of(pix)]
        lx, ly, lr = label_spot(pix)
        regions.append({"c": px[pix[0][0], pix[0][1]], "d": "".join(loops), "lx": round(lx, 1), "ly": round(ly, 1), "lr": round(lr, 1),
                        "area": len(pix)})
    # draw big shapes first
    regions.sort(key=lambda r: -r["area"])
    for r in regions: del r["area"]
    return {"id": art.id, "name": art.name, "w": W, "h": W,
            "palette": ["#%02x%02x%02x" % c for c in art.pal.colors], "regions": regions}

# ---------------------------------------------------------------- the pictures
def fox():
    a = Art("Fox", "fox", (40, 110, 100))
    a.facets((40, 110, 100), 5200, [(40, 110, 100), tone((40, 110, 100), 0.18), tone((40, 110, 100), -0.22)], seed=3)
    ORG, ORG2, ORG3 = (240, 130, 40), (255, 160, 70), (205, 95, 25)
    a.sym([(80, 70), (190, 165), (72, 235)], ORG3)
    a.sym([(108, 118), (165, 172), (100, 205)], (120, 50, 45))
    a.poly([(70, 232), (130, 160), (240, 140), (350, 160), (410, 232), (362, 322), (300, 402), (240, 432), (180, 402), (118, 322)], ORG)
    a.poly([(130, 165), (236, 145), (240, 215), (160, 245)], ORG2)
    a.poly([(350, 165), (244, 145), (240, 215), (320, 245)], ORG3)
    a.poly([(240, 148), (215, 205), (240, 262), (265, 205)], ORG3)
    a.sym([(75, 238), (122, 298), (190, 392), (240, 432), (240, 345), (170, 300)], (255, 250, 240))
    a.sym([(95, 255), (135, 298), (175, 345), (200, 330), (150, 290)], (250, 225, 195))
    a.ell(240, 404, 26, 18, (45, 30, 35)); a.ell(232, 398, 8, 5, (110, 100, 105))
    a.poly([(214, 340), (266, 340), (240, 392)], (255, 250, 240))
    a.sym([(148, 252), (190, 232), (218, 262), (180, 280)], (50, 30, 30))
    a.ell(180, 255, 7, 7, (255, 255, 255)); a.ell(300, 255, 7, 7, (255, 255, 255))
    for dx in (0, 1):
        sx = (lambda x: 480-x) if dx else (lambda x: x)
        for (x, y) in ((110, 292), (130, 310)): a.ell(sx(x), y, 5, 5, (170, 85, 40))
    a.ell(75, 460, 60, 8, tone((40, 110, 100), -0.35))
    return a

def owl():
    a = Art("Night Owl", "owl", (30, 32, 90))
    a.facets((30, 32, 90), 6500, [(30, 32, 90), tone((30, 32, 90), 0.12), (44, 40, 110)], seed=5)
    a.ell(385, 90, 48, 48, (250, 240, 190)); a.ell(402, 80, 12, 12, (225, 215, 165)); a.ell(370, 105, 8, 8, (225, 215, 165))
    for x, y in ((60, 70), (140, 40), (220, 90), (300, 50), (110, 150), (430, 190), (40, 220), (330, 160)): a.ell(x, y, 5, 5, (255, 255, 255))
    a.rrect(20, 372, 460, 404, 14, (110, 70, 40)); a.rrect(20, 372, 460, 384, 8, (140, 95, 55)); a.rrect(20, 396, 460, 404, 4, (80, 50, 30))
    BR, BR2, BR3 = (150, 100, 60), (185, 130, 80), (115, 75, 45)
    a.poly([(150, 105), (185, 150), (125, 160)], BR3); a.poly([(330, 105), (295, 150), (355, 160)], BR3)
    a.ell(240, 270, 125, 125, BR)
    a.ell(240, 300, 90, 90, (230, 195, 150))
    for i, y in enumerate(range(255, 370, 28)):
        for x in (200, 240, 280): a.ell(x + (14 if i % 2 else 0) - 7, y, 13, 12, (200, 160, 115))
    a.poly([(120, 230), (60, 330), (105, 372), (150, 330)], BR2); a.poly([(360, 230), (420, 330), (375, 372), (330, 330)], BR2)
    a.poly([(105, 300), (75, 340), (100, 365)], BR3); a.poly([(375, 300), (405, 340), (380, 365)], BR3)
    a.ell(195, 215, 52, 52, (250, 235, 200)); a.ell(285, 215, 52, 52, (250, 235, 200))
    a.ell(195, 215, 38, 38, (240, 190, 50)); a.ell(285, 215, 38, 38, (240, 190, 50))
    a.ell(195, 215, 20, 20, (30, 25, 35)); a.ell(285, 215, 20, 20, (30, 25, 35))
    a.ell(189, 208, 6, 6, (255, 255, 255)); a.ell(279, 208, 6, 6, (255, 255, 255))
    a.poly([(228, 240), (252, 240), (240, 275)], (240, 140, 40)); a.poly([(232, 242), (248, 242), (240, 262)], (255, 175, 70))
    a.poly([(200, 372), (190, 395), (212, 395)], (240, 140, 40)); a.poly([(280, 372), (270, 395), (292, 395)], (240, 140, 40))
    return a

def beach():
    a = Art("Sunset Beach", "beach", (255, 180, 110))
    sky = [(70, 45, 120), (150, 60, 140), (225, 90, 120), (250, 130, 100), (255, 175, 105)]
    for i, c in enumerate(sky): a.rect(0, i*50, 480, i*50+50, c)
    a.facets((70, 45, 120), 6000, [(70, 45, 120), (82, 52, 135)], seed=2)
    a.ell(240, 250, 82, 82, (255, 225, 90)); a.ell(240, 250, 56, 56, (255, 240, 140))
    a.rect(0, 250, 480, 480, (35, 110, 185))
    for i, c in enumerate([(55, 135, 205), (35, 110, 185), (28, 92, 165), (22, 75, 140)]): a.rect(0, 250+i*34, 480, 250+i*34+34, c)
    a.facets((22, 75, 140), 5000, [(22, 75, 140), (30, 88, 158)], seed=4)
    a.rect(60, 262, 420, 270, (255, 235, 130)); a.rect(110, 284, 370, 290, (255, 225, 110)); a.rect(160, 304, 320, 309, (255, 215, 100))
    a.poly([(0, 400), (480, 372), (480, 480), (0, 480)], (240, 215, 150)); a.poly([(0, 430), (480, 410), (480, 480), (0, 480)], (225, 195, 130))
    a.facets((240, 215, 150), 5000, [(240, 215, 150), (248, 228, 170)], seed=6)
    a.poly([(0, 395), (480, 368), (480, 376), (0, 403)], (255, 255, 255))
    a.poly([(375, 420), (360, 205), (380, 205), (392, 420)], (110, 70, 40)); a.poly([(381, 205), (388, 205), (394, 420), (392, 420)], (85, 52, 30))
    for ang, ln in ((-160, 105), (-120, 100), (-70, 95), (-25, 100), (15, 95), (-195, 85)):
        r = math.radians(ang); ex, ey = 372 + math.cos(r) * ln, 205 + math.sin(r) * ln * 0.8 + 20
        a.poly(spline([(372, 205), ((372 + ex) / 2, 175 + (ey - 205) * 0.2), (ex, ey), ((372 + ex) / 2, 208 + (ey - 205) * 0.1)], 8), (45, 150, 70))
    a.ell(370, 210, 12, 12, (110, 70, 40))
    return a

def rocket():
    a = Art("Rocket", "rocket", (20, 20, 62))
    a.facets((20, 20, 62), 6500, [(20, 20, 62), (30, 28, 84), (26, 40, 96)], seed=7)
    for x, y, r in ((50, 60, 5), (120, 120, 4), (90, 300, 5), (420, 70, 5), (440, 250, 4), (60, 420, 5), (380, 430, 4), (200, 40, 4), (300, 90, 3)): a.ell(x, y, r, r, (255, 255, 255))
    a.ell(400, 360, 62, 62, (170, 110, 200)); a.ell(380, 345, 18, 18, (140, 85, 175)); a.ell(425, 385, 12, 12, (140, 85, 175))
    a.poly([(335, 360), (465, 348), (465, 360), (335, 372)], (240, 200, 130))
    a.ell(80, 110, 34, 34, (240, 150, 70)); a.ell(70, 100, 12, 12, (215, 120, 50))
    a.poly([(240, 40), (305, 150), (305, 330), (175, 330), (175, 150)], (238, 240, 250))
    a.poly([(240, 40), (270, 100), (210, 100)], (230, 60, 65)); a.poly([(240, 40), (305, 150), (270, 100)], (200, 40, 50))
    a.poly([(175, 150), (240, 100), (270, 100), (305, 150), (305, 175), (175, 175)], (230, 60, 65))
    a.poly([(285, 175), (305, 175), (305, 330), (285, 330)], (205, 210, 230))
    a.ell(240, 225, 38, 38, (60, 70, 120)); a.ell(240, 225, 30, 30, (95, 185, 245)); a.poly([(222, 207), (238, 207), (226, 235)], (190, 230, 255))
    a.poly([(175, 250), (115, 345), (175, 330)], (230, 60, 65)); a.poly([(305, 250), (365, 345), (305, 330)], (230, 60, 65))
    a.poly([(175, 280), (140, 335), (175, 330)], (200, 40, 50)); a.poly([(305, 280), (340, 335), (305, 330)], (200, 40, 50))
    a.rect(205, 330, 275, 348, (120, 125, 150))
    a.poly([(205, 348), (275, 348), (240, 450)], (250, 160, 40)); a.poly([(220, 348), (260, 348), (240, 410)], (255, 225, 90))
    a.poly([(233, 348), (247, 348), (240, 380)], (255, 250, 200))
    return a

def kitten():
    a = Art("Kitten", "kitten", (255, 225, 180))
    a.facets((255, 225, 180), 5200, [(255, 225, 180), (255, 235, 200), (250, 212, 165)], seed=9)
    O, O2, O3 = (235, 140, 55), (250, 170, 85), (200, 105, 35)
    a.sym([(80, 80), (200, 170), (70, 250)], O3); a.sym([(105, 130), (170, 178), (98, 225)], (255, 165, 170))
    a.ell(240, 280, 175, 150, O)
    a.poly([(110, 175), (240, 150), (370, 175), (300, 215), (180, 215)], O2)
    for x in (200, 240, 280): a.poly([(x - 9, 160), (x + 9, 160), (x, 225)], O3)
    a.ell(240, 340, 82, 62, (255, 240, 215))
    a.sym([(118, 255), (150, 215), (190, 235), (185, 290), (140, 300)], (255, 255, 255))
    a.ell(180, 265, 32, 38, (255, 255, 255)); a.ell(300, 265, 32, 38, (255, 255, 255))
    a.ell(184, 270, 22, 28, (70, 160, 90)); a.ell(296, 270, 22, 28, (70, 160, 90))
    a.ell(184, 270, 10, 22, (30, 30, 40)); a.ell(296, 270, 10, 22, (30, 30, 40))
    a.ell(176, 258, 6, 6, (255, 255, 255)); a.ell(288, 258, 6, 6, (255, 255, 255))
    a.poly([(222, 318), (258, 318), (240, 340)], (235, 95, 125))
    a.rect(238, 340, 242, 360, (90, 55, 40))
    a.poly([(240, 358), (210, 378), (196, 366)], (90, 55, 40)); a.poly([(240, 358), (270, 378), (284, 366)], (90, 55, 40))
    a.poly([(240, 362), (212, 382), (240, 372), (268, 382)], (255, 240, 215))
    for dy in (0, 18):
        a.poly([(150, 335 + dy), (60, 322 + dy), (150, 341 + dy)], (255, 255, 255)); a.poly([(330, 335 + dy), (420, 322 + dy), (330, 341 + dy)], (255, 255, 255))
    a.poly([(130, 440), (190, 470), (130, 475), (100, 455)], O); a.poly([(350, 440), (290, 470), (350, 475), (380, 455)], O)
    return a

def butterfly():
    a = Art("Butterfly", "butterfly", (190, 230, 250))
    a.facets((190, 230, 250), 6000, [(190, 230, 250), (205, 238, 252), (175, 222, 245)], seed=11)
    a.rect(0, 400, 480, 480, (90, 185, 95)); a.facets((90, 185, 95), 4500, [(90, 185, 95), (110, 200, 110), (70, 165, 80)], seed=12)
    for x, c in ((70, (255, 110, 150)), (400, (255, 200, 60)), (150, 80)[:0] or (330, (255, 110, 150))):
        a.rect(x - 3, 390, x + 3, 430, (60, 150, 70)); 
    for x, c in ((70, (255, 110, 150)), (400, (255, 200, 60)), (330, (255, 110, 150))):
        for k in range(5):
            r = math.radians(k * 72); a.ell(x + math.cos(r) * 16, 385 + math.sin(r) * 16, 12, 12, c)
        a.ell(x, 385, 9, 9, (255, 235, 120) if c[0] == 255 and c[1] == 110 else (200, 120, 40))
    a.sym([(240, 235), (110, 90), (50, 170), (80, 255), (190, 280)], (110, 60, 190))
    a.sym([(238, 255), (190, 285), (110, 370), (150, 420), (225, 335)], (150, 90, 220))
    a.sym([(228, 235), (118, 105), (75, 170), (95, 240), (185, 268)], (240, 120, 180))
    a.sym([(232, 275), (185, 300), (130, 370), (155, 395), (215, 330)], (255, 175, 90))
    a.sym([(150, 140), (110, 175), (125, 215), (170, 205)], (255, 240, 150)); a.sym([(105, 160), (80, 190), (92, 224)], (255, 255, 255))
    a.sym([(145, 330), (130, 360), (150, 380), (175, 350)], (255, 255, 255))
    a.sym([(235, 215), (218, 120), (205, 100), (200, 108), (212, 215)], (60, 40, 50))
    a.ell(240, 300, 15, 85, (60, 40, 50)); a.ell(240, 215, 24, 24, (60, 40, 50))
    a.ell(232, 212, 5, 5, (255, 255, 255)); a.ell(248, 212, 5, 5, (255, 255, 255))
    a.ell(200, 104, 7, 7, (60, 40, 50)); a.ell(280, 104, 7, 7, (60, 40, 50))
    return a

def mountains():
    a = Art("Mountain Lake", "mountains", (255, 190, 130))
    for i, c in enumerate([(120, 150, 225), (160, 175, 235), (215, 190, 220), (250, 200, 170), (255, 215, 150)]): a.rect(0, i * 46, 480, i * 46 + 46, c)
    a.facets((120, 150, 225), 5500, [(120, 150, 225), (132, 162, 232)], seed=13)
    a.ell(350, 150, 44, 44, (255, 245, 190)); a.ell(350, 150, 30, 30, (255, 252, 225))
    a.poly([(0, 300), (95, 120), (170, 220), (225, 150), (330, 300)], (110, 120, 175)); a.poly([(95, 120), (170, 220), (130, 190), (110, 150)], (85, 95, 150))
    a.poly([(95, 120), (115, 160), (95, 150), (78, 165)], (255, 255, 255))
    a.poly([(170, 300), (300, 100), (420, 300)], (80, 95, 150)); a.poly([(300, 100), (420, 300), (330, 215), (310, 160)], (60, 70, 125))
    a.poly([(300, 100), (332, 160), (305, 148), (285, 168), (272, 150)], (255, 255, 255))
    a.poly([(330, 300), (430, 200), (480, 240), (480, 300)], (95, 110, 160))
    a.poly([(0, 285), (480, 285), (480, 300), (0, 300)], (35, 100, 80))
    a.rect(0, 300, 480, 480, (60, 150, 190))
    for i, c in enumerate([(75, 165, 205), (60, 150, 190), (48, 132, 175), (38, 115, 160)]): a.rect(0, 300 + i * 45, 480, 345 + i * 45, c)
    a.facets((38, 115, 160), 5000, [(38, 115, 160), (46, 126, 172)], seed=14)
    a.poly([(300, 305), (420, 305), (410, 330), (310, 330)], (255, 230, 150)); a.poly([(330, 340), (400, 340), (395, 355), (335, 355)], (250, 210, 140))
    for x, h in ((20, 120), (80, 160), (140, 110), (360, 140), (430, 170)):
        a.poly([(x, 290), (x + 28, 290 + h * 0 + 0)] + [(x, 290)], (30, 110, 70)) if False else None
        a.poly([(x - 24, 330), (x, 330 - h), (x + 24, 330)], (30, 110, 70)); a.poly([(x - 18, 330 - 38), (x, 330 - h + 22), (x + 18, 330 - 38)], (42, 132, 85))
        a.rect(x - 3, 330, x + 3, 345, (90, 60, 40))
    a.poly([(0, 410), (480, 395), (480, 480), (0, 480)], (30, 90, 70)); a.facets((30, 90, 70), 5000, [(30, 90, 70), (40, 105, 80)], seed=15)
    return a

def fish():
    a = Art("Goldfish", "fish", (70, 175, 225))
    a.facets((70, 175, 225), 5200, [(70, 175, 225), (90, 190, 235), (55, 155, 210)], seed=16)
    a.rect(0, 410, 480, 480, (240, 215, 150)); a.facets((240, 215, 150), 4200, [(240, 215, 150), (250, 228, 172)], seed=17)
    for x, h, c in ((50, 120, (45, 150, 85)), (90, 160, (60, 170, 95)), (410, 130, (45, 150, 85)), (445, 170, (60, 170, 95))):
        a.blob([(x - 8, 415), (x - 18, 415 - h * 0.5), (x + 2, 415 - h), (x + 12, 415 - h * 0.5), (x + 8, 415)], c)
    a.ell(120, 380, 22, 16, (230, 120, 130)); a.ell(380, 392, 26, 18, (200, 100, 120))
    O, O2, O3 = (255, 140, 40), (255, 175, 80), (225, 95, 25)
    a.blob([(335, 235), (440, 150), (460, 235), (440, 320)], O3); a.blob([(345, 235), (425, 175), (440, 235), (425, 295)], O)
    a.blob([(200, 135), (250, 70), (310, 105), (320, 165)], O3)
    a.blob([(175, 240), (240, 140), (330, 150), (385, 240), (330, 335), (240, 345)], O)
    a.blob([(215, 215), (255, 165), (320, 175), (345, 220), (300, 215), (255, 235)], O2)
    a.blob([(240, 320), (280, 345), (330, 395), (280, 372)], O3)
    a.poly(spline([(230, 285), (270, 255), (330, 262), (365, 235), (320, 305), (260, 320)], 8), O2)
    a.blob([(205, 175), (228, 195), (228, 300), (208, 335), (185, 255)], (230, 105, 35))
    a.ell(215, 225, 22, 22, (255, 255, 255)); a.ell(215, 225, 13, 13, (35, 30, 45)); a.ell(210, 220, 5, 5, (255, 255, 255))
    a.poly([(183, 255), (200, 262), (185, 268)], (180, 70, 20))
    for k, (x, y, r) in enumerate(((140, 190, 14), (118, 140, 9), (150, 110, 6), (420, 90, 12), (400, 50, 7))): a.ell(x, y, r, r, (210, 240, 255)); a.ell(x - r // 3, y - r // 3, max(2, r // 4), max(2, r // 4), (255, 255, 255))
    return a

BASE = [fox, owl, beach, rocket, kitten, butterfly, mountains, fish]

def preview(art, path):
    """Save the flat painting (before it becomes shapes) as a PNG so you can look at it."""
    im = Image.new("RGB", (W, W)); px = art.img.load(); out = im.load()
    for y in range(W):
        for x in range(W): out[x, y] = art.pal.colors[px[x, y]]
    im.save(path)

def load_extra(names=None):
    """Functions from tools/pics_*.py. Each file defines PICTURES = [fn, ...]; each fn returns an Art."""
    import importlib, glob, os
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    fns = []
    for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "pics_*.py"))):
        if names and os.path.basename(f)[:-3] not in names: continue
        fns += importlib.import_module(os.path.basename(f)[:-3]).PICTURES
    return fns

def build_all(fns, preview_dir=None):
    pics = []
    for fn in fns:
        art = fn()
        if preview_dir: preview(art, "%s/%s.png" % (preview_dir, art.id))
        pic = build(art)
        print(pic["name"], "regions:", len(pic["regions"]), "colours:", len(pic["palette"]), file=sys.stderr)
        pics.append(pic)
    return pics

if __name__ == "__main__":
    # python3 tools/make_pictures.py                      -> rebuild every picture into paint-by-number/pictures.json
    # python3 tools/make_pictures.py pics_a OUT.json DIR  -> build just one pics_*.py file, write OUT.json and DIR/<id>.png previews
    args = sys.argv[1:]
    if args:
        pics = build_all(load_extra([args[0]]), args[2] if len(args) > 2 else None)
        json.dump(pics, open(args[1], "w"), separators=(",", ":"))
    else:
        pics = build_all(BASE + load_extra())
        json.dump(pics, open("paint-by-number/pictures.json", "w"), separators=(",", ":"))
        print("wrote paint-by-number/pictures.json", len(pics), "pictures")

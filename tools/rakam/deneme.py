# uygulamanın çerçevesine benzer deneme resimleri: python -I deneme.py <kod> <rakam.npz> <çıktı> <sayı> <tohum> [zorluk]
import sys, json; sys.path.insert(0, sys.argv[1])
import numpy as np, cv2, uret as u
rak, cik, N, toh = sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); zor = float(sys.argv[6]) if len(sys.argv) > 6 else 1.
r = np.random.default_rng(toh); Y = u.Yazi(rak, u.dene_mi); PX = 48; W, H = round(PX * 9.2), round(PX * 2.4); T = []; f = open(cik + '.rgb', 'wb')
for k in range(N):
    v = round(float(r.uniform(300, 99000)), 3); G, bl, P, vg = u.serit(r, Y, v); s = r.uniform(.75, 1.5); I, p = u.bozma(r, G, bl, s, zor); Ps = P * s
    c = (p[0] + p[7]) / 2 if len(p) == 8 else p[0] + (p[6] - p[0]) * 3.5 / 6
    ol = PX / (Ps * r.uniform(.92, 1.1)); dx, dy = r.uniform(-.28, .28) * PX, r.uniform(-.2, .2) * PX
    M = np.float32([[ol, 0, W / 2 - c[0] * ol + dx], [0, ol, H / 2 - c[1] * ol + dy]]); J = cv2.warpAffine(I, M, (W, H), flags=cv2.INTER_AREA if ol < 1 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    f.write((np.clip(J, 0, 1) * 255).astype(np.uint8).tobytes()); T.append(dict(v=v, n=len(p)))
json.dump(dict(w=W, h=H, t=T), open(cik + '.json', 'w'))

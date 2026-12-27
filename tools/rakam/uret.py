# Sayaç rakamı görüntüsü üretir. Her örnek 32x24 piksel; rakam yüksekliği yaklaşık 20 piksel.
import numpy as np, cv2
cv2.setNumThreads(1)
HD = 40            # üretim ölçeğinde rakam yüksekliği
EH, EW = 32, 24    # örnek boyu
HAYIR = 10         # "burada rakam yok" sınıfı

class Yazi:
    def __init__(s, dosya, sec):
        z = np.load(dosya); s.ad = [str(a) for a in z['ad']]
        i = [k for k, a in enumerate(s.ad) if sec(a.split('-latin')[0])]; s.M = z['M'][i]; s.ad = [s.ad[k] for k in i]
    def rakam(s, r):
        """rastgele bir yazı tipinden 10 rakam: float maske listesi, yükseklik ~HD"""
        m = s.M[r.integers(len(s.M))]; kx = HD / 96 * r.uniform(.82, 1.18); ky = HD / 96
        kal = r.uniform(.28, .72) if r.random() < .6 else None; L = []
        for c in range(10):
            a = m[c].astype(np.float32) / 255
            if kal is not None: a = np.clip((cv2.GaussianBlur(a, (0, 0), 3.2) - kal) * 6 + .5, 0, 1)
            L.append(cv2.resize(a, (max(8, int(96 * kx)), int(192 * ky)), interpolation=cv2.INTER_AREA))
        return L

def renk(r, a, b, oyn=.06): v = r.uniform(a, b); return np.clip(np.array([v, v, v]) + r.uniform(-oyn, oyn, 3), 0, 1)
def kirmizi(r): k = r.uniform(.35, .95); return np.array([k, k * r.uniform(.02, .3), k * r.uniform(.02, .3)])

def yazi_koy(G, t, yer, tip, bo, c, kal):
    m = np.zeros(G.shape[:2], np.uint8); cv2.putText(m, t, yer, tip, bo, 255, kal, cv2.LINE_AA); a = (m.astype(np.float32) / 255)[..., None]; G[:] = G * (1 - a) + np.asarray(c, np.float32) * a

def tekerlek(v, n=8):
    """değer -> tekerleklerin yeri: her tekerlek ancak sağındaki 9'dan 0'a dönerken döner"""
    y = [0.] * n; q = v * 10 ** (n - 5); y[-1] = q % 10
    for i in range(n - 2, -1, -1): y[i] = int(q / 10 ** (n - 1 - i)) % 10 + max(0., y[i + 1] - 9)
    return [(int(a) % 10, a % 1) if a % 1 < .5 else (int(a + 1) % 10, a % 1 - 1) for a in y]

def serit(r, Y, deger=None):
    """bir sayaç göstergesi çizer: (görüntü HxWx3 0..1, [(x, y, rakam, kayma)])"""
    P = HD * r.uniform(.74, 1.7); n = 8 if r.random() < .82 else 7; kr = {8: 3, 7: 2}[n]
    if r.random() < .05: kr = 0
    pw = P * r.uniform(.72, .99); ph = HD * r.uniform(1.12, 2.1); wp = max(HD * r.uniform(1.22, 2.1), HD * 1.15)
    vg = 0 if r.random() < .5 else P * r.uniform(.04, .45)
    kx, ky = int(P * 1.6), int(HD * 1.25)
    W, H = int(n * P + vg + 2 * kx), int(ph + 2 * ky)
    acik = r.random() < .12
    tab = r.random(); zem = renk(r, .02, .2) if tab < .42 else renk(r, .3, .65, .1) if tab < .7 else renk(r, .7, 1, .1) if tab < .95 else kirmizi(r)
    G = np.ones((H, W, 3), np.float32) * zem.astype(np.float32)
    # çevredeki yazılar: küçük, sayaç rakamına benzemez
    for _ in range(r.integers(0, 6)):
        t = ''.join(r.choice(list('ABCDEFGHKLMNPRSTUVYZmbark/.:-'), r.integers(2, 12))); bo = r.uniform(.25, .7)
        y = int(r.choice([r.uniform(4, ky * .75), H - r.uniform(4, ky * .6)])); yazi_koy(G, t, (int(r.uniform(-20, W * .8)), y), int(r.choice([0, 2, 3])), bo, renk(r, .6, 1) if zem.mean() < .5 else renk(r, 0, .3), int(r.integers(1, 3)))
    if r.random() < .12:  # barkod
        x = int(r.uniform(0, W * .6)); y = int(r.choice([0, H - ky * .5]))
        for k in range(30): cv2.rectangle(G, (x + k * 5, y), (x + k * 5 + int(r.integers(1, 4)), y + int(ky * .5)), (0.05, .05, .05), -1)
    y0 = (H - ph) / 2; R = Y.rakam(r); bilgi = []
    kap = r.random()
    if kap < .5:  # göstergenin çevresinde tek koyu ya da açık çerçeve
        p = P * r.uniform(.05, .3); c = renk(r, 0, .3) if r.random() < .75 else renk(r, .5, .95)
        cv2.rectangle(G, (int(kx - p), int(y0 - p)), (int(W - kx + p), int(y0 + ph + p)), [float(v) for v in c], -1)
    kset = kirmizi(r); kb = r.random(); akz, akr = renk(r, .68, 1, .08), renk(r, 0, .22)
    dkz, dkr = renk(r, .01, .2, .04), renk(r, .6, 1, .08); k1 = r.uniform(0, .75); yon = 1 if r.random() < .7 else -1
    if deger is not None: tek = tekerlek(deger, n)
    for i in range(n):
        kd = i >= n - kr; x = kx + i * P + (vg if i >= 5 else 0); xc = x + P / 2
        d = int(r.integers(10)) if deger is None else tek[i][0]; z = r.random()
        o = r.normal(0, .035) if z < .66 else r.uniform(-.5, .5) if z < .84 else r.uniform(-.25, .25)
        if deger is not None: o = yon * tek[i][1] + r.normal(0, .025)
        zc, rc = (akz, akr) if acik else (dkz, dkr)
        if kd:
            if kb < .72: zc, rc = kset, dkr
            elif kb < .84: zc, rc = zc, np.clip(kset * 1.1, 0, 1)
        ph2 = int(ph); pw2 = int(pw); T = np.ones((ph2, pw2, 3), np.float32) * zc.astype(np.float32)
        for k in (-1, 0, 1):
            g = R[(d + k) % 10]; gy = ph / 2 + yon * k * wp - o * wp * 1.0 - g.shape[0] / 2; gx = pw / 2 - g.shape[1] / 2 + r.normal(0, .6)
            M = np.float32([[1, 0, gx], [0, 1, gy]]); a = cv2.warpAffine(g, M, (pw2, ph2))[..., None]
            T = T * (1 - a) + rc.astype(np.float32) * a
        yy = (np.arange(ph2) - ph2 / 2) / (ph2 / 2); T *= (1 - k1 * np.abs(yy) ** 2.2)[:, None, None].astype(np.float32)
        if r.random() < .5: T[:max(1, int(ph2 * r.uniform(.02, .12)))] *= r.uniform(.2, .8)   # pencerenin üst gölgesi
        X, Yq = int(round(xc - pw / 2)), int(round(y0)); X2 = min(W, X + pw2); G[Yq:Yq + ph2, X:X2] = T[:G[Yq:Yq + ph2].shape[0], :X2 - X]
        bilgi.append((X + pw2 / 2, Yq + ph2 / 2, d, o, yon))
        if r.random() < .3: cv2.line(G, (X, Yq), (X, Yq + ph2), [float(v) for v in renk(r, 0, .9)], 1)
    if vg > 6 and r.random() < .7:  # virgül
        cx = int(kx + 5 * P + vg / 2); cv2.circle(G, (cx, int(y0 + ph - 5)), int(r.integers(2, 5)), [float(v) for v in (renk(r, .7, 1) if zem.mean() < .5 else renk(r, 0, .2))], -1)
    if r.random() < .6: yazi_koy(G, 'm3', (int(W - kx + P * .25), int(H / 2 + 8)), 0, r.uniform(.6, 1.1), renk(r, .7, 1) if zem.mean() < .5 else renk(r, 0, .2), 2)
    return G, bilgi, P, vg

def bozma(r, G, bilgi, olcek, zor=1.0):
    """bakış açısı, ışık, parlama, bulanıklık, gürültü; çıktı ölçeğinde görüntü ve merkezler"""
    H, W = G.shape[:2]; s = olcek; aci = np.deg2rad(r.normal(0, 2.4 * zor)); c, q = np.cos(aci) * s, np.sin(aci) * s
    OW, OH = int(W * s) + 8, int(H * s) + 8
    A = np.array([[c, -q, OW / 2 - c * W / 2 + q * H / 2], [q, c, OH / 2 - q * W / 2 - c * H / 2], [0, 0, 1]])
    pr = np.eye(3); pr[2, 0] = r.normal(0, .09 * zor) / OW; pr[2, 1] = r.normal(0, .12 * zor) / OW; T0 = np.array([[1, 0, -OW / 2], [0, 1, -OH / 2], [0, 0, 1.]]); T1 = np.array([[1, r.normal(0, .05 * zor), OW / 2], [0, 1, OH / 2], [0, 0, 1.]])
    M = T1 @ pr @ T0 @ A
    if s < .8: G = cv2.GaussianBlur(G, (0, 0), .42 / s)
    I = cv2.warpPerspective(G, M, (OW, OH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    p = cv2.perspectiveTransform(np.float32([[b[0], b[1]] for b in bilgi])[None], M)[0]
    yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float32); xx = xx / OW - .5; yy = yy / OH - .5
    I = I * (r.uniform(.35, 1.15) * (1 + r.normal(0, .5) * xx + r.normal(0, .35) * yy))[..., None]
    if r.random() < .3: I = I * np.where((xx * np.cos(t := r.uniform(0, 6.28)) + yy * np.sin(t)) > r.uniform(-.3, .3), 1, r.uniform(.35, .8))[..., None]   # gölge kenarı
    for _ in range(int(r.choice([0, 0, 1, 1, 2]))):  # parlama
        ex, ey, sx, sy = r.uniform(-.5, .5), r.uniform(-.5, .5), r.uniform(.02, .25), r.uniform(.05, .6); I = I + (r.uniform(.08, .75) * np.exp(-((xx - ex) / sx) ** 2 - ((yy - ey) / sy) ** 2))[..., None]
    for _ in range(int(r.integers(0, 4)) if r.random() < .25 else 0):  # camdaki çizik ve toz
        a, b = (r.uniform(0, OW), r.uniform(0, OH)), (r.uniform(0, OW), r.uniform(0, OH)); m = np.zeros((OH, OW), np.uint8); cv2.line(m, (int(a[0]), int(a[1])), (int(b[0]), int(b[1])), 255, 1, cv2.LINE_AA) if r.random() < .6 else cv2.circle(m, (int(a[0]), int(a[1])), int(r.integers(1, 4)), 255, -1); m = (m.astype(np.float32) / 255 * r.uniform(.15, .7))[..., None]; I = I * (1 - m) + m * r.uniform(.1, 1)
    if r.random() < .15: ey, w = r.uniform(-.4, .4), r.uniform(.02, .1); I = I + (r.uniform(.1, .5) * np.exp(-((yy - ey - xx * r.normal(0, .3)) / w) ** 2))[..., None]
    I = I + r.uniform(0, .28) * (r.random() < .5); I = I * r.uniform(.8, 1.15, 3); I = np.clip(I, 0, 1) ** r.uniform(.65, 1.5)
    b = r.uniform(0, 1.35) * zor
    if b > .25: I = cv2.GaussianBlur(I.astype(np.float32), (0, 0), b)
    if r.random() < .22 * zor:
        n = int(r.integers(2, 6)); k = np.zeros((n, n), np.float32); cv2.line(k, (0, int(r.integers(n))), (n - 1, int(r.integers(n))), 1, 1); I = cv2.filter2D(I.astype(np.float32), -1, k / k.sum())
    I = I + r.normal(0, 1, I.shape) * r.uniform(0, .055) * zor; I = np.clip(I, 0, 1)
    if r.random() < .45:
        ok, e = cv2.imencode('.jpg', (I[..., ::-1] * 255).astype(np.uint8), [1, int(r.integers(30, 95))]); I = cv2.imdecode(e, 1)[..., ::-1].astype(np.float32) / 255
    return I.astype(np.float32), p

def yerel(g):
    """yerel karşıtlık düzeltmesi: uygulamadaki aynı işlem (kutu 32x24)"""
    m = cv2.boxFilter(g, cv2.CV_32F, (EW + 1, EH + 1), borderType=cv2.BORDER_REPLICATE); k = cv2.boxFilter(g * g, cv2.CV_32F, (EW + 1, EH + 1), borderType=cv2.BORDER_REPLICATE)
    return np.clip((g - m) / np.sqrt(np.maximum(k - m * m, 0) + 4e-4), -3, 3)
def gri(I): return (I @ np.array([.15, .6, .25], np.float32)).astype(np.float32)

def ornekler(r, Y):
    G, bl, P, vg = serit(r, Y, float(r.uniform(0, 1e5)) if r.random() < .4 else None); s = .5 * r.uniform(.84, 1.19); I, p = bozma(r, G, bl, s); N = yerel(gri(I)); Ps = P * s; X, T = [], []
    pad = 20; N = np.pad(N, pad, mode='edge')
    def al(x, y, t):
        x0, y0 = int(round(x - EW / 2)) + pad, int(round(y - EH / 2)) + pad
        if x0 < 0 or y0 < 0 or x0 + EW > N.shape[1] or y0 + EH > N.shape[0]: return
        X.append(N[y0:y0 + EH, x0:x0 + EW]); T.append(t)
    for (x, y), (_, _, d, o, yon) in zip(p, bl):
        t = np.zeros(11, np.float32); a = abs(o); q = min(1, .5 + (.5 - a) * 5); t[d] = q
        if q < 1: t[(d + (1 if o * yon > 0 else -1)) % 10] = 1 - q
        al(x + r.uniform(-2.6, 2.6), y + r.uniform(-2.6, 2.6), t)
    h = np.zeros(11, np.float32); h[HAYIR] = 1
    for _ in range(2):  # iki rakamın arası
        i = int(r.integers(len(p) - 1)); u = r.uniform(.42, .58); al(p[i][0] * (1 - u) + p[i + 1][0] * u, p[i][1] + r.uniform(-3, 3), h)
    al(p[0][0] - Ps * r.uniform(.55, 1.3), p[0][1] + r.uniform(-4, 4), h); al(p[-1][0] + Ps * r.uniform(.55, 1.3), p[-1][1] + r.uniform(-4, 4), h)
    i = int(r.integers(len(p))); al(p[i][0] + r.uniform(-3, 3), p[i][1] + r.choice([-1, 1]) * r.uniform(9.5, 22), h)
    al(r.uniform(0, I.shape[1]), r.choice([-4., I.shape[0] + 4.]), h)
    return X, T

DENE = {'arimo', 'routed-gothic', 'roboto-condensed', 'overpass', 'pt-sans-narrow', 'varela-round', 'hind', 'ibm-plex-sans-condensed', 'saira-semi-condensed', 'tuffy'}   # eğitimde görülmeyen aileler
YOK = {'dosis', 'mohave'}   # sıfırı çizgili
egit_mi = lambda a: a not in DENE and a not in YOK
dene_mi = lambda a: a in DENE

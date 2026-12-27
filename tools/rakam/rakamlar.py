# yazı tiplerinden 0-9 maskeleri çıkarır: python -I rakamlar.py <font dizini> <çıktı.npz>
import sys, os, glob, io
import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageFont, ImageDraw
kok, cik = sys.argv[1:3]
H = 96
ad, M = [], []
for f in sorted(glob.glob(kok + '/a/*/package/files/*.woff2')):
    try:
        t = TTFont(f); t.flavor = None; b = io.BytesIO(); t.save(b); d = b.getvalue()
        # rakam yüksekliği H piksel olacak boyu bul
        F = ImageFont.truetype(io.BytesIO(d), 200); x = F.getbbox('0'); s = 200 * H / (x[3] - x[1])
        F = ImageFont.truetype(io.BytesIO(d), int(round(s)))
        k = []
        for c in '0123456789':
            im = Image.new('L', (H * 2, H * 2), 0); dr = ImageDraw.Draw(im); x = F.getbbox('0')
            w = F.getbbox(c); dr.text((H - (w[0] + w[2]) / 2, H / 2 - x[1]), c, fill=255, font=F); k.append(np.asarray(im)[:, H // 2:H // 2 + H])
        M.append(np.stack(k)); ad.append(os.path.basename(f)[:-len('.woff2')])
    except Exception as e:
        print('atlandı', os.path.basename(f), type(e).__name__, e)
M = np.stack(M); np.savez_compressed(cik, M=M, ad=np.array(ad)); print(M.shape, len(set(a.rsplit('-latin', 1)[0] for a in ad)), 'aile')

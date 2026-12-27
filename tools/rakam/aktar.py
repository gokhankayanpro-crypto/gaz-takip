# ağı uygulamanın dosyasına çevirir (8 bit, kanal başına ölçek): python -I aktar.py <ag.npz> <oku-ag.js>
import sys, json, base64, numpy as np
z = np.load(sys.argv[1]); w = b''; t, s, b = [], {}, {}
for k in 'abcd':
    a = z[k]; n = a.shape[-1]; o = np.maximum(np.abs(a).reshape(-1, n).max(0), 1e-6) / 127; q = np.clip(np.round(a / o), -127, 127).astype(np.int8); w += q.tobytes(); t.append([k, a.size, n]); s[k] = [float('%.4g' % v) for v in o]; b[k + '0'] = [float('%.4g' % v) for v in z[k + '0']]
m = dict(k=[z['a'].shape[-1], z['b'].shape[-1], z['c'].shape[-1]], t=t, s=s, b=b, w=base64.b64encode(w).decode())
j = "/* oku.js'in ağırlıkları; tools/rakam/aktar.py üretir, elle değiştirme */\n(typeof Oku === 'undefined' ? require('./oku.js') : Oku).kur(" + json.dumps(m, separators=(',', ':')) + ");\n"
open(sys.argv[2], 'w', encoding='utf-8').write(j); print(len(j), 'bayt')

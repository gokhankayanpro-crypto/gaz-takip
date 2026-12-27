# küçük evrişim ağı: python -I egit.py <veri> <deneme verisi> <çıktı.npz> <tur sayısı> <k1,k2,k3>
import sys, time, numpy as np, jax, jax.numpy as jnp
from jax import lax
vx, dx, cik, tur, ks = sys.argv[1:6]; tur = int(tur); k1, k2, k3 = [int(v) for v in ks.split(',')]
X = np.load(vx + '_x.npy'); T = np.load(vx + '_t.npy'); DX = np.load(dx + '_x.npy'); DT = np.load(dx + '_t.npy')
r = np.random.default_rng(0)
def bas(*s): f = np.prod(s[:-1]); return jnp.asarray(r.normal(0, np.sqrt(2 / f), s), jnp.float32)
P = dict(a=bas(5, 5, 1, k1), a0=jnp.zeros(k1), b=bas(3, 3, k1, k2), b0=jnp.zeros(k2), c=bas(6, 4, k2, k3), c0=jnp.zeros(k3), d=bas(k3, 11) * .5, d0=jnp.zeros(11))
kon = lambda x, w: lax.conv_general_dilated(x, w, (1, 1), 'VALID', dimension_numbers=('NHWC', 'HWIO', 'NHWC'))
hav = lambda x: lax.reduce_window(x, -jnp.inf, lax.max, (1, 2, 2, 1), (1, 2, 2, 1), 'VALID')
def ag(P, x, an=None):
    x = hav(jax.nn.relu(kon(x, P['a']) + P['a0'])); x = hav(jax.nn.relu(kon(x, P['b']) + P['b0'])); x = jax.nn.relu(kon(x, P['c']) + P['c0'])[:, 0, 0]
    if an is not None: x = x * jax.random.bernoulli(an, .8, x.shape) / .8
    return x @ P['d'] + P['d0']
def kayip(P, x, t, an): l = jax.nn.log_softmax(ag(P, x, an)); t = t * .97 + .03 / 11; return -(t * l).sum(1).mean()
@jax.jit
def adim(P, m, v, n, x, t, lr, an):
    g = jax.grad(kayip)(P, x, t, an); m = jax.tree.map(lambda a, b: .9 * a + .1 * b, m, g); v = jax.tree.map(lambda a, b: .999 * a + .001 * b * b, v, g)
    return jax.tree.map(lambda p, a, b: p - lr * (a / (1 - .9 ** n) / (jnp.sqrt(b / (1 - .999 ** n)) + 1e-8) + 1e-4 * p), P, m, v), m, v
tah = jax.jit(ag)
def dene(P):
    L = np.concatenate([np.asarray(tah(P, jnp.asarray(DX[i:i + 4000, ..., None], jnp.float32) / 42)) for i in range(0, len(DX), 4000)]); net = DT.max(1) >= 90; y = DT.argmax(1); q = L.argmax(1); rk = net & (y < 10); ha = y == 10
    return 'rakam %.2f%%  boş %.2f%%  boşu rakam sanma %.2f%%' % (100 * (q == y)[rk].mean(), 100 * (q == y)[ha].mean(), 100 * (q != 10)[ha].mean())
m = jax.tree.map(jnp.zeros_like, P); v = jax.tree.map(jnp.zeros_like, P); B = 512; n = 0; S = tur * (len(X) // B); t0 = time.time(); an = jax.random.PRNGKey(0)
print('parametre', sum(a.size for a in jax.tree.leaves(P)), 'örnek', len(X), flush=True)
for e in range(tur):
    sr = r.permutation(len(X))
    for i in range(0, len(X) - B + 1, B):
        j = np.sort(sr[i:i + B]); n += 1; lr = 2e-3 * min(1, n / 400) * .5 * (1 + np.cos(np.pi * n / S)) + 1e-5; an, a2 = jax.random.split(an)
        P, m, v = adim(P, m, v, n, jnp.asarray(X[j][..., None], jnp.float32) / 42, jnp.asarray(T[j], jnp.float32) / 100, lr, a2)
    print(e + 1, round(time.time() - t0), 'sn', dene(P), flush=True)
    np.savez(cik, **{k: np.asarray(a) for k, a in P.items()})

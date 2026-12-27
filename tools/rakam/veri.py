# eğitim ve deneme örnekleri: python -I veri.py <kod> <rakam.npz> <çıktı> <şerit sayısı> <egit|dene> <tohum>
import sys; sys.path.insert(0, sys.argv[1])
import numpy as np, multiprocessing as mp, uret as u
kod, rak, cik, N, tur, toh = sys.argv[1:7]; N = int(N)
def is_(a):
    t, n = a; r = np.random.default_rng(t); Y = u.Yazi(rak, u.egit_mi if tur == 'egit' else u.dene_mi); X, T = [], []
    for _ in range(n):
        x, t2 = u.ornekler(r, Y); X += x; T += t2
    return (np.stack(X) * 42).round().astype(np.int8), (np.stack(T) * 100).round().astype(np.uint8)
if __name__ == '__main__':
    par = 400; L = [(int(toh) * 100003 + i, par) for i in range(-(-N // par))]
    with mp.Pool(4) as p: o = p.map(is_, L, 1)
    X = np.concatenate([a for a, _ in o]); T = np.concatenate([b for _, b in o]); i = np.random.default_rng(1).permutation(len(X)); np.save(cik + '_x.npy', X[i]); np.save(cik + '_t.npy', T[i]); print(cik, X.shape, T.sum(0) / T.sum())

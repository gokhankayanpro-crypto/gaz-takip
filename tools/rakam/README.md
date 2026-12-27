# Rakam okuyucunun eğitimi

`oku.js` sayacın rakamlarını telefonda okur; ağırlıkları `oku-ag.js` dosyasındadır. Bu klasör o dosyayı üretir. Gerçek sayaç fotoğrafı kullanılmadı: gösterge resimleri açık lisanslı yazı tiplerinden çizilir, üstüne eğim, gölge, parlama, bulanıklık ve gürültü eklenir. Deneme resimlerinde eğitimde hiç görülmeyen yazı tipi aileleri kullanılır.

    python3 -m venv ortam && ortam/bin/pip install jax numpy opencv-python-headless pillow fonttools brotli
    # font/a/<ad>/package/files altına npm'deki @fontsource paketlerinin latin dosyaları konur (adlar: rakamlar.py çıktısı)
    ortam/bin/python rakamlar.py font rakam.npz
    ortam/bin/python veri.py . rakam.npz egit 90000 egit 77
    ortam/bin/python veri.py . rakam.npz dene 3200 dene 7
    ortam/bin/python egit.py egit dene ag.npz 8 12,24,64
    ortam/bin/python aktar.py ag.npz ../../oku-ag.js
    ortam/bin/python deneme.py . rakam.npz deneme1 240 11        # uygulamadaki çerçeveye benzer 240 resim
    node dene.cjs ../.. "$PWD/deneme1"                            # bütün okuyucunun doğruluğu

Gerçek sayaç fotoğraflarıyla okuma hatası çıkarsa: hatalı resmin özelliğini (yazı tipi, parlama, açı) `uret.py` içindeki `serit` ya da `bozma` işlevine ekle, yeniden eğit, `sw.js` içindeki sürümü artır.

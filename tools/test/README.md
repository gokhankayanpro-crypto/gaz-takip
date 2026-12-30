# Testler

Uygulamayı gerçek bir tarayıcıda (Playwright, Chromium) sabit saat, sabit hava durumu ve örnek okumalarla açar; ekranda yazan rakamları ve özellikleri kontrol eder. Hava durumu isteği engellenir, servis çalışanı (offline.js dışında) kapalıdır.

    NODE_PATH=$(npm root -g) node tools/test/harness.js . /tmp/sonuc.json [ekran-klasoru]   # rakamları kaydeder; eski ve yeni sürümü karşılaştırmak için ikisinde de çalıştır
    NODE_PATH=$(npm root -g) node tools/test/features.js . /tmp/ekranlar                    # yenilikler, duyuru, fatura penceresi, kısayol, kurulum, dar ekran
    NODE_PATH=$(npm root -g) node tools/test/review_tests.js .                              # fatura kontrolü ve veri değişikliği senaryoları
    NODE_PATH=$(npm root -g) node tools/test/foto.js . [ekran-klasoru]                     # taklit kamerayla ve fotoğraftan okuma, Ayarlar satırları, Ay Sonu yedeği
    NODE_PATH=$(npm root -g) node tools/test/offline.js .                                   # çevrimdışı açılış ve kısayol
    NODE_PATH=$(npm root -g) node tools/test/install.js .                                   # ana ekrana ekleme metni ve düğmesi (bayrak, beforeinstallprompt, simgeden açılış, iPhone)
    NODE_PATH=$(npm root -g) node tools/test/kullanislilik.js .                             # (uzun sürer; ONLY=A,B ile bölümleri ayrı ayrı çalıştırılabilir) fatura adımı, yedek hatırlatması, evde olmayacağım günler, hedef seçimi, büyük yazı (360 px taşma)
    NODE_PATH=$(npm root -g) node tools/test/gorunum.js . [ekran-klasoru]                  # 3B ve Sade görünüm, renk seçimi, okuma serisi, kutlama, Ödeme Takibi bağlantısı, her görünümde 360 px
    NODE_PATH=$(npm root -g) node tools/test/sayaclar.js . [ekran-klasoru]                 # birden fazla sayaç, geçiş, yedek ve geri yükleme, limit yüzdesi, okuma kapsamı, 360 px
    NODE_PATH=$(npm root -g) node tools/test/pencere.js .                                   # aynı anda iki pencere (ana ekran ve tarayıcı), öbür pencerede sayaç değiştirme ve silme, dolu telefon
    NODE_PATH=$(npm root -g) node tools/test/ozet.js .                                      # Ay Sonu ekranına yazılan özet: rakamlar ekrandakiyle aynı mı, görünmeden açılınca başka bir şey yazıyor mu
    NODE_PATH=$(npm root -g) node tools/test/store_screens.js . screenshots                 # mağaza ekran görüntüleri (824x1830)
    python3 tools/test/izleme_test.py                                                      # izleme betiğinin BOTAŞ bölümü (internet istemez)

Beklenen rakamlar 10 Aralık 2026 tarihli veri/tarife.json'a göre yazıldı (Denizli farkı 3,2083; BOTAŞ 10,625 / 18 TL). Veri değiştiyse testleri o günkü dosyanın bir kopyasıyla çalıştır ya da beklenen rakamları güncelle.

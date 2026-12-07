# Gaz Takip

Doğalgaz sayacını her akşam okuyup kademe limitini aşmamak için küçük bir telefon uygulaması.

**Uygulama:** https://gokhankayanpro-crypto.github.io/gaz-takip/

## Ne yapar?

- Bir sonraki okumada sayacın en fazla kaç olabileceğini söyler.
- 81 ilin BOTAŞ kademe limitlerini içerir. Kasım ve Aralık değerleri 30 Ekim 2026 güncellemesinden alındı.
- Planı hava durumuna göre dağıtır: soğuk günlere daha çok, ılık günlere daha az pay ayırır.
- Tahmini faturayı, limit aşılırsa gelecek ek tutarı ve haftalık özeti gösterir.
- Termostat tipine göre görevler sunar: akıllı, normal ya da termostatsız ev.

## Veriler nasıl güncel kalıyor?

- **Kademe limitleri ve BOTAŞ fiyatı** `veri/tarife.json` dosyasındadır. Uygulama bu dosyayı her açılışta okur. Dosya her gün BOTAŞ'ın resmi duyurularıyla karşılaştırılır; yöntem `tools/GUNCELLEME.md` dosyasında anlatılıyor. Yeni bir zam ya da limit tablosu çıkınca dosya güncellenir ve herkesin uygulaması yeni değerlere kendiliğinden geçer.
- **İline özel fiyat farkı** (dağıtım şirketinin sistem kullanım bedeli ve ÖTV) her kullanıcının kendi faturasından hesaplanır. Tutarı yazılı ilk fatura girilene kadar tahmini değer kullanılır.
- **Hava durumu** her telefonda Open-Meteo'dan 3 saatte bir çekilir.
- Veri dosyası 35 günden uzun süre kontrol edilmezse uygulama kullanıcıyı uyarır.

## Kurulum

1. Linki telefonda Chrome ya da Safari ile aç.
2. Android'de menüden **Ana ekrana ekle** ya da **Uygulamayı yükle**'yi seç. iPhone'da **Paylaş → Ana Ekrana Ekle**'yi seç.
3. İlk açılışta ilini, termostat durumunu ve son faturadaki okuma tarihi ile son endeksi gir.

## Gizlilik

Okumalar yalnızca telefonun tarayıcı deposunda saklanır, hiçbir sunucuya gönderilmez. Uygulama internete yalnızca hava tahmini için bağlanır. Telefon değiştirirken Ayarlar › Yedek bölümünden yedek al.

## Kaynaklar

- Kademe limitleri: BOTAŞ, *Kademeli fiyat uygulamasına esas aylık tüketim limitleri*. Ocak–Ekim değerleri Nisan 2026 tablosundan, Kasım–Aralık değerleri 30 Ekim 2026 güncellemesinden alındı.
- Fiyat: BOTAŞ Doğal Gaz Toptan Satış Fiyat Tarifesi, konut. 4 Nisan 2026'dan beri Kademe-1 10,625, Kademe-2 18 TL/Sm³ (KDV ve ÖTV hariç).
- Hava verisi: [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0. Denizli aylık normalleri MGM'den alındı.
- Yazı tipi: Barlow, SIL Open Font License 1.1 (`fonts/OFL.txt`).

Hesaplar bilgi amaçlıdır; faturadaki tutar dağıtım şirketinin okumasına ve o ayki birim fiyata göre değişebilir.

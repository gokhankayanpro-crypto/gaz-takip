# Gaz Takip

Doğalgaz sayacını her akşam okuyup kademe limitini aşmamak için küçük bir telefon uygulaması.

**Uygulama:** https://gokhankayanpro-crypto.github.io/gaz-takip/

## Ne yapar?

- Bir sonraki okumada sayacın en fazla kaç olabileceğini söyler.
- 81 ilin BOTAŞ kademe limitlerini içerir. Kasım ve Aralık değerleri 30 Ekim 2026 güncellemesinden alındı.
- Planı hava durumuna göre dağıtır: soğuk günlere daha çok, ılık günlere daha az pay ayırır.
- Tahmini faturayı, limit aşılırsa gelecek ek tutarı ve haftalık özeti gösterir.
- İl seçme listesinde 81 ilin bugünkü 1 m³ doğalgaz fiyatını (KDV dahil, 1. ve 2. kademe) gösterir; iller arasındaki farkı görebilirsin.
- Şehit yakını ve gazi abonelerin kademesiz, indirimli tarifesini destekler (Ayarlar › Tarifen).
- Faturadaki kademe satırları (Kademe 1 ve Kademe 2, Sm³) girilirse sayaçtaki m³'ü Sm³'e çevirme oranını son faturadan öğrenir. Eski faturalar Geçmiş'ten eklenip düzeltilebilir; fatura formunda örnek bir fatura çizimiyle "Faturada nerede yazar?" yardımı var.
- **Faturam doğru mu?** Fatura girerken tutarı ya da kademe satırlarını yazarsan faturanın doğru kademeden kesilip kesilmediğini kontrol eder. Kesin kontrol faturadaki kademe satırlarıyla yapılır: 2. kademe satırı uygulamanın hesabından fazlaysa ana ekranda uyarır. Yalnızca tutar yazılmışsa ve kademe tutardan anlaşılamıyorsa satırları ister; tutar ile satırlar tutmuyorsa ya da kademe belirsizse o faturadan fiyat öğrenmez.
- BOTAŞ'ın henüz açıklamadığı ayların (ör. Ocak) limitini "henüz açıklanmadı" diye belirtir. Yeni BOTAŞ fiyatı, dönemine giren ayların yeni limitleri ya da ilinin yeni tarifesi gelince ana ekranda ne değiştiğini yazar.
- Android'de ana ekrandaki simgeye basılı tutunca "Sayacı oku" ve "Fatura geldi" kısayolları çıkar.
- Her giriş kutusunun altında neyin faturanın ya da sayacın neresinde yazdığı ve neden sorulduğu anlatılır; kartlardaki "Bu rakam ne demek?" ve "Limit nasıl işliyor?" bölümleri rakamları açıklar.
- Termostat tipine göre görevler sunar: akıllı, normal ya da termostatsız ev.

## Veriler nasıl güncel kalıyor?

- **Kademe limitleri ve BOTAŞ fiyatı** `veri/tarife.json` dosyasındadır. Uygulama bu dosyayı her açılışta okur. Dosya her gün BOTAŞ'ın resmi duyurularıyla karşılaştırılır; yöntem `tools/GUNCELLEME.md` dosyasında anlatılıyor. Yeni bir zam ya da limit tablosu çıkınca dosya güncellenir ve herkesin uygulaması yeni değerlere kendiliğinden geçer.
- **İl fiyatları:** Her ilin farkı (dağıtım şirketinin sistem kullanım bedeli ve ÖTV) o ildeki dağıtım şirketinin yayımladığı birim fiyattan hesaplanır ve aynı dosyada durur. BOTAŞ zam yapınca il fiyatları kendiliğinden güncellenir. EPDK dağıtım bedellerini her ay biraz artırdığı için iller her gün 10'ar 10'ar, bir önceki günün kaldığı yerden devam edilerek yeniden kontrol edilir; ikinci bir kaynakla doğrulanamayan ilin yanında "teyit bekliyor" yazar. Tutarı yazılı bir fatura girersen uygulama farkı senin faturandan hesaplar.
- **Hava durumu** her telefonda Open-Meteo'dan 3 saatte bir çekilir.
- Veri dosyası 35 günden uzun süre kontrol edilmezse uygulama kullanıcıyı uyarır.

## Kurulum

1. Linki telefonda Chrome ya da Safari ile aç.
2. Android'de menüden **Ana ekrana ekle** ya da **Uygulamayı yükle**'yi seç. iPhone'da **Paylaş → Ana Ekrana Ekle**'yi seç.
3. İlk açılışta ilini, termostat durumunu ve son faturadaki okuma tarihi ile son endeksi gir.

## Gizlilik

Okumalar yalnızca telefonun tarayıcı deposunda saklanır, hiçbir sunucuya gönderilmez. Uygulama internete yalnızca hava tahmini ve fiyat bilgisi için bağlanır. Telefon değiştirirken Ayarlar › Yedek bölümünden yedek al.

## Kaynaklar

- Kademe limitleri: BOTAŞ, *Kademeli fiyat uygulamasına esas aylık tüketim limitleri*. Ocak–Ekim değerleri Nisan 2026 tablosundan, Kasım–Aralık değerleri 30 Ekim 2026 güncellemesinden alındı.
- Fiyat: BOTAŞ Doğal Gaz Toptan Satış Fiyat Tarifesi, konut. 4 Nisan 2026'dan beri Kademe-1 10,625, Kademe-2 18 TL/Sm³ (KDV ve ÖTV hariç). Şehit aileleri ile muharip ve malul gaziler için 5,3125 TL/Sm³, kademesiz (Aile ve Sosyal Hizmetler Bakanlığı: konut toptan fiyatı üzerinden %50 indirim).
- İl fiyatları: dağıtım şirketlerinin konut birim fiyatları (il merkezindeki şirket, Kasım–Aralık 2026), dogalgaztakip.com.tr il sayfaları ve bu sayfaların gösterdiği resmi tarife bağlantıları. Her ilin şirketi ve kaynağı `veri/tarife.json` içinde `fark.kaynak` alanında.
- Hava verisi: [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0. Denizli aylık normalleri MGM'den alındı.
- Yazı tipi: Barlow, SIL Open Font License 1.1 (`fonts/OFL.txt`).

Hesaplar bilgi amaçlıdır; faturadaki tutar dağıtım şirketinin okumasına ve o ayki birim fiyata göre değişebilir.

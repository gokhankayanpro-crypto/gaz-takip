# Gaz Takip

Doğalgaz sayacını her akşam okuyup kademe limitini aşmamak için küçük bir telefon uygulaması.

**Uygulama:** https://gokhankayanpro-crypto.github.io/gaz-takip/

## Ne yapar?

- Bir sonraki okumada sayacın en fazla kaç olabileceğini söyler.
- **Fotoğraftan oku:** Okuma ekranındaki düğme kamerayı açar; sayacın rakamları kutulara gelince uygulama değeri kendisi okur, sen fotoğrafla karşılaştırıp kaydedersin. Daha önce çekilmiş bir fotoğraf da seçilebilir. Hesap telefonda yapılır (`oku.js`), görüntü hiçbir yere gönderilmez. Okuyucu çizilmiş sayaç resimleriyle eğitildi (`tools/rakam`), bu yüzden her okuma kaydedilmeden önce kullanıcıya gösterilir.
- 81 ilin BOTAŞ kademe limitlerini içerir. Kasım ve Aralık değerleri 30 Ekim 2026 güncellemesinden alındı.
- Planı hava durumuna göre dağıtır: soğuk günlere daha çok, ılık günlere daha az pay ayırır.
- Tahmini faturayı, limit aşılırsa gelecek ek tutarı ve haftalık özeti gösterir.
- İl seçme listesinde 81 ilin bugünkü 1 m³ doğalgaz fiyatını (KDV dahil, 1. ve 2. kademe) gösterir; iller arasındaki farkı görebilirsin.
- Şehit yakını ve gazi abonelerin kademesiz, indirimli tarifesini destekler (Ayarlar › İl ve tarife).
- Faturadaki kademe satırları (Kademe 1 ve Kademe 2, Sm³) girilirse sayaçtaki m³'ü Sm³'e çevirme oranını son faturadan öğrenir. Eski faturalar Geçmiş'ten eklenip düzeltilebilir; fatura formunda örnek bir fatura çizimiyle "Faturada nerede yazar?" yardımı var.
- **Faturam doğru mu?** Fatura girerken tutarı ya da kademe satırlarını yazarsan faturanın doğru kademeden kesilip kesilmediğini kontrol eder. Kesin kontrol faturadaki kademe satırlarıyla yapılır: 2. kademe satırı uygulamanın hesabından fazlaysa ana ekranda uyarır. Yalnızca tutar yazılmışsa ve kademe tutardan anlaşılamıyorsa satırları ister; tutar ile satırlar tutmuyorsa ya da kademe belirsizse o faturadan fiyat öğrenmez.
- BOTAŞ'ın henüz açıklamadığı ayların (ör. Ocak) limitini "henüz açıklanmadı" diye belirtir. Yeni BOTAŞ fiyatı, dönemine giren ayların yeni limitleri ya da ilinin yeni tarifesi gelince ana ekranda ne değiştiğini yazar.
- Android'de ana ekrandaki simgeye basılı tutunca "Sayacı oku" ve "Fatura geldi" kısayolları çıkar.
- Her giriş kutusunun altında neyin faturanın ya da sayacın neresinde yazdığı ve neden sorulduğu anlatılır; kartlardaki "Bu rakam ne demek?" ve "Limit nasıl işliyor?" bölümleri rakamları açıklar.
- Termostat tipine göre görevler sunar: akıllı, normal ya da termostatsız ev.
- **Son faturanı tam gir:** Özet'teki “Kurulumu tamamla” kartının üçüncü adımı. Tutarı yazılı bir fatura girilene kadar TL tahminleri il merkezindeki dağıtım şirketinin fiyatına dayanır; ilçede başka bir şirket varsa tahminler şaşabilir. Adıma dokununca eski fatura formu, son endeks ve okuma zamanı dönemin başlangıcıyla dolu açılır; ilk endeks, ilk okuma tarihi, tutar ve kademe satırları yazılır. Kart üç adım da bitince ya da kapatılınca gizlenir.
- **Ayarlar** satırlardan oluşur: her satırda seçimin yazar, dokununca bölümü açılır.
- **Evde olmayacağım günler** (Ayarlar): Tatil gibi tarih aralıkları eklenir (en fazla 6 aralık, her biri 1–45 gün). O günlerde kombi kısık sayılır ve günün payı normalin yaklaşık üçte birine iner; kalan pay diğer günlere dağılır, okumalar arasındaki kullanım da buna göre paylaştırılır. Aralık yoksa hesaplar hiç değişmez.
- **Hedefin** (Ayarlar): “Limiti aşmayayım” (dönemin en düşük günlük limitinin %97 kadarı, varsayılan), “Biraz tasarruf” (%90) ya da “Çok tasarruf” (%80). Seçim yeni dönemde, il ya da limit değişince ve varsayılanlara dönünce de kullanılır. Gelişmiş bölümünde günlük hedef elle yazılırsa seçim “Kendi hedefim” olur.
- **Yedek hatırlatması:** Okumalar yalnızca telefonda durduğu için hiç yedek alınmamışsa ve en az 10 okuma varsa ya da son yedekten bu yana 30 gün geçip yeni okuma eklendiyse Özet'te hatırlatır. Yedek WhatsApp, Drive ya da e-postayla gönderilebilir ya da indirilebilir; “Sonra” 7 gün erteler. iPhone'da Safari'de kullanılıyorsa, Safari'nin uzun süre açılmayan sitelerin kayıtlarını silebileceğini de yazar.
- **Görünüm** (Ayarlar): Varsayılan **3B** tasarım açık mavi-beyaz zemin, beyaz kartlar ve yuvarlak, gölgeli simgelerden oluşur. Özet kartının rengi durumu gösterir (mavi yolunda, sarı hedefin biraz üstünde, kırmızı limit riski); köşesindeki evin alevi de aynı rengi alır. Uyarılar renkli kutularda, işaretli olarak yazılır. **Sade** seçilirse düz, yalın kartlara dönülür. **Renk:** Otomatik (telefona göre), hep Açık ya da hep Koyu. **Yazı boyutu:** “Büyük” seçilince yazılar yaklaşık %15 büyür. Hesaplar her görünümde aynıdır. Bu ayarlar yalnızca o telefonda saklanır, yedeğe girmez; “Tüm verileri sil” bunları silmez.
- **Sayaçlar** (Ayarlar): Yazlık ya da annenin evi gibi birden fazla doğalgaz sayacı takip edilebilir. Her sayacın ili, dönemi, okumaları, faturaları ve görevleri ayrıdır. İki ya da daha fazla sayaç varsa açık olanın adı en üstte görünür; adına dokunarak diğerine geçilir. Yedek dosyası bütün sayaçları birlikte saklar. Tek sayaç kullanan biri için hiçbir şey değişmez.
- **Limit kullanımı:** Dönem limiti kartında limitin yüzde kaçının kullanıldığı; “Şu ana kadar” kutusunda tüketimin faturadaki gibi Sm³ karşılığı.
- **Okuma kapsamı** (Geçmiş): Dönemin kaç günü geçtiği, kaç gün okuma yapıldığı, okunmayan günler (evde olmadığın günler sayılmaz) ve bir öncekinden düşük, yani yanlış yazılmış olabilecek okumalar.
- **Okuma serisi:** Arka arkaya en az 3 gün okuma girilince Özet'te kaç gündür okunduğu görünür. Hedefteyken yeni okuma kaydedilince 3B görünümde kısa bir kutlama ışığı çıkar (telefonda “hareketi azalt” açıksa çıkmaz).
- **Kardeş uygulamalar:** Ayarlar'ın altında [Ay Sonu](https://gokhankayanpro-crypto.github.io/maas-hesaplama/) (maaştan ödemeler ve gaz faturası çıkınca kalan para, hepsinin tek yedeği) ve [Ödeme Takibi](https://gokhankayanpro-crypto.github.io/odeme-takibi/) bağlantıları vardır. Ay Sonu'nun yedek dosyası buradaki “Yedekten yükle” ile de açılır.

## Veriler nasıl güncel kalıyor?

- **Kademe limitleri ve BOTAŞ fiyatı** `veri/tarife.json` dosyasındadır. Uygulama bu dosyayı her açılışta okur. Dosya her gün BOTAŞ'ın resmi duyurularıyla karşılaştırılır; yöntem `tools/GUNCELLEME.md` dosyasında anlatılıyor. Yeni bir zam ya da limit tablosu çıkınca dosya güncellenir ve herkesin uygulaması yeni değerlere kendiliğinden geçer.
- **İl fiyatları:** Her ilin farkı (dağıtım şirketinin sistem kullanım bedeli ve ÖTV) o ildeki dağıtım şirketinin yayımladığı birim fiyattan hesaplanır ve aynı dosyada durur. BOTAŞ zam yapınca il fiyatları kendiliğinden güncellenir. EPDK dağıtım bedellerini her ay biraz artırdığı için iller her gün 10'ar 10'ar, bir önceki günün kaldığı yerden devam edilerek yeniden kontrol edilir; ikinci bir kaynakla doğrulanamayan ilin yanında "teyit bekliyor" yazar. Tutarı yazılı bir fatura girersen uygulama farkı senin faturandan hesaplar.
- **Hava durumu** her telefonda Open-Meteo'dan 3 saatte bir çekilir.
- Veri dosyası 35 günden uzun süre kontrol edilmezse uygulama kullanıcıyı uyarır.

## Kurulum

1. Linki telefonda Chrome ya da Safari ile aç. Link Claude, WhatsApp ya da Gmail içinde açıldıysa menüden **Chrome'da aç**'ı seç; uygulamaların kendi tarayıcısında ana ekrana ekleme seçeneği yoktur.
2. Android'de menüden **Ana ekrana ekle** ya da **Uygulamayı yükle**'yi seç. iPhone'da **Paylaş → Ana Ekrana Ekle**'yi seç.
3. İlk açılışta ilini, termostat durumunu ve son faturadaki okuma tarihi ile son endeksi gir.

Ayarlar'daki **Telefona ekle** bölümü bunu uygulamanın içinden de gösterir. Tarayıcı kurmayı teklif ediyorsa tek bir **Telefona ekle** düğmesi çıkar. Teklif etmiyorsa (başka bir uygulamanın içinde, iPhone Safari, Samsung İnternet, Firefox) adımları numaralı yazar; Android'de **Chrome'da aç** düğmesi de çıkar. Uygulama ana ekrandaki simgesinden açıldıysa bu bölüm gizlenir. Özet'teki **Kurulumu tamamla** kartındaki **Nasıl eklenir?** düğmesi de bu bölümü açar.

## Gizlilik

Okumalar yalnızca telefonun tarayıcı deposunda saklanır, hiçbir sunucuya gönderilmez. Uygulama internete yalnızca hava tahmini ve fiyat bilgisi için bağlanır. Telefon değiştirirken Ayarlar › Yedek bölümünden yedek al; uzun süre yedek alınmazsa uygulama Özet'te hatırlatır.

## Kaynaklar

- Kademe limitleri: BOTAŞ, *Kademeli fiyat uygulamasına esas aylık tüketim limitleri*. Ocak–Ekim değerleri Nisan 2026 tablosundan, Kasım–Aralık değerleri 30 Ekim 2026 güncellemesinden alındı.
- Fiyat: BOTAŞ Doğal Gaz Toptan Satış Fiyat Tarifesi, konut. 4 Nisan 2026'dan beri Kademe-1 10,625, Kademe-2 18 TL/Sm³ (KDV ve ÖTV hariç). Şehit aileleri ile muharip ve malul gaziler için 5,3125 TL/Sm³, kademesiz (Aile ve Sosyal Hizmetler Bakanlığı: konut toptan fiyatı üzerinden %50 indirim).
- İl fiyatları: dağıtım şirketlerinin konut birim fiyatları (il merkezindeki şirket, Kasım–Aralık 2026), dogalgaztakip.com.tr il sayfaları ve bu sayfaların gösterdiği resmi tarife bağlantıları. Her ilin şirketi ve kaynağı `veri/tarife.json` içinde `fark.kaynak` alanında.
- Hava verisi: [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0. Denizli aylık normalleri MGM'den alındı.
- Yazı tipi: Barlow, SIL Open Font License 1.1 (`fonts/OFL.txt`).

Hesaplar bilgi amaçlıdır; faturadaki tutar dağıtım şirketinin okumasına ve o ayki birim fiyata göre değişebilir.

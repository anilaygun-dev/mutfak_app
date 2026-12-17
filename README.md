# Mutfak Stok

Haftalık mutfak alışverişi için buzdolabı stok takibi yapan Android uygulaması. Sadece kişisel kullanım için.

## Neler yapıyor
- Buzdolabı, dondurucu ve kiler stoku. Sayılabilir ürünlerde −/+ ile adet, diğerlerinde Var / Azalıyor / Bitti.
- Her ürün için hedef miktar ve minimum değer. Minimumun altına düşünce Alınacaklar listesine girer.
- Haftalık kontrol: iki kontrol arasındaki fark tüketim olarak hesaplanır. Tüketime göre hedef önerisi çıkar.
- Alışverişten dönünce aldıklarını işaretleme, kısmi alım (7 lazımdı, 5 aldım), tek seferlik ürün (pil gibi).
- Sesle ekleme: "yumurta 10 tane minimum 5, süt 3 şişe, domates bitti".
- Fiş okutma: fotoğraf telefonda okunur ve hemen silinir. İndirim, iade, toplam ve vergi satırları ürün sayılmaz.
- Ürün adı eşleştirme (sadece kurallarla). Tanınmayan ad bir kez bağlanınca öğrenilir.
- Haftalık bildirim: gün ve saati sen seçersin. Bildirime dokununca Alınacaklar açılır.
- Haftalık menü: elindeki ürünlere göre 7 günlük öneri (yerleşik tarif listesinden). Hiçbir hesap ya da anahtar gerekmez.
- Yedekleme: dosyaya aktar / geri yükle. Android Google yedeği de açık.

## APK nasıl alınır (GitHub üzerinden)
1. GitHub'da yeni bir depo aç (Private olabilir).
2. Bu klasörün içindekileri depoya yükle (`.github` klasörü dahil).
3. Depoda **Actions** sekmesine gir, "APK derle" çalışmasının bitmesini bekle (yaklaşık 10-15 dakika).
4. Depoda sağ taraftaki **Releases** bölümünde "Mutfak Stok (son sürüm)" çıkar. `MutfakStok.apk` dosyasını telefondan indir.
5. Dosyaya dokun ve kur. Android "bilinmeyen kaynak" izni sorarsa izin ver.

Her güncellemede APK yeniden üretilir ve aynı Releases sayfasına konur. Yeni APK'yı üstüne kurabilirsin, verilerin silinmez.

## Geliştirme
```
npm install
npm test            # mantık testleri
npm run build       # www/app.js üretir
python3 tests/e2e.py  # tarayıcıda uçtan uca test (Playwright + Chrome gerekir)
npx cap sync android
```
Capacitor 9, Node 24 ister.


## Son eklenenler
- Eşleşmeyen fiş satırı veya ürün adı: "Yeni ürün olarak ekle"
- Haftalık kontrol hatırlatması (ayrı gün ve saat) ve bildirime dokununca ilgili ekranı açma
- Menüde "bir daha önerme" (🚫) ve geri alma
- Kilogram/litre bazlı takip (0,5 adım), birim seçimi
- Koyu tema (otomatik/açık/koyu) ve yazı boyutu (normal/büyük/çok büyük)
- Haftalık yedek hatırlatması: sunucu gerekmez, paylaşma menüsüyle Drive'a veya kendine gönder
- Barkod okutma: stoğa ekle / stoktan çıkar. İlk okutmada ürüne bağlanır, sonra kendisi tanır (Google'ın telefondaki barkod bileşeni; ilk kullanımda internet gerekebilir)

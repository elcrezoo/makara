# Microsoft Store hazırlığı

Store paketi her güncellemede üretilir: **Actions** sayfasında son çalışmayı aç, altındaki `microsoft-store` dosyasını indir. İçinde `Makara-Store-….appx` vardır. Store paketi kendisi imzalar, sertifika almak gerekmez.

Zor değil: Microsoft'un [açıklamasına göre](https://learn.microsoft.com/en-us/windows/apps/publish/faq/get-started-with-the-microsoft-store) yeni kayıt akışı ücretsiz, inceleme en fazla üç iş günü sürüyor. Hesabı açıp kimliğini doğrulamak sana kalıyor.

## Bir kez yapılacaklar

1. [Partner Center](https://partner.microsoft.com/dashboard) üzerinden geliştirici hesabı aç.
2. Yeni uygulama oluştur ve **Makara** adını ayır. Ad doluysa "Makara Video Düzenleyici" gibi bir ad dene.
3. **Product identity** sayfasındaki üç değeri `package.json` içindeki `build.appx` bölümüne yaz:

| Partner Center | package.json |
| --- | --- |
| Package/Identity/Name | `identityName` |
| Package/Identity/Publisher | `publisher` |
| Package/Properties/PublisherDisplayName | `publisherDisplayName` |

Ayırdığın ad farklıysa `displayName` değerini de değiştir. Şu anki değerler yer tutucudur; bunlarla üretilen paket kabul edilmez.

## Her gönderimde

1. Değerler girildikten sonra üretilen `.appx` dosyasını **Packages** bölümüne yükle.
2. `runFullTrust` izni sorulursa: "Masaüstü uygulaması; kullanıcının seçtiği video dosyalarını okur ve sonucu kaydeder."
3. Gizlilik politikası adresi: `https://github.com/elcrezoo/makara/blob/main/GIZLILIK.md`

## Mağaza metni

**Kısa açıklama:** Videolarını ve fotoğraflarını bilgisayarında düzenle. Hesap yok, filigran yok.

**Açıklama:**

Makara ile videolarını kes, birleştir, müzik ve yazı ekle, Reels, TikTok, Shorts ya da YouTube ölçüsünde kaydet.

12 video ve 8 fotoğraf şablonu, 17 çerçeve, 31 geçiş, 30 efekt, 22 yazı stili ve 14 hareketli sahne hazır gelir. Konuşmadan otomatik altyazı çıkarır, fotoğrafın arka planını siler, yeşil perdeyi temizler. Anahtar karelerle kendi hareketini kurarsın.

Bütün işlem bilgisayarında yapılır. Dosyaların hiçbir yere yüklenmez.

**Anahtar kelimeler:** video düzenleme, video kesme, altyazı, reels, fotoğraf düzenleme, geçiş, efekt

**Kategori:** Photo & video

# Ders Notu

Windows için ders notu programı: klavyeyle yazı, mouse ile çizim, hazır şekiller, fotoğraf ekleme ve PDF üzerine not alma.

## İndirme

Sağdaki **Releases** bölümünü aç, `Ders-Notu-Kurulum.exe` dosyasını indir ve çift tıkla. Tarayıcın .exe dosyasını engellerse `Ders-Notu-Kurulum.zip` dosyasını indir, içindekini klasöre çıkarıp çalıştır.

Program imzasız olduğu için Windows mavi bir uyarı gösterebilir. "Ek bilgi", ardından "Yine de çalıştır" de. Windows 10 veya 11 (64 bit) gerekir.

## Notlar nerede durur?

Notlar yalnızca o bilgisayarda durur, internete gönderilmez. Başka bilgisayara taşımak için "Tümünü yedekle" ve "Yedekten yükle" kullanılır.

## Kod

- `uygulama/`: programın arayüzü
- `windows/`: Windows paketi ve denemesi
- `.github/workflows/kurulum.yml`: kurulumu üretir, gerçek bir Windows'ta kurup dener, yeni bir sürüm (Release) yayımlanınca dosyaları o sürüme ekler

## Kullanılan açık kaynak parçalar

Electron (MIT), pdf.js (Apache-2.0), pdf-lib (MIT). Yazı tipleri: Barlow, Patrick Hand, Source Sans 3, STIX Two Text (SIL Open Font License 1.1).

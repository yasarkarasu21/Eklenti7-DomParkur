# DOM Parkur v2.0 — Her Web Sitesi Bir Oyun

Açık olan herhangi bir web sitesindeki başlıkları, görselleri, butonları ve kartları otomatik olarak zıplama platformlarına, güçlendirmelere ve mini boss'lu parkur haritasına dönüştüren Chrome uzantısı.

## Özellikler
- **Tek Kısayolla Başlat / Kapat (`Alt + P`):** Popup açmadan herhangi bir sitede anında oyunu başlatır veya kapatır (`chrome://extensions/shortcuts` üzerinden özelleştirilebilir).
- **Canlı Radar & Yönlendirme Pusulası:** Sağ kenarda tüm sayfanın dikey mini haritası (% ilerleme, altın, güçlendirme, checkpoint, boss ve bayrak konumları) + ekran dışı hedef oku (`👾 BOSS` / `🏁 BAYRAK • mesafe ↓`).
- **Güçlendirmeler (Power-Up):**
  - `🧲 Mıknatıs` (8 sn): Yakındaki altınları otomatik çeker.
  - `🛡️ Kalkan`: Bir hasarı sıfır kayıpla emer.
  - `🚀 Jetpack` (6 sn): `Space` basılı tutarak havada uçmanı sağlar.
- **Hareketli Platformlar & Duvardan Zıplama:** Yatayda kayan platformlar ve ekran kenarlarında wall-slide / wall-jump mekaniği.
- **Ara Bayrak (Checkpoint) & Mini Boss:** Uzun sitelerin ortasında checkpoint; Klasik ve Hız Koşusu modlarında bayrağı koruyan 3 HP'li Boss Drone (kafasına 3 kez zıplayınca +200 puanla patlar).
- **4 Karakter & 3 Mod:** Ninja, Robot, Kedi, Büyücü; Klasik, Hız Koşusu ve düşmansız Rahat mod.
- **8-bit Retro Sesler & Site Rekorları:** Web Audio API ses efektleri ve site bazlı rekor tablosu.

## Kontroller
- `Alt + P`: Oyunu Anında Başlat / Kapat
- `A / D` veya `← / →`: Koş
- `W / ↑ / Space`: Çift Zıpla / Duvar Zıplaması / Jetpack
- `Shift` veya `K`: Dash
- `R`: Yeniden Başlat
- `ESC`: Oyundan Çık

## Kurulum
1. Chrome'da `chrome://extensions` adresini aç ve **Geliştirici modu**nu etkinleştir.
2. **Paketlenmemiş öğe yükle** diyerek `Eklenti7-DomParkur` klasörünü seç.
3. Herhangi bir web sitesinde `Alt + P` tuşlarına bas veya uzantı simgesine tıkla.

## Lisans
MIT License — Yaşar Karasu

# CustomVSCODE — Matcha Acid Edition

Kustomisasi lengkap Visual Studio Code dengan desain **Matcha Acid**: tema gelap obsidian hangat dengan aksen *acid-matcha* (`#B8F25A`), ikon kustom, tombol kontrol jendela bergaya macOS, animasi UI, efek teks Originkit, dan latar belakang kanvas Chalkflow Geometry — **100% standalone tanpa perlu ekstensi Custom CSS and JS Loader (`be5invis.vscode-custom-css`)**.

## ✨ Fitur Utama

- **Standalone (Tanpa Ekstensi Loader)**: `workbench.html` memuat file CSS dan JS lokal secara langsung dari folder `workbench/`.
- **Matcha Acid Theme & Icons** ([`theme-matcha-acid/`](theme-matcha-acid)): Color theme (`Matcha Acid` & `Matcha Acid Midnight`) serta icon theme (`matcha-acid-icons`).
- **Custom CSS UI** ([`custom/mac-window-controls.css`](custom/mac-window-controls.css)):
  - Tombol jendela traffic-light ala macOS (minimize/maximize/close).
  - Tab editor bergaya floating card dengan indikator aktif Matcha Acid.
  - Popover, menu konteks, hover card, dan quick input dengan efek *frosted glass*.
  - Explorer indent guides bergaya kabel terisolasi warna-warni.
  - Animasi ikon `+`, ikon gear settings berputar halus, dan 3-dots wave.
  - Scrollbar pill ultra-transparan.
- **Custom JS Effects**:
  - [`custom/chalkflow-bg.js`](custom/chalkflow-bg.js): Kanvas geometri interaktif di area editor kosong.
  - [`custom/originkit-text-fx.js`](custom/originkit-text-fx.js): Efek flicker per-huruf pada titlebar dan scramble text saat membuka tab file.
  - [`custom/neon-tab-border.js`](custom/neon-tab-border.js): Efek Originkit Glow Border (dual comet berputar + hover speed boost) pada border tab file aktif.
  - [`custom/globe-chat-bg.js`](custom/globe-chat-bg.js): Latar belakang Originkit 3D Dotted Globe berputar untuk panel AI Chat bawaan VS Code.
- **Installer Otomatis 1-Klik** ([`install.bat`](install.bat) / [`install.ps1`](install.ps1)): Langsung memasang tema, menyalin CSS/JS, mem-patch `workbench.html`, dan menggabungkan `settings.json` tanpa menimpa pengaturan lain milik Anda.

## 📂 Struktur Proyek

```text
CustomVSCODE/
├── custom/
│   ├── chalkflow-bg.js
│   ├── globe-chat-bg.js
│   ├── mac-window-controls.css
│   ├── neon-tab-border.js
│   └── originkit-text-fx.js
├── theme-matcha-acid/        # Color theme + Icon theme extension
├── settings.json             # Preset pengaturan Matcha Acid (UI, font, Error Lens, Better Comments)
├── install.ps1               # Installer otomatis standalone (PowerShell 5.1 & 7)
├── install.bat               # Launcher double-click untuk Windows
├── uninstall.ps1             # Pemulih workbench.html & CSS/JS
└── README.MD
```

## 🚀 Cara Pasang (Langsung Terkustomisasi)

1. Tutup VS Code, lalu clone repositori ini:
   ```bash
   git clone https://github.com/bolopakw01/CustomVSCODE.git
   cd CustomVSCODE
   ```
2. **Klik ganda `install.bat`**, atau jalankan lewat PowerShell:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
   ```
   Opsi tambahan:
   - Pasang sekalian ekstensi opsional (`Error Lens` & `Better Comments`):
     ```powershell
     .\install.ps1 -InstallExtensions
     ```
   - Pasang tema + CSS/JS tanpa mengubah `settings.json` Anda:
     ```powershell
     .\install.ps1 -SkipSettings
     ```
3. Buka kembali **Visual Studio Code**.

## 🔤 Font & Ekstensi Opsional

- **Font**: `FiraCode Nerd Font` (fallback ke `JetBrainsMono NF` / `Cascadia Code NF`).
- **Ekstensi opsional** (hanya untuk highlight komentar & inline error):
  - `usernamehw.errorlens`
  - `aaron-bond.better-comments`

## 🔄 Setelah VS Code Auto-Update

Jika VS Code memperbarui versi ke folder baru, tema di `%USERPROFILE%\.vscode\extensions` tetap aman, sedangkan CSS/JS di `workbench.html` perlu dipasang ulang dengan menjalankan kembali `install.bat` atau `.\install.ps1` (aman dijalankan berulang kali / idempoten).

## ⚠️ Catatan Penting

- **Banner `"Your Code installation appears to be corrupt"`**: Ini normal saat `workbench.html` dimodifikasi. Klik ikon gear pada notifikasi tersebut → pilih **Don't Show Again**.
- **Uninstall**: Jalankan `.\uninstall.ps1` untuk mengembalikan `workbench.html` asli, atau `.\uninstall.ps1 -RemoveTheme` untuk sekaligus menghapus tema Matcha Acid.

---

📜 Lisensi **MIT** — Dibuat oleh [bolopakw01](https://github.com/bolopakw01).

# PJ OS

Aapka apna desktop, jo browser mein chalta hai: glass dock, menu bar, widgets, Spotlight, Control Center, Notification Center, Mission Control aur 8 apps.

## Kaise chalayein

1. Is folder ko computer par rakhein.
2. `index.html` par double-click karein (Chrome ya Edge).
3. Poori screen ke liye **F11** dabayein.

Internet sirf weather aur links ke liye chahiye.

## Apne hisaab se badlein

Dock mein **Settings** kholein:

| Kya badalna hai | Kahan |
|---|---|
| Naam, logo, rang, dark/light | Name and logo |
| Wallpaper, apni photo | Wallpaper |
| Icon size, magnification, dock ka glass | Dock |
| Animation, window corners, font, sounds | Windows and motion |
| Weather ka sheher | Widgets |
| Settings copy, load ya reset karna | Backup |

BubuOS se export ki hui settings JSON bhi **Backup** mein load ho jaati hai. Shuru ki settings `defaults.js` mein hain.

## Keys

| Key | Kaam |
|---|---|
| Ctrl Space | Spotlight (app, file, setting ya hisaab, jaise `15% of 80`) |
| Alt ↑ | Mission Control |
| Alt \` | Agli window |
| Alt M / Alt W | Window minimise / band |
| Esc | Jo upar khula hai use band karein |

## Kya nahi karta

- Yeh Windows ki jagah nahi leta: Windows ka taskbar nahi hatata aur Windows ke programs nahi kholta.
- Files, notes aur settings sirf usi browser mein rehti hain. Browser ka data clear karne par woh mit jaati hain, isliye zaroori cheezon ki copy alag rakhein.
- Reminders tabhi aate hain jab PJ OS khula ho.

## Licences

- `glass.js` (glass shader): (c) 2026 hellomyfriend19, MIT, [BubuOS](https://github.com/hellomyfriend19/BubuOS) se. Licence `licenses/glass-shader-MIT.txt` mein hai aur use saath rakhna zaroori hai.
- Fonts M PLUS Rounded 1c aur Figtree: SIL Open Font Licence, `licenses/` mein.
- BubuOS app, uska installer, video aur pictures yahan use nahi hue: unpar MIT licence nahi lagta.

## Tests

`node pj-os/tests/apps.js`, aur isi tarah `windows.js`, `phone.js`, `fallback.js` (Playwright chahiye).

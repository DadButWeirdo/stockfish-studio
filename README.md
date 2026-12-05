# Stockfish Studio

Offline chess app for Android: set up any position, pick Human or Stockfish for each side
(including Stockfish vs Stockfish), adjust skill and think time, and import chess.com puzzle
screenshots (pieces, orientation and side to move are detected on-device).

Stack: Vite · chess.js (rules) · Stockfish WASM in a Web Worker · Capacitor (Android shell).

## Get the APK (no Android Studio needed)
1. Create a free GitHub account and a new repository.
2. From this folder: `git init && git add . && git commit -m init && git branch -M main`,
   then `git remote add origin <your repo url> && git push -u origin main`.
3. On GitHub open **Actions → Build Android APK** (it starts on push). When it turns green, open the run and
   download the **stockfish-studio-apk** artifact (a zip containing `app-debug.apk`).
4. Unzip on your phone, tap the APK and allow "install unknown apps" for your file manager/browser.

## Develop in a browser
`npm install && npm run dev` then open the printed URL.

## Notes
- The APK is a debug build (installable, not Play-Store signed).
- Screenshot reading is tuned for chess.com's default board/pieces and uses the rank numbers
  on the board to detect orientation.

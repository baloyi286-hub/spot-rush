# SPOT RUSH 🎯

A colourful, two-player TV visual-search party game, inspired by the classic paper number-hunt challenge.

## Current playable prototype

- Bright, playful 16:9 TV interface
- Exactly two player names and scores
- Numbers, country flags and object categories
- Easy (40), Medium (80), Hard (150), Extreme (240)
- Random scattered placement using jittered spatial cells to avoid overlaps
- Classic alternating turns and shared-board Rush mode (local prototype)
- Correct-target scoring, incorrect-tap penalty, new board and rematch

**Important:** This is an initial local playable prototype. The two phone controllers, QR joining, real-time networking, branded logo/celebrity image libraries, and production Android TV APK are not yet implemented. In the current Rush prototype, taps use the active player's score; independent simultaneous player controls are upcoming.

## Run

```bash
npm install
npm run dev
```

For production: `npm run build`. Deploy as a Vite project on Vercel.

## Planned architecture

React + TypeScript + Vite UI, PixiJS renderer for advanced boards, WebSocket room server for phone controllers, TV browser and Android TV wrapper.

## Roadmap

1. Room code + QR code pairing, real-time two-phone input and independent cursors.
2. Replace prototype DOM board with PixiJS renderer and exact rotated collision checks.
3. Full original couples mode with ticking progress boxes.
4. Licensed brand, character and celebrity content, richer object art, flags.
5. TV remote navigation, Android TV packaging, audio and animations.

## Two-controller mode (work in progress)

The game now has a controller-mode selector, TV pairing lobby, QR code, phone D-pad/Select controls, and a three-tube tapping race. The TV validates found targets, freezes the filling player, and switches roles. The first player to reach 300 taps (100 per tube) wins.

**Android TV APK now includes a local HTTP/WebSocket server.** The game does not yet include a deployed server, and the Android APK cannot connect to a server at its own local hostname. To configure the system:

1. Deploy `server/index.mjs` as a persistent Node.js service, with `npm install` and `npm run server`. The server listens on `PORT` and provides `/health`.
2. Host the React front end on a public HTTPS URL, and set `VITE_PUBLIC_URL=https://your-frontend.example` so the QR code uses a phone-accessible URL rather than the APK's `capacitor://localhost`.
3. Set `VITE_WS_URL=wss://your-websocket-service.example` for **both** the web frontend and the APK build. Vite injects these values at build time; update the GitHub Actions build environment or repository variables before generating the APK.
4. Rebuild the APK, then scan the QR code from two phones.

Without these environment variables and a deployed server, the new QR pairing flow will display a connection error. This is intentional rather than pretending to have working cross-device networking.

### Security / deployment

The current WebSocket server is a prototype intended for private test sessions. Before public release it needs room expiry, authentication, rate limiting, reconnect tokens and server-side authoritative board verification. The TV currently confirms successful finds.


## Local Wi-Fi multiplayer (Android TV)

The Android APK starts a built-in HTTP/WebSocket server on port **8765** when **Phone Controllers** is selected. The TV discovers its LAN IPv4 address, generates a QR link such as `http://192.168.0.249:8765/?room=ABC123`, and serves the same React app to phones. No cloud hosting or external internet is required. Both phones must be on the same Wi-Fi and the network must permit device-to-device connections (no guest isolation). Android cleartext HTTP is enabled for this local service.

The standalone Node server and `VITE_WS_URL` remain optional for browser-based development. The Android TV build uses the native server by default. The new Android code lives in `android-native/` and is injected by GitHub Actions after Capacitor generates the Android project.

**Note:** The local multiplayer APK must pass GitHub Actions and be tested on actual TV hardware before treating this as production-ready.

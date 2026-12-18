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

# Kampung Kita

An isometric farm-and-town builder set in an Indonesian village, played in the browser on phone or
desktop. Grow padi, raise chickens, cook in your own warung, send orders by motorbike and train, and
turn a clearing in the forest into a town.

![A kampung with rice fields, a warung and houses in a forest clearing](assets/screenshots/town.png)

## Features

- **Farm and kitchen:** crops, animals and workshops with queues, mastery, soil, seasons and quality
- **Orders and transport:** ojek and express orders, train, truck, pinisi boat, market, weekly feast
- **Town:** houses, needs and happiness, workers, tax, electricity, roads, village projects
- **World:** open new land by logging the forest, day and night, walking villagers
- **Progression:** 50 levels, daily and weekly missions, a weekly league against computer villages
- **Real-time:** timers keep running while the game is closed; nothing withers or dies
- Installable as a PWA with offline play, in Bahasa Indonesia and English, with synthesised audio

## Run it

Needs Node.js 22.12+, 24 or 26+.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run build` | type check and build the PWA into `dist/` |
| `npm run build:single` | build a single HTML file into `dist-single/` |
| `npm run test:unit` | unit tests (Vitest) |
| `npx playwright install chromium` | once, before the browser tests |
| `npm run test:e2e` | browser tests (Playwright) |

## Cloud save (optional)

The game saves on the device. For cloud save, copy `.env.example` to `.env`, fill in a Supabase
project's URL and anon key, and run `supabase/migrations/0001_game_saves.sql`.

## Project layout

| Path | Holds |
|---|---|
| `src/domain/` | game rules as pure functions |
| `src/application/` | commands and events that connect the rules to the screens |
| `src/data/` | balance numbers, sprite list, text in both languages |
| `src/game/` | Phaser map, animation and audio |
| `src/ui/`, `src/app/` | React interface |
| `src/persistence/` | saves, migrations, cloud sync |
| `tests/` | unit and browser tests |

Built with Phaser 4, React 19, Zustand, TypeScript and Vite. The artwork is AI-generated.

## Status

In development. Real-money purchases are not built; nothing is sold.

## Licence

Copyright © 2026 EepyDaemonSpace. All rights reserved.

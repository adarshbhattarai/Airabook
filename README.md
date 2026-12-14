# Airabook

Airabook is a place to write books and journals, and to turn their pages into short video clips. You can work in the editor or by chatting with the Airabook assistant.

This repository holds the Airabook web app: a React 18 and Vite frontend, plus the Firebase Hosting configuration, Firestore and Storage rules, and Cloud Functions it uses.

## Tech stack

- React 18, Vite, React Router
- Tailwind CSS and Radix UI (shadcn components)
- Firebase Auth, Firestore, Storage, Hosting and Cloud Functions
- Playwright for end-to-end tests

## Getting started

Prerequisites: Node.js 20 or later, and the Firebase CLI (`npm install -g firebase-tools`).

```bash
npm install
cp .env.example .env.local      # fill in your own Firebase project values
npm run emulators:local         # terminal 1: Firebase emulators
npm run local                   # terminal 2: app on http://localhost:5173
```

Use your own Firebase project and keys. Never commit `.env` files that hold secrets.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run local` | Run the app against local Firebase emulators |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the built app locally |
| `npm run test:unit` | Unit tests |
| `npm run test:e2e` | Playwright end-to-end tests |

## Project structure

```
src/
  components/   shared UI
  pages/        route screens (books, journal, media, movies, ...)
  services/     API clients
  config/       runtime and endpoint configuration
  context/      auth and theme providers
functions/      Firebase Cloud Functions
e2e/            Playwright tests
```

## Contributing

Open an issue before a large change. Pull requests need passing checks (`.github/workflows/pr-checks.yml`).

## Security

Please report security issues privately to the maintainers instead of opening a public issue.

## License

[MIT](LICENSE)

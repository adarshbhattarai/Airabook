<p align="center">
  <img src="public/brand/airabook-mark.svg" alt="Airabook" width="96" />
</p>

<h1 align="center">Airabook</h1>

<p align="center">
  <strong>Write it, talk it through, watch it come to life.</strong><br />
  Books, journals and short videos, created with an AI assistant you can type or speak to.
</p>

<p align="center">
  <a href="https://airabook.com">airabook.com</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#getting-started">Getting started</a>
</p>

---

## What is Airabook?

Airabook is a creative studio for stories and learning. You write books and journals page by page, and Aira, the built-in assistant, helps you plan chapters, draft and edit pages, and turn a page into a short video clip.

It started as a way to keep a family journal and make learning videos for a child. It is growing into a place where anyone can go from an idea to a finished book or video, and where businesses can put their own Airabook agent on their website.

## Features

| | Feature | What you can do |
| --- | --- | --- |
| 📚 | **Books** | Create books with chapters and pages, invite co-authors, and read them in a clean book view |
| 📝 | **Journal and notes** | Keep notes and milestones, with photos and stories alongside |
| 🤖 | **Aira assistant** | Chat, or speak, to plan a book, draft pages and make edits. You approve changes before they are saved |
| 🎬 | **Movies** | Turn a page into a short clip, including animated math and science explainers in the style of Manim |
| 🖼️ | **Media** | Albums for the photos and videos behind each book |
| 📁 | **My files** | Upload PDF, Markdown or Word files and use them as context for the assistant |
| 🏢 | **Workspaces** | Team workspaces with a shared knowledge base and a website agent you can embed on your own site |

## How it works

```mermaid
flowchart LR
    You([You]) -->|type or speak| UI[Airabook web app]
    UI --> Aira[Aira assistant]
    Aira -->|plans and writes| Book[(Books, pages, notes)]
    Aira -->|page to clip| Video[Video and animation engine]
    Video --> Movies[(Movies)]
    Files[(My files)] -->|context| Aira
```

1. **Write.** Start a book or journal, or ask Aira to outline one for you.
2. **Refine.** Talk through changes. Aira proposes edits and you approve them.
3. **Visualize.** Turn a page into a narrated clip or an animated explainer.
4. **Share.** Read it as a book, or keep the clips in Movies.

## Tech stack

This repository is the Airabook web app.

- **Frontend:** React 18, Vite, React Router, Tailwind CSS, Radix UI (shadcn)
- **Platform:** Firebase Auth, Firestore, Storage, Hosting and Cloud Functions
- **Testing:** Node test runner and Playwright

The AI agent, voice and video services run in a separate backend service.

## Getting started

Prerequisites: Node.js 20 or later and the Firebase CLI (`npm install -g firebase-tools`).

```bash
npm install
cp .env.example .env.local      # fill in your own Firebase project values
npm run emulators:local         # terminal 1: Firebase emulators
npm run local                   # terminal 2: app on http://localhost:5173
```

Use your own Firebase project and keys, and never commit `.env` files that hold secrets.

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
  pages/        books, journal, media, movies, files, workspaces
  components/   shared UI, editor, chat
  services/     API clients
  config/       runtime and endpoint configuration
  context/      auth and theme providers
functions/      Firebase Cloud Functions
e2e/            Playwright tests
```

## Contributing

Open an issue before a large change. Pull requests need passing checks.

## Security

Please report security issues privately to the maintainers instead of opening a public issue.

## License

[MIT](LICENSE)

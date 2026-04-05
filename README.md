# Failure Analysis Tool

This application is a full-stack Excel-based failure analysis tool with:
- a React + Vite frontend
- a Node.js + Express backend
- Excel parsing and JSON-file persistence

## Tech Stack

### Frontend
- `React 18.3.1`
- `React Router 7`
- `Vite 6`
- `Tailwind CSS 4`
- `Recharts` for charts and graphs
- `Lucide React` for icons
- `XLSX` for Excel export and spreadsheet utilities

### Backend
- `Node.js` with ES modules
- `Express 5`
- `Multer` for file uploads
- `XLSX` for Excel parsing
- `cors` for local frontend/backend communication

### Data Storage
- JSON file storage in the backend
- uploaded/processed dataset data:
  `backend/data/datasets.json`
- common failure categorisation data:
  `backend/data/common-failure-tags.json`
- common/expected failure reference data:
  `backend/data/expected-failures.json`
- user/session data:
  `backend/data/users.json`
  `backend/data/sessions.json`

## Prerequisites

Install these before running the application:
- `Node.js` 18 or later
- `npm` 9 or later

Optional but useful:
- `Git`
- `VS Code`

## Installation Steps

### Windows OS

1. Install `Node.js` LTS from the official Node.js installer.
2. Open `Command Prompt` or `PowerShell`.
3. Go to the project root:

```powershell
cd C:\path\to\Failure-Analysis-Tool
```

4. Install root dependencies:

```powershell
npm install
```

5. Install backend dependencies:

```powershell
cd backend
npm install
cd ..
```

6. Start frontend and backend together:

```powershell
npm run dev:all
```

7. Open the app in your browser:
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`

### macOS

1. Install `Node.js` LTS.
   You can use the official installer or Homebrew:

```bash
brew install node
```

2. Open `Terminal`.
3. Go to the project root:

```bash
cd /path/to/Failure-Analysis-Tool
```

4. Install root dependencies:

```bash
npm install
```

5. Install backend dependencies:

```bash
cd backend
npm install
cd ..
```

6. Start frontend and backend together:

```bash
npm run dev:all
```

7. Open the app in your browser:
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`

## How To Run The Application

### Run both frontend and backend together

From the project root:

```bash
npm run dev:all
```

This starts:
- frontend via Vite
- backend via Node/Express

### Run only the frontend

From the project root:

```bash
npm run dev
```

or

```bash
npm run dev:frontend
```

### Run only the backend

From the project root:

```bash
npm run dev:backend
```

## Build For Production

From the project root:

```bash
npm run build
```

To start only the backend server:

```bash
npm run start:backend
```

## Default Local URLs

- Frontend: Vite default local URL, typically `http://localhost:5173`
- Backend API: `http://localhost:4000`

The frontend proxies `/api` requests to the backend during development through [vite.config.ts](./vite.config.ts).

## Available Scripts

### Root scripts
- `npm run dev`
  starts frontend only
- `npm run dev:frontend`
  starts frontend only
- `npm run dev:backend`
  starts backend only
- `npm run dev:all`
  starts frontend and backend together
- `npm run build`
  builds the frontend
- `npm run start:backend`
  starts the backend server

## Important Runtime Notes

- The backend upload limit is `10 MB` per file.
- Uploaded sheets are parsed in memory and persisted into JSON files.
- Duplicate sheet uploads are blocked by filename.
- The app supports uploading `.xlsx`, `.xls`, and `.csv` files.
- Default admin login is seeded by the backend when user data is empty.

## Folder Overview

- [src](./src)
  frontend application code
- [backend](./backend)
  backend server and data files
- [backend/server.js](./backend/server.js)
  Express API server
- [scripts/dev-all.mjs](./scripts/dev-all.mjs)
  runs frontend and backend together
- [vite.config.ts](./vite.config.ts)
  Vite config and API proxy setup

## Typical First-Time Setup

```bash
npm install
cd backend
npm install
cd ..
npm run dev:all
```

## Production/Deployment Note

Current persistence is file-based JSON storage. That is good for local usage, demos, and controlled internal environments. For multi-user or production-scale deployment, a database-backed persistence layer would be a better choice.

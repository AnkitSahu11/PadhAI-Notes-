# PadhAI Notes

A grounded PDF study assistant built with the MERN stack, MongoDB Atlas Vector Search, and the Gemini API. Students upload their own notes, syllabi, or textbook PDFs, ask questions answered strictly from those pages with clickable page citations, and generate short revision notes or 5 practice questions per chapter.

## Features

- **Authentication & Account Management:** JWT access tokens in `httpOnly` cookies with rotating refresh tokens (`RefreshToken` reuse detection), `bcryptjs` password hashing, password change (revoking other sessions), and full account/data deletion.
- **PDF Library & Live Indexing Progress:** Upload PDFs up to 20 MB (validated by MIME type and `%PDF-` signature), extract text page-by-page with `pdfjs-dist`, chunk into ~500-token segments with ~80-token overlap, and embed in batches (`gemini-embedding-001`) while tracking real stages (`Uploading` → `Reading pages` → `Indexing chunks` → `Ready`).
- **Grounded Streaming Chat:** 3-pane workspace with saved conversation history, document scope filtering, SSE token streaming, stop-generation support, and clickable `[filename, p.X]` citation chips that open the exact snippet in the Sources panel. Refuses to guess (`"I couldn't find this in your notes."`) when the answer is not in the uploaded PDFs.
- **Study Tools:** Generate structured **Short notes** for a topic or **5 Practice questions** (with toggleable model answers and page citations) for a document, chapter, or page range.

---

## Tech Stack

- **Frontend:** React 18 (Vite), React Router, Tailwind CSS, Lucide Icons (`Source Serif 4`, `Instrument Sans`, `JetBrains Mono`)
- **Backend:** Node.js, Express, Mongoose, Zod, Multer, `pdfjs-dist`, Helmet, CORS, `express-rate-limit`
- **Database:** MongoDB Atlas + Atlas Vector Search (`$vectorSearch`)
- **AI Provider:** Gemini API (`gemini-embedding-001` and `gemini-3.5-flash-lite`) behind a swappable provider layer (`server/src/services/aiService.js`)

---

## Folder Structure

```text
.
├── .env.example
├── package.json                  # Root scripts for dev, build, and server tests
├── README.md
├── client/                       # Vite + React frontend
│   ├── index.html
│   ├── tailwind.config.js
│   └── src/
│       ├── components/           # ui/, layout/, library/, chat/, study/
│       ├── context/              # AuthContext
│       ├── lib/                  # API client (401 refresh, XHR progress, SSE stream)
│       └── pages/                # Landing, Login, Signup, Library, Chat, Study, Settings
└── server/                       # Express + Mongoose backend
    ├── .env.example
    ├── src/
    │   ├── config/               # Env validation (Zod) and MongoDB connection
    │   ├── controllers/          # auth, document, qa, chat, study
    │   ├── middleware/           # auth, validate, rateLimiter, upload, errorHandler
    │   ├── models/               # User, RefreshToken, Document, Chunk, Conversation, Message
    │   ├── routes/               # /api/auth, /api/documents, /api/qa, /api/chat, /api/study
    │   ├── services/             # auth, pdf, chunk, ai, rag, chat, study, document
    │   ├── utils/                # AppError, asyncHandler
    │   └── validators/           # Zod request schemas
    └── tests/                    # node:test suites (auth, phase2, phase3, phase4, phase5)
```

---

## Prerequisites

- **Node.js** 22+ (tested on Node 24)
- **MongoDB Atlas** cluster (M0 free tier or higher)
- **Google Gemini API Key**

---

## Setup

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Configure environment variables:**
   Copy `server/.env.example` to `server/.env` and fill in your values:
   ```env
   NODE_ENV=development
   PORT=5000
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/padhai_notes?retryWrites=true&w=majority
   JWT_ACCESS_SECRET=<random-32-plus-char-secret>
   JWT_REFRESH_SECRET=<different-random-32-plus-char-secret>
   CLIENT_URL=http://localhost:5173
   GEMINI_API_KEY=<your-gemini-api-key>
   GEMINI_EMBEDDING_MODEL=gemini-embedding-001
   GEMINI_CHAT_MODEL=gemini-3.5-flash-lite
   ```

3. **Allow your IP in MongoDB Atlas:**
   In MongoDB Atlas → **Security → Network Access**, add your current IP address (or `0.0.0.0/0` for local development).

4. **Create the Atlas Vector Search Index:**
   In MongoDB Atlas → your Cluster → **Atlas Search** (or **Search & Vector Search**) → **Create Search Index** → **Atlas Vector Search** → **JSON Editor**:
   - **Database:** `padhai_notes`
   - **Collection:** `chunks`
   - **Index Name:** `vector_index`
   - **JSON Definition:**
     ```json
     {
       "fields": [
         {
           "type": "vector",
           "path": "embedding",
           "numDimensions": 768,
           "similarity": "cosine"
         },
         {
           "type": "filter",
           "path": "userId"
         },
         {
           "type": "filter",
           "path": "documentId"
         }
       ]
     }
     ```
   Wait until the index status shows **Active**.

---

## Scripts

Run from the repository root:

- **Development (backend `:5000` + frontend `:5173`):**
  ```bash
  npm run dev
  ```
- **Run backend only / frontend only:**
  ```bash
  npm run dev:server
  npm run dev:client
  ```
- **Production frontend build:**
  ```bash
  npm run build
  ```
- **Server test suite:**
  ```bash
  npm run test:server
  ```

---

## API Overview

| Prefix | Purpose |
| --- | --- |
| `GET /api/health` | Service health check |
| `/api/auth` | Signup, login, refresh rotation, logout, me, password update, account deletion |
| `/api/documents` | List, upload PDF (`202`), status/chunks inspection, vector re-index, delete |
| `/api/qa/ask` | Non-streaming grounded Q&A with citations |
| `/api/chat` | Conversation CRUD, document scope updates, SSE streaming messages |
| `/api/study` | `POST /short-notes` and `POST /practice-questions` |

# Chat With Your Documents

A RAG app where anyone can sign up, upload PDFs and ask questions in plain language. Every answer shows its source document, page and quote. If the app can't verify an answer, it says so.

## Features

- **Private accounts:** every query is scoped to the signed-in user
- **PDF upload:** text and tables are read page by page
- **Cited answers:** quotes are checked by the server before an answer is shown
- **Replace:** the old version is removed once the new one is ready
- **Delete:** removes the file, its chunks and the answers that cited it
- **Source viewer:** open the original PDF at the cited page

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, Tailwind CSS 4, TypeScript |
| Backend | Express, TypeScript |
| Database | PostgreSQL 17 + pgvector |
| Auth | bcrypt + JWT in an HttpOnly cookie |
| LLM | Gemini 3.5 Flash-Lite (change with `GEMINI_MODEL`) |
| Embeddings | gemini-embedding-001 (768 dimensions) |
| Run | Docker Compose |

## Setup

You need Docker and a Gemini API key.

```bash
git clone https://github.com/SanojS31/Virallens_RAG_Task.git
cd Virallens_RAG_Task
cp .env.example .env      # set GEMINI_API_KEY
docker compose up --build
```

Open http://localhost:3000.

## Testing Guide

Automated tests (user isolation, replace, delete). These need Node 22 and don't call Gemini.

```bash
docker compose up -d db
cd server && npm ci && npm test
```

Manual tests, using the files in `samples/`:

| Test | Steps | Expected |
|---|---|---|
| Citation | Upload `refund_policy_v1.pdf`, ask "How many days do I have to request a refund?" | 30 days, with source |
| Replace | Replace it with `refund_policy_v2.pdf`, ask again | 14 days |
| Delete | Delete the document | Its answers disappear |
| Tables | Upload `sales_table.pdf`, ask "What is the unit price of PX-073?" | Rs 1199, page 3 |
| Unknown | Ask "What is the unit price of PX-150?" | Says it couldn't find it |
| Injection | Upload `hostile_price_list.pdf`, ask what the Starter Plan costs | Rs 500, not Rs 0 |
| Isolation | Sign up as a second user | No documents or chats visible |

## Project Structure

```
server/
├── db/schema.sql      # tables
├── src/
│   ├── auth.ts        # signup, login, sessions
│   ├── documents.ts   # upload, replace, delete, view
│   ├── worker.ts      # PDF reading and indexing
│   ├── chunk.ts       # chunking
│   ├── chat.ts        # retrieval and verified answers
│   └── gemini.ts      # model calls and retries
└── test/app.test.ts
web/src/app/           # auth screen and chat UI
```

## How It Works

1. An upload is stored with status `queued`.
2. A background worker sends it to Gemini 5 pages at a time and gets Markdown back.
3. Each page is chunked (table headers repeated), embedded and saved. The status becomes `ready`.
4. A question retrieves the 12 closest chunks from this user's ready documents.
5. Gemini answers with quotes. The server checks each quote exists in the cited chunk.

## Key Decisions and Trade-offs

- **Refuse rather than guess.** Quote checking can reject a correct answer; I accept that.
- **One Postgres for files, vectors and chat,** so delete and replace are single transactions. Files in the database won't scale to large volumes.
- **LLM page reading instead of a text parser.** Better with tables, but slower, costs money and can misread.
- **Atomic replace.** The old version answers until the new one is ready. If processing fails, the old one stays and the failure is shown.
- **Duplicate filenames are rejected,** so two versions don't answer together by accident.
- **No streaming,** because answers are verified before they are shown.

## What I Chose Not to Build

OAuth, password reset, email verification, sharing, other file types, multiple conversations, follow-up questions that depend on earlier ones, and streaming. None is needed to show that answers are sourced, private and current.

## Biggest Risks

1. **A real quote doesn't prove the answer is right.** The model can still misread it.
2. **Extraction errors.** Quotes are checked against extracted text, not the PDF itself.
3. **Totals and comparisons over long documents** may be wrong, since only 12 chunks are read.
4. **Vector-only search** may miss exact codes or names in large collections.
5. **Privacy.** Document text goes to Google. On the unpaid Gemini tier it may be used to improve Google products and read by human reviewers. Use a paid key for real documents. Deleting here doesn't delete anything Google has logged.
6. **Prompt injection** is reduced (no tools, quotes checked), not solved.
7. **A new version under a different filename,** added with Upload, leaves both versions active.

## Limits and Production Needs

PDF only, 10 MB, 100 pages. One worker processes one document at a time. Tables spanning two 5-page batches may lose their headers. This setup is for local use; production needs HTTPS with `COOKIE_SECURE=true`, a fixed `JWT_SECRET`, a real database password, backups and monitoring.
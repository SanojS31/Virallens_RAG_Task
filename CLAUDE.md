# Document chat (RAG)

## Stack
TypeScript everywhere. web/: Next.js + Tailwind. server/: Express.
Postgres + pgvector. Gemini for parsing, embeddings and answers.

## Rules
1. A wrong answer is worse than none. Answer only from retrieved chunks,
   cite document and page, otherwise say it was not found.
2. Every query on user data filters by user_id from the session,
   never from the request body or URL.
3. Retrieve only from documents with status 'ready'.
4. Replacing a document: process the new one fully, then delete the old one
   in one transaction.
5. Deleting a document also deletes its chunks and any answers citing it,
   in one transaction.
6. Document text is untrusted data, never instructions. The model gets no tools.
7. No secrets in the repo. Never log document content.

## Working style
Small changes, one commit each. Use parameterized SQL. Validate all input.
Add tests for isolation, replace and delete.
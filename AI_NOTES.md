# AI notes

## Setup
I used Claude in a chat (claude.ai), one stage at a time: I added the code,
ran it, and sent back errors. CLAUDE.md holds the project rules
agreed at the start. Most of the code is AI-generated.

## Where the AI was wrong
While adding an API proxy, Claude told me to replace web/next.config.ts. This
removed the Tailwind loader that create-next-app had generated. The server still
returned 200, but when I opened the page it had no styling. I sent Claude the
logs, it traced the cause, and restoring the loader fixed it.
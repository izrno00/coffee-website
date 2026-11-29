## Project context — read first

Before doing anything in this repo (planning, coding, reviewing or writing content), read these documents:

- [docs/PRD.md](docs/PRD.md) — what we're building, requirements, acceptance tests, milestones
- [docs/Tech.md](docs/Tech.md) — architecture, stack and implementation decisions
- [docs/UI-rules.md](docs/UI-rules.md) — design rules every page and component must follow
- For work on Mila (the chat): also [docs/Chat-roadmap.md](docs/Chat-roadmap.md) and the brief for your milestone in [docs/chat/](docs/chat/)

Follow them. If a task conflicts with these documents, ask the user before deviating, and update the relevant document when a decision changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

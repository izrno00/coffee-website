import { initBotId } from "botid/client/core";

// Vercel BotID (Tech.md 8.5): attaches the challenge headers to the chat's
// requests, which `checkBotId()` verifies in app/api/chat/route.ts. On Vercel
// no next.config wrapper is needed. Locally every request passes.
initBotId({ protect: [{ path: "/api/chat", method: "POST" }] });

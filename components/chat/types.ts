import type { getChatWidgetProps } from "@/lib/business/config";

/** The client-safe config the root layout passes to the widget (Tech.md 4.2). */
export type ChatConfig = ReturnType<typeof getChatWidgetProps>;
export type BotConfig = ChatConfig["bot"];
export type ChatLimits = ChatConfig["limits"];

/** Names and slugs for the page-aware greeting on `/shop/<slug>`. */
export type ProductName = { slug: string; name: string };

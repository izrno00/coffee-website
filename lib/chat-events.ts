/**
 * Window event that asks Mila's chat widget to open. Pages fire it (for
 * example "Chat with Mila" on /contact) and the widget listens for it once it
 * exists (M7). Until then the event has no listener.
 */
export const OPEN_CHAT_EVENT = "bb:open-chat";

export function openChat() {
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT));
}

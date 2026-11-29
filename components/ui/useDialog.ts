"use client";

import { useEffect, useRef, type MouseEvent } from "react";

/**
 * Drives a native `<dialog>` as a modal (UI-rules A8): `showModal()` gives the
 * focus trap, Esc and an inert background for free. Esc and clicks on the
 * backdrop call `onClose`; focus goes back to whatever opened the dialog.
 * Page scroll is locked in globals.css (`html:has(dialog:modal)`).
 */
export function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;

    const opener = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();

    // Esc (or the browser) closed it natively: keep our state in sync.
    // The `close` event is queued, so a close-then-reopen (e.g. React's dev
    // double effect) can deliver a stale one: ignore it if we're open again.
    const onNativeClose = () => {
      if (!dialog.open) onCloseRef.current();
    };
    dialog.addEventListener("close", onNativeClose);

    return () => {
      dialog.removeEventListener("close", onNativeClose);
      if (dialog.open) dialog.close();
      // Another modal took over (e.g. the cart opening as the product modal
      // closes): leave focus with it. Mila's chat doesn't count: it stays open
      // behind these dialogs (C3).
      if (document.querySelector("dialog:modal:not([data-chat])")) return;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  return {
    ref,
    // The dialog box is fully covered by its content, so a click that lands
    // on the dialog element itself is a click on the backdrop.
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (event.target === event.currentTarget) onCloseRef.current();
    },
  };
}

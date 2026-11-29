"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { useDialog } from "@/components/ui/useDialog";
import { InProductModalContext } from "./AddToCartPanel";

/**
 * Product detail as a modal over the current page (Tech.md 5), shown when
 * `/shop/[slug]` is reached by in-site navigation. Closing goes back in
 * history, so the URL returns to the page underneath. Full screen on phones.
 */
export function ProductModal({ titleId, children }: { titleId: string; children: ReactNode }) {
  const router = useRouter();
  const dialog = useDialog(true, () => router.back());

  return (
    <InProductModalContext value={true}>
      <dialog
        {...dialog}
        aria-labelledby={titleId}
        data-theme="light"
        className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-y-auto overscroll-contain bg-transparent scrollbar-thin backdrop:animate-fade-in backdrop:bg-inverse/60 open:grid sm:p-8"
      >
        <div className="relative m-auto w-full max-w-240 animate-pop-in bg-surface p-5 pt-16 text-ink-warm shadow-overlay max-sm:min-h-full sm:rounded-card sm:p-10">
          <button
            type="button"
            aria-label="Close"
            onClick={() => router.back()}
            className="absolute top-3 right-3 z-20 grid size-11 place-items-center rounded-full bg-surface-muted transition-colors duration-200 hover:bg-surface-muted-hover sm:top-4 sm:right-4"
          >
            <CloseIcon />
          </button>
          {children}
        </div>
      </dialog>
    </InProductModalContext>
  );
}

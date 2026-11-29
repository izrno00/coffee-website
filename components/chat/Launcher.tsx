"use client";

import Image from "next/image";
import type { Ref } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";

type LauncherProps = {
  ref: Ref<HTMLButtonElement>;
  avatar: string;
  label: string;
  /** The desktop panel is open: the launcher turns into "Minimize chat" (owner, C3). */
  expanded: boolean;
  unread: boolean;
  controls: string;
  onClick: () => void;
};

/** The 60px round button bottom-right with Mila's avatar and the unread dot (UI-rules A10). */
export function Launcher({ ref, avatar, label, expanded, unread, controls, onClick }: LauncherProps) {
  return (
    <button
      ref={ref}
      type="button"
      data-chat-hide
      aria-label={label}
      aria-controls={controls}
      aria-expanded={expanded}
      onClick={onClick}
      className="group chat-launcher-pos fixed z-40 grid size-15 place-items-center rounded-full bg-bot-accent text-on-inverse shadow-raised transition-transform duration-200 ease-out hover:-translate-y-0.5"
    >
      {expanded ? (
        <ChevronDownIcon className="size-7" />
      ) : (
        <Image src={avatar} alt="" width={60} height={60} unoptimized priority className="size-15 rounded-full" />
      )}
      {unread && !expanded && (
        <span className="absolute top-0.5 right-0.5 size-3.5 rounded-full bg-highlight ring-2 ring-surface" />
      )}
    </button>
  );
}

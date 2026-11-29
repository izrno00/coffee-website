/**
 * Three pulsing dots in Mila's bubble from send until her first words
 * (UI-rules A10). With reduced motion it reads "Mila is typing…" instead.
 */
export function TypingIndicator({ label }: { label: string }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-card rounded-tl-sm bg-background px-4 py-3">
      <span aria-hidden="true" className="typing-dots flex gap-1 motion-reduce:hidden">
        <span className="size-2 rounded-full bg-ink-warm-muted" />
        <span className="size-2 rounded-full bg-ink-warm-muted" />
        <span className="size-2 rounded-full bg-ink-warm-muted" />
      </span>
      <span className="sr-only text-small text-ink-warm-muted motion-reduce:not-sr-only">{label}</span>
    </div>
  );
}

const STAR_PATH =
  "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8L12 2.5Z";

/**
 * Five caramel stars, 128 × 24 (UI-rules B5). Caramel fails contrast as text on
 * oat, so the rating is given as a text alternative (B6).
 */
export function StarRow({ rating = 5 }: { rating?: number }) {
  return (
    <span role="img" aria-label={`Rated ${rating} out of 5`} className="flex gap-0.5 text-highlight">
      {Array.from({ length: 5 }, (_, index) => (
        <svg
          key={index}
          viewBox="0 0 24 24"
          width="24"
          height="24"
          aria-hidden="true"
          focusable="false"
          fill="currentColor"
        >
          <path d={STAR_PATH} />
        </svg>
      ))}
    </span>
  );
}

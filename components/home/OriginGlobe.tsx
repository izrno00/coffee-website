"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { geoDistance, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import landTopology from "world-atlas/land-110m.json";
import { CloseIcon } from "@/components/ui/icons";

export type GlobeOrigin = {
  slug: string;
  name: string;
  origin: string;
  summary: string;
  image: string;
  /** [longitude, latitude] */
  coordinates: [number, number];
  /** Country silhouette path in a 48 × 48 box. */
  outline: string;
};

/** One full turn every 60 seconds, spinning left to right. */
const SPIN_DEG_PER_SECOND = 6;
/** Tilt the globe so the view is centered on 15°N, like the design. */
const TILT = -15;
/** Start centered on Africa and Europe (the design's view). */
const START_ROTATION = -20;
/** Dots fade in over the last ~20° before the visible edge of the globe. */
const FADE_RADIANS = 0.35;
/** 44px touch/click target around each dot; the nearest dot wins when they overlap. */
const HIT_RADIUS = 22;

type DotPosition = { x: number; y: number; visibility: number };

const landTopo = landTopology as unknown as Topology<{ land: GeometryCollection }>;
const land = feature(landTopo, landTopo.objects.land);

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function OriginGlobe({ origins }: { origins: GlobeOrigin[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const positionsRef = useRef<DotPosition[]>([]);
  const rotationRef = useRef(START_ROTATION);
  const targetRef = useRef<number | null>(null);
  const pausedRef = useRef(false);

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [hovering, setHovering] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const popupId = useId();

  const selected = origins.find((origin) => origin.slug === selectedSlug) ?? null;
  const paused = hovering || focusWithin || selected !== null;

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Draw loop: the canvas is redrawn only when the rotation or size changes, and
  // dot positions are written straight to the DOM (no React render per frame).
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!wrap || !canvas || !context) return;

    const styles = getComputedStyle(wrap);
    const oceanColor = styles.getPropertyValue("--color-globe-ocean").trim();
    const landColor = styles.getPropertyValue("--color-globe-land").trim();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const projection = geoOrthographic().precision(0.4);
    const path = geoPath(projection, context);

    let size = 0;
    let pixelRatio = 1;
    let needsDraw = true;
    let frame = 0;
    let lastTime = performance.now();

    const resize = () => {
      size = wrap.clientWidth;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * pixelRatio);
      canvas.height = Math.round(size * pixelRatio);
      needsDraw = true;
    };

    const draw = () => {
      const radius = size / 2;
      projection.scale(radius).translate([radius, radius]).rotate([rotationRef.current, TILT]);

      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, size, size);
      context.beginPath();
      context.arc(radius, radius, radius, 0, Math.PI * 2);
      context.fillStyle = oceanColor;
      context.fill();
      context.beginPath();
      path(land);
      context.fillStyle = landColor;
      context.fill();

      const center: [number, number] = [-rotationRef.current, -TILT];
      origins.forEach((origin, index) => {
        const dot = dotRefs.current[index];
        const point = projection(origin.coordinates);
        if (!dot || !point) return;
        const visibility = clamp01(
          (Math.PI / 2 - geoDistance(origin.coordinates, center)) / FADE_RADIANS,
        );
        dot.style.transform = `translate(${point[0]}px, ${point[1]}px)`;
        dot.style.opacity = visibility.toFixed(3);
        positionsRef.current[index] = { x: point[0], y: point[1], visibility };
      });
    };

    const tick = (now: number) => {
      const seconds = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (targetRef.current !== null) {
        // Ease toward a dot that received keyboard focus while on the far side.
        const delta = ((targetRef.current - rotationRef.current + 540) % 360) - 180;
        if (Math.abs(delta) < 0.05 || reducedMotion.matches) {
          rotationRef.current = targetRef.current;
          targetRef.current = null;
        } else {
          rotationRef.current += delta * Math.min(1, seconds * 6);
        }
        needsDraw = true;
      } else if (!pausedRef.current && !reducedMotion.matches) {
        rotationRef.current = (rotationRef.current + SPIN_DEG_PER_SECOND * seconds) % 360;
        needsDraw = true;
      }

      if (needsDraw && size > 0) {
        draw();
        needsDraw = false;
      }
      frame = requestAnimationFrame(tick);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [origins]);

  // Touch: a tap anywhere outside the globe closes the popup and resumes spinning.
  useEffect(() => {
    if (!selectedSlug) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setSelectedSlug(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [selectedSlug]);

  /** Index of the visible dot nearest to a pointer position, or -1. */
  const findDotAt = (clientX: number, clientY: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return -1;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let nearest = -1;
    let nearestDistance = HIT_RADIUS;
    positionsRef.current.forEach((position, index) => {
      if (!position || position.visibility < 0.5) return;
      const distance = Math.hypot(position.x - x, position.y - y);
      if (distance <= nearestDistance) {
        nearest = index;
        nearestDistance = distance;
      }
    });
    return nearest;
  };

  /** True when a pointer position is on the planet itself, not the square box's corners. */
  const isOnPlanet = (clientX: number, clientY: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return false;
    const radius = rect.width / 2;
    return Math.hypot(clientX - rect.left - radius, clientY - rect.top - radius) <= radius;
  };

  // Pointer clicks and taps are hit-tested here (dot buttons ignore pointer events
  // so overlapping targets can't steal clicks); keyboard clicks reach the buttons.
  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-dot], [data-popup]")) return;
    if (!isOnPlanet(event.clientX, event.clientY)) return;
    const index = findDotAt(event.clientX, event.clientY);
    const slug = index >= 0 ? origins[index].slug : null;
    setSelectedSlug((current) => (slug === current ? null : slug));
  };

  // Mouse hover pauses the globe only while the cursor is over the circle (or the
  // popup). Moving into the corners counts as leaving: close the popup and resume.
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || !wrapRef.current) return;
    const overPopup = Boolean((event.target as HTMLElement).closest("[data-popup]"));
    const onPlanet = overPopup || isOnPlanet(event.clientX, event.clientY);

    setHovering(onPlanet);
    if (!onPlanet) setSelectedSlug(null);

    wrapRef.current.style.cursor =
      !overPopup && onPlanet && findDotAt(event.clientX, event.clientY) >= 0 ? "pointer" : "";
  };

  const bringIntoView = (origin: GlobeOrigin, index: number) => {
    const dot = dotRefs.current[index];
    if (dot && Number(dot.style.opacity) < 0.9) targetRef.current = -origin.coordinates[0];
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setFocusWithin(false);
      setSelectedSlug(null);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && selectedSlug) {
      const index = origins.findIndex((origin) => origin.slug === selectedSlug);
      setSelectedSlug(null);
      dotRefs.current[index]?.focus();
    }
  };

  return (
    <div
      ref={wrapRef}
      role="group"
      aria-label="Where our coffee grows"
      className="relative mx-auto aspect-square w-full max-w-138 lg:mr-0"
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          setHovering(false);
          setSelectedSlug(null);
        }
      }}
      onPointerMove={onPointerMove}
      onClick={onClick}
      onFocus={() => setFocusWithin(true)}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />

      {origins.map((origin, index) => {
        const isSelected = origin.slug === selectedSlug;
        return (
          <button
            key={origin.slug}
            ref={(element) => {
              dotRefs.current[index] = element;
            }}
            type="button"
            data-dot
            aria-label={`${origin.name}, ${origin.origin}`}
            aria-expanded={isSelected}
            aria-controls={isSelected ? popupId : undefined}
            onClick={() => setSelectedSlug(isSelected ? null : origin.slug)}
            onFocus={() => bringIntoView(origin, index)}
            className="pointer-events-none absolute -left-5.5 -top-5.5 grid size-11 place-items-center rounded-full opacity-0"
          >
            <span
              aria-hidden="true"
              style={{ animationDelay: `${-((index * 0.83) % 3.2)}s` }}
              className={`absolute size-3.5 rounded-full motion-safe:animate-dot-pulse ${
                isSelected ? "bg-on-inverse/20" : "bg-highlight/20"
              }`}
            />
            <span
              aria-hidden="true"
              className={`relative size-1 rounded-full transition-colors duration-200 ${
                isSelected ? "bg-on-inverse" : "bg-highlight"
              }`}
            />
          </button>
        );
      })}

      {selected && (
        <div
          id={popupId}
          data-popup
          className="absolute inset-x-0 top-1/2 mx-auto w-full max-w-102 -translate-y-1/2 lg:left-18 lg:right-auto lg:top-27 lg:mx-0 lg:translate-y-0"
        >
          <div key={selected.slug} className="relative animate-pop-in" data-theme="light">
            <Link
              href={`/shop/${selected.slug}`}
              scroll={false}
              className="flex gap-6 rounded-sm bg-surface py-6 pl-5 pr-5 text-ink shadow-raised sm:gap-9 sm:pl-7 sm:pr-7"
            >
              <Image
                src={selected.image}
                alt=""
                width={97}
                height={190}
                sizes="97px"
                className="h-32 w-auto shrink-0 object-contain sm:h-47.5"
              />
              <span className="flex min-w-0 flex-col">
                <span className="-mt-2 block text-h4 font-semibold">{selected.name}</span>
                <span className="block text-small-tight font-medium text-ink-muted">
                  {selected.summary}
                </span>
                <span className="mt-auto flex items-center gap-4 pt-3 sm:mb-4">
                  <svg
                    viewBox="0 0 48 48"
                    width="48"
                    height="48"
                    aria-hidden="true"
                    focusable="false"
                    className="size-12 shrink-0"
                  >
                    <path
                      d={selected.outline}
                      className="fill-surface-muted stroke-ink-muted"
                      strokeWidth={1}
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="text-small-tight">
                    <span className="block font-semibold">Country of origin</span>
                    <span className="block font-medium text-ink-muted">{selected.origin}</span>
                  </span>
                </span>
              </span>
            </Link>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setSelectedSlug(null)}
              className="absolute -right-3 -top-3 hidden size-11 place-items-center rounded-full bg-surface text-ink shadow-raised pointer-coarse:grid"
            >
              <CloseIcon />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import "server-only";

import { geoArea, geoMercator } from "d3-geo";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import countriesTopology from "world-atlas/countries-50m.json";

export type CountryOutline = {
  /** SVG path data, fitted into a `size` × `size` box. */
  d: string;
  size: number;
};

const topology = countriesTopology as unknown as Topology<{
  countries: GeometryCollection<{ name: string }>;
}>;
const countries = feature(topology, topology.objects.countries);

const outlineCache = new Map<string, CountryOutline>();

/**
 * Returns a small country silhouette (used in the globe popup, like the design's
 * country outline). Computed on the server so the 50m world data never ships to
 * the browser.
 */
export function getCountryOutline(countryCode: string, size = 48): CountryOutline {
  const key = `${countryCode}:${size}`;
  const cached = outlineCache.get(key);
  if (cached) return cached;

  const country = countries.features.find((f) => f.id === countryCode);
  if (!country || (country.geometry.type !== "Polygon" && country.geometry.type !== "MultiPolygon")) {
    throw new Error(`Unknown country code "${countryCode}" in world-atlas data.`);
  }

  const shape = withoutSmallIslands(country.geometry);
  const inset = 1;
  const projection = geoMercator().fitExtent(
    [
      [inset, inset],
      [size - inset, size - inset],
    ],
    shape,
  );

  // Draw each ring ourselves, simplified to the pixel grid. The 50m coastline
  // has far more detail than a 40–56 px icon can show, and that detail turned
  // thin islands (Indonesia) into a jagged smear under the 1.25 px stroke.
  let d = "";
  for (const polygon of shape.geometry.coordinates) {
    for (const ring of polygon) {
      const points = ring.flatMap((position) => {
        const point = projection(position as [number, number]);
        return point ? [point] : [];
      });
      const simplified = simplifyRing(points, SIMPLIFY_TOLERANCE_PX);
      if (simplified.length < 4) continue; // too small to draw
      d += `M${simplified.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}Z`;
    }
  }

  const outline = { d, size };
  outlineCache.set(key, outline);
  return outline;
}

/** Islands smaller than this share of the country's largest landmass are left out. */
const MIN_ISLAND_SHARE = 0.05;

/** Points closer than this to the simplified line are dropped (in output pixels). */
const SIMPLIFY_TOLERANCE_PX = 0.5;

type Point = [number, number];
type MultiPolygonFeature = Feature<MultiPolygon>;

/** Keeps a country's main landmasses: specks would only blur into the stroke. */
function withoutSmallIslands(geometry: Polygon | MultiPolygon): MultiPolygonFeature {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const areas = polygons.map((coordinates) => geoArea({ type: "Polygon", coordinates }));
  const largest = Math.max(...areas);

  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "MultiPolygon",
      coordinates: polygons.filter((_, index) => areas[index] >= largest * MIN_ISLAND_SHARE),
    },
  };
}

/** Douglas–Peucker on a closed ring, run on its two halves so the ring keeps its shape. */
function simplifyRing(points: Point[], tolerance: number): Point[] {
  if (points.length < 4) return points;
  const middle = Math.floor(points.length / 2);
  return [
    ...simplifyLine(points.slice(0, middle + 1), tolerance).slice(0, -1),
    ...simplifyLine(points.slice(middle), tolerance),
  ];
}

function simplifyLine(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;

  const [ax, ay] = points[0];
  const [bx, by] = points[points.length - 1];
  const length = Math.hypot(bx - ax, by - ay);

  let farthest = 0;
  let farthestIndex = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const distance =
      length === 0
        ? Math.hypot(px - ax, py - ay)
        : Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / length;
    if (distance > farthest) {
      farthest = distance;
      farthestIndex = i;
    }
  }

  if (farthest <= tolerance) return [points[0], points[points.length - 1]];
  return [
    ...simplifyLine(points.slice(0, farthestIndex + 1), tolerance).slice(0, -1),
    ...simplifyLine(points.slice(farthestIndex), tolerance),
  ];
}

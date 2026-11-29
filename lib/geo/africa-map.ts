import "server-only";

import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
// 110m detail is plenty at 456px (~25 KB of paths vs ~145 KB for 50m).
import countriesTopology from "world-atlas/countries-110m.json";

export type MapCountry = { code: string; d: string };
export type AfricaMap = { width: number; height: number; countries: MapCountry[] };

/** Mainland African countries plus Madagascar (ISO 3166-1 numeric). Small island states are left out, as in the design. */
const AFRICA = new Set([
  "012", "024", "204", "072", "854", "108", "120", "140", "148", "178", "180", "384",
  "262", "818", "226", "232", "748", "231", "266", "270", "288", "324", "624", "404",
  "426", "430", "434", "450", "454", "466", "478", "504", "508", "516", "562", "566",
  "646", "686", "694", "706", "710", "728", "729", "834", "768", "788", "800", "894",
  "716", "732",
]);
/** Features without an ISO code in world-atlas that belong on the map. */
const AFRICA_BY_NAME = new Set(["Somaliland"]);

const topology = countriesTopology as unknown as Topology<{
  countries: GeometryCollection<{ name: string }>;
}>;

let cache: AfricaMap | undefined;

/**
 * Africa drawn in the design's frame (456 × 492): one path per country so any
 * coffee origin can be highlighted. Computed on the server; only path strings
 * reach the page.
 */
export function getAfricaMap(): AfricaMap {
  if (cache) return cache;

  const width = 456;
  const height = 492;
  const all = feature(topology, topology.objects.countries);
  const features = all.features.filter(
    (f) => AFRICA.has(String(f.id)) || AFRICA_BY_NAME.has(f.properties?.name ?? ""),
  );
  const collection = { type: "FeatureCollection" as const, features };

  const projection = geoMercator().fitSize([width, height], collection);
  const path = geoPath(projection).digits(1);

  cache = {
    width,
    height,
    countries: features.map((f) => ({
      code: f.id ? String(f.id) : (f.properties?.name ?? ""),
      d: path(f) ?? "",
    })),
  };
  return cache;
}

/** Path of one country on the Africa map, for the green highlight. */
export function getAfricaCountryPath(countryCode: string): string {
  const country = getAfricaMap().countries.find((c) => c.code === countryCode);
  if (!country) {
    throw new Error(`Country ${countryCode} is not on the Africa map (featured coffees must be African).`);
  }
  return country.d;
}

import { fetchMSLPForLocationsSettled } from "@/lib/api/metar";
import { persistReadings } from "@/lib/data/pressure-history";
import { Location, PressureReading } from "@/types/location";

/**
 * Minimum time between background seeding runs. History is stored at hourly
 * resolution, so refreshing non-dashboard stations more often than this only
 * wastes NOAA requests (~330 KB each).
 */
export const BACKGROUND_SEED_INTERVAL_MS = 15 * 60 * 1000;

let lastSeedStartedAt = 0;
let seedInFlight = false;

/**
 * Fire-and-forget: fetch and persist history for stations not shown on the
 * dashboard, so their charts are populated when the user switches to them.
 * Throttled to one run per BACKGROUND_SEED_INTERVAL_MS and never overlaps.
 * Does not block the caller.
 */
export function seedLocationsInBackground(
  locations: Location[],
  start: string
): void {
  if (locations.length === 0 || seedInFlight) return;
  const now = Date.now();
  if (now - lastSeedStartedAt < BACKGROUND_SEED_INTERVAL_MS) return;

  lastSeedStartedAt = now;
  seedInFlight = true;

  fetchMSLPForLocationsSettled(locations, { start })
    .then((results) => {
      const readings = results
        .filter(
          (r): r is typeof r & { data: PressureReading } =>
            r.status === "success" && !!r.data
        )
        .map((r) => r.data);
      if (readings.length > 0) {
        return persistReadings(readings);
      }
    })
    .catch((err) => {
      console.warn("[Background fetch] Error seeding remaining locations:", err);
    })
    .finally(() => {
      seedInFlight = false;
    });
}

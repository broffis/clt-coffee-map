import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/data-licenses")({
  component: DataLicenses,
});

export function DataLicenses() {
  return (
    <main className="site-main">
      <p>
        <a href="/">Back to coffee shops</a>
      </p>
      <h1>Data licenses</h1>
      <h2>Shop and location data</h2>
      <p>
        Our directory uses reviewed and edited data from Overture Maps
        Foundation Places, including data available under{" "}
        <a href="https://cdla.dev/permissive-2-0/">CDLA Permissive 2.0</a> and{" "}
        <a href="https://www.apache.org/licenses/LICENSE-2.0">
          Apache License 2.0
        </a>
        . Some data comes from Foursquare. See the{" "}
        <a href="https://opensource.foursquare.com/places-notice-txt/">
          Foursquare notice
        </a>{" "}
        and{" "}
        <a href="https://docs.overturemaps.org/attribution/#places">
          Overture Places source details
        </a>
        .
      </p>
      <p>
        Some coordinates come from OpenStreetMap contributors. See the{" "}
        <a href="https://www.openstreetmap.org/copyright">
          OpenStreetMap copyright and license
        </a>
        .
      </p>
      <h2>Map</h2>
      <p>
        Map tiles include data from Stadia Maps, OpenMapTiles, and OpenStreetMap
        contributors. Attribution appears on the map.
      </p>
    </main>
  );
}

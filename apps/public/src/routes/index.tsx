import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  createDiscoveryShops,
  type DiscoveryFilters,
  type DiscoveryShop,
  filterDiscoveryShops,
  formatLocation,
  getNeighborhoods,
  type LocationFormat,
  type MapBounds,
  mapLocations,
  type ShopType,
} from "../discovery";
import { fallbackImage, showFallbackImage } from "../fallback-image";
import { MapView } from "../map-view";
import {
  loadPublicShops,
  type PublicHomeData,
} from "../public-data/public-home";
import { SuggestionForm } from "../suggestions/SuggestionForm";
import { submitSuggestionRequest } from "../suggestions/suggestion-client";

export const Route = createFileRoute("/")({
  loader: () => loadPublicShops(),
  component: Home,
});

export function Home() {
  return <Directory data={Route.useLoaderData()} />;
}

export function Directory({ data }: { data: PublicHomeData }) {
  const [search, setSearch] = useState("");
  const [neighborhoodId, setNeighborhoodId] = useState("");
  const [shopTypes, setShopTypes] = useState<readonly ShopType[]>([]);
  const [locationFormats, setLocationFormats] = useState<
    readonly LocationFormat[]
  >([]);
  const [mapBounds, setMapBounds] = useState<MapBounds | null>(null);
  const [limitToMap, setLimitToMap] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const shops = useMemo(
    () => (data.ok ? createDiscoveryShops(data.shops) : []),
    [data],
  );
  const activeBounds = limitToMap ? mapBounds : null;
  const filteredShops = useMemo(() => {
    const filters: DiscoveryFilters = {
      search,
      neighborhoodId,
      type: "",
      mapBounds: activeBounds,
      shopTypes,
      locationFormats,
    };
    return filterDiscoveryShops(shops, filters);
  }, [shops, search, neighborhoodId, activeBounds, shopTypes, locationFormats]);
  const neighborhoods = useMemo(() => getNeighborhoods(shops), [shops]);
  const locations = useMemo(() => mapLocations(filteredShops), [filteredShops]);

  if (!data.ok) {
    return (
      <main>
        <header className="site-header">
          <h1>CLT Coffee Map</h1>
          <p>Discover local coffee shops without creating an account.</p>
        </header>
        <div className="site-main">
          <p role="status">
            The directory is temporarily unavailable. Please try again later.
          </p>
          <SuggestionPanel />
        </div>
      </main>
    );
  }

  if (data.shops.length === 0) {
    return (
      <main>
        <header className="site-header">
          <h1>CLT Coffee Map</h1>
          <p>Discover local coffee shops without creating an account.</p>
        </header>
        <div className="site-main">
          <p>No published coffee shops are available yet.</p>
          <SuggestionPanel />
        </div>
      </main>
    );
  }

  return (
    <main>
      <header className="site-header">
        <p className="site-eyebrow">Charlotte, North Carolina</p>
        <h1>CLT Coffee Map</h1>
        <p>Discover local coffee shops without creating an account.</p>
      </header>
      <div className="site-main">
        <SuggestionPanel />
        <section className="filter-panel" aria-labelledby="filters-heading">
          <div className="filter-heading">
            <h2 id="filters-heading">Find a coffee shop</h2>
            <p>Explore by name, neighborhood, or type.</p>
          </div>
          <div className="directory-toolbar">
            <label>
              Search
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Shop or neighborhood"
              />
            </label>
            <label className="map-limit-control">
              Neighborhood
              <span className="select-control">
                <select
                  value={neighborhoodId}
                  onChange={(event) => setNeighborhoodId(event.target.value)}
                >
                  <option value="">All neighborhoods</option>
                  {neighborhoods.map((neighborhood) => (
                    <option key={neighborhood} value={neighborhood}>
                      {neighborhood}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          </div>
          <div className="classification-filters">
            <fieldset>
              <legend>Shop type</legend>
              {(
                [
                  ["roaster", "Roaster"],
                  ["cafe", "Cafe"],
                  ["bakery", "Bakery"],
                ] as const
              ).map(([value, label]) => (
                <label key={value}>
                  <input
                    type="checkbox"
                    checked={shopTypes.includes(value)}
                    onChange={() =>
                      setShopTypes((selected) =>
                        toggleSelection(selected, value),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Location format</legend>
              {(
                [
                  ["brick-and-mortar", "Brick-and-Mortar"],
                  ["mobile", "Mobile"],
                ] as const
              ).map(([value, label]) => (
                <label key={value}>
                  <input
                    type="checkbox"
                    checked={locationFormats.includes(value)}
                    onChange={() =>
                      setLocationFormats((selected) =>
                        toggleSelection(selected, value),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          </div>
          <label>
            <input
              type="checkbox"
              checked={limitToMap}
              onChange={(event) => setLimitToMap(event.target.checked)}
            />{" "}
            Limit results to the visible map area
          </label>
        </section>

        <div className="mobile-view-toggle">
          <button
            type="button"
            aria-pressed={mobileView === "list"}
            onClick={() => setMobileView("list")}
          >
            List
          </button>
          <button
            type="button"
            aria-pressed={mobileView === "map"}
            onClick={() => setMobileView("map")}
          >
            Map
          </button>
        </div>

        <section
          className="discovery-layout"
          data-mobile-view={mobileView}
          aria-label="Coffee shop discovery"
        >
          <div className="discovery-list">
            <div className="discovery-list-heading">
              <h2 id="directory-heading">Coffee shops</h2>
              <p>
                {filteredShops.length}{" "}
                {filteredShops.length === 1 ? "shop" : "shops"} found
              </p>
            </div>
            {filteredShops.length === 0 ? (
              <p role="status">No shops match these filters.</p>
            ) : (
              <ul>
                {filteredShops.map((shop) => (
                  <ShopCard
                    key={shop.id}
                    shop={shop}
                    selected={selectedShopId === shop.id}
                    onSelect={() => setSelectedShopId(shop.id)}
                  />
                ))}
              </ul>
            )}
          </div>
          <div className="discovery-map-panel">
            <div className="map-panel-heading">
              <h2>Map</h2>
              <span>{locations.length} mapped locations</span>
            </div>
            {locations.length === 0 ? (
              <div className="map-fallback">
                <p>
                  No filtered shops have fixed coordinates. Mobile coffee
                  businesses remain available in the list.
                </p>
              </div>
            ) : (
              <MapView
                locations={locations}
                selectedShopId={selectedShopId}
                onSelectShop={setSelectedShopId}
                onBoundsChange={setMapBounds}
              />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function SuggestionPanel() {
  return (
    <details className="suggestion-panel">
      <summary>Suggest a shop or correction</summary>
      <SuggestionForm submit={submitSuggestionRequest} />
    </details>
  );
}

function toggleSelection<T>(selected: readonly T[], value: T): readonly T[] {
  return selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value];
}

function ShopCard({
  shop,
  selected,
  onSelect,
}: {
  readonly shop: DiscoveryShop;
  readonly selected: boolean;
  readonly onSelect: () => void;
}) {
  return (
    <li
      className={`shop-card${selected ? " selected" : ""}`}
      onMouseEnter={onSelect}
    >
      {shop.thumbnail ? (
        <img
          className={
            shop.thumbnail.id === shop.details.logoPhotoId
              ? "shop-logo"
              : undefined
          }
          src={shop.thumbnail.src}
          srcSet={shop.thumbnail.srcSet}
          sizes="(min-width: 960px) 18rem, 100vw"
          width={shop.thumbnail.width}
          height={shop.thumbnail.height}
          alt={shop.thumbnail.alt}
          loading="lazy"
          decoding="async"
          onError={(event) => showFallbackImage(event.currentTarget)}
        />
      ) : (
        <img
          className="shop-placeholder"
          src={fallbackImage}
          alt=""
          width={1080}
          height={1080}
          loading="lazy"
          decoding="async"
        />
      )}
      <div className="shop-card-content">
        <h3>
          <Link to="/shops/$shopId" params={{ shopId: shop.id }}>
            {shop.name}
          </Link>
        </h3>
        <p>
          ({shop.locations.length}{" "}
          {shop.locations.length === 1 ? "location" : "locations"})
        </p>
        <p>Shop type: {shopTypeLabel(shop.details.type)}</p>
        {shop.locations.map((location) => (
          <p key={location.id}>
            <span>
              Location format: {locationFormatLabel(location.details.format)}
            </span>
            {formatLocation(location) && ` · ${formatLocation(location)}`}
          </p>
        ))}
      </div>
    </li>
  );
}

function shopTypeLabel(value: unknown): string {
  switch (value) {
    case "roaster":
      return "Roaster";
    case "cafe":
      return "Cafe";
    case "bakery":
      return "Bakery";
    default:
      return "Not classified";
  }
}

function locationFormatLabel(value: unknown): string {
  switch (value) {
    case "brick-and-mortar":
      return "Brick-and-Mortar";
    case "mobile":
      return "Mobile";
    default:
      return "Not classified";
  }
}

import { Link } from "@clt-coffee/ui/link";

export function DataAttribution() {
  return (
    <footer className="site-footer">
      <p>
        Location data includes{" "}
        <Link href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </Link>
        , available under the{" "}
        <a href="https://opendatacommons.org/licenses/odbl/1-0/">
          Open Database License
        </a>
        , and data from the{" "}
        <a href="https://overturemaps.org/">Overture Maps Foundation</a>. See{" "}
        <a href="https://docs.overturemaps.org/attribution/">
          Overture attribution details
        </a>
        . <a href="/data-licenses">Data licenses</a>.
      </p>
    </footer>
  );
}

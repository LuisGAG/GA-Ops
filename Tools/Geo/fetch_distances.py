import argparse
import json
import os
import time
import unicodedata
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

IBGE_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/estados/{uf}/municipios"
ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"

BATCHES = {
    "1A": ["MT", "MS", "PR"],
    "1B": ["SP", "MG", "RJ", "ES"],
    "1C": ["GO", "DF", "BA"],
    "1D": ["SC", "AM", "TO"],
    "2": [
        "RS", "AC", "AL", "AP", "CE", "MA", "PA",
        "PB", "PE", "PI", "RN", "RO", "RR", "SE",
    ],
}

class NoRouteError(Exception):
    """Resposta da Routes API sem rotas válidas."""


def normalize_text(value: str) -> str:
    ascii_str = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return " ".join(ascii_str.lower().split())


def http_json(url: str, payload: dict | None = None, headers: dict | None = None) -> dict:
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    req_headers = {"Content-Type": "application/json"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, data=data, headers=req_headers)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_municipalities(uf: str) -> list[dict]:
    return http_json(IBGE_URL.format(uf=uf))


def compute_route(origin: str, city: str, uf: str, api_key: str) -> tuple[int, int]:
    payload = {
        "origin": {"address": origin},
        "destination": {"address": f"{city}, {uf}, Brasil"},
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_UNAWARE",
    }
    headers = {
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
    }
    res = http_json(ROUTES_URL, payload=payload, headers=headers)
    if "error" in res:
        raise NoRouteError(f"API error para {city}/{uf}: {res['error']}")

    routes = res.get("routes") or []
    if not routes:
        raise NoRouteError(f"Sem rota para {city}/{uf}: {res}")

    route = routes[0]
    if "distanceMeters" not in route:
        return 0, 0

    km = round(route["distanceMeters"] / 1000)
    duration_raw = str(route.get("duration", "0s")).rstrip("s")
    duration_sec = int(float(duration_raw)) if duration_raw else 0
    minutes = round(duration_sec / 60)
    return km, minutes


def load_cache(path: Path) -> dict:
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def save_cache(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp_path.replace(path)


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch road distance cache from an origin city.")
    parser.add_argument("--origin", default="Passo Fundo, RS, Brasil")
    parser.add_argument("--batch", choices=list(BATCHES.keys()), default="1A")
    parser.add_argument("--limit", type=int, default=10, help="Max new municipalities per run (0 = no limit)")
    parser.add_argument("--sleep", type=float, default=0.15)
    parser.add_argument("--cache", type=Path, default=Path("Geo/cache_distances.json"))
    parser.add_argument("--dry-run", action="store_true", help="Fetch IBGE list only, no Google API calls")
    parser.add_argument(
        "--missing",
        default=None,
        help="Arquivo JSON para municípios sem rota (padrão: missing_routes.json ao lado do cache)",
    )

    args = parser.parse_args()

    api_key = os.environ.get("GOOGLE_MAPS_API_KEY", "").strip()
    if not args.dry_run and not api_key:
        raise SystemExit("Set GOOGLE_MAPS_API_KEY in the environment or pass --dry-run.")

    cache = load_cache(args.cache)
    cache_path = Path(args.cache)
    missing_path = Path(args.missing) if args.missing else cache_path.with_name("missing_routes.json")
    missing = json.loads(missing_path.read_text(encoding="utf-8")) if missing_path.exists() else {}

    processed = 0

    pending = [
        (uf, muni)
        for uf in BATCHES[args.batch]
        for muni in get_municipalities(uf)
        if str(muni["id"]) not in cache and str(muni["id"]) not in missing
    ]
    total_pending = len(pending) if not args.limit else min(len(pending), args.limit)
    idx = 0

    for uf in BATCHES[args.batch]:
        municipalities = get_municipalities(uf)
        for muni in municipalities:
            ibge_code = str(muni["id"])
            if ibge_code in cache or ibge_code in missing:
                continue

            city_name = muni["nome"]
            idx += 1
            print(f"\r[{idx}/{total_pending}] {uf} - {city_name:<35}", end="", flush=True)

            if args.dry_run:
                processed += 1
            else:
                try:
                    km, duration_min = compute_route(args.origin, city_name, uf, api_key)
                except NoRouteError as exc:
                    missing[ibge_code] = {
                        "ibge": ibge_code,
                        "uf": uf,
                        "city": city_name,
                        "lookup_key": f"{uf}|{normalize_text(city_name)}",
                        "origin": args.origin,
                        "reason": str(exc),
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    }
                    cache.pop(ibge_code, None)
                    print(f"\n[MISS] {uf}/{city_name} ({ibge_code}): {exc}")
                else:
                    cache[ibge_code] = {
                        "ibge": ibge_code,
                        "uf": uf,
                        "city": city_name,
                        "lookup_key": f"{uf}|{normalize_text(city_name)}",
                        "origin": args.origin,
                        "km": km,
                        "duration_min": duration_min,
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    }
                    missing.pop(ibge_code, None)

                processed += 1
                if processed % 25 == 0:
                    save_checkpoints(cache_path, cache, missing_path, missing)
                time.sleep(args.sleep)

            if args.limit and processed >= args.limit:
                if not args.dry_run:
                    save_checkpoints(cache_path, cache, missing_path, missing)
                print(
                    f"\nCheckpoint reached ({processed} items). "
                    f"Cache entries: {len(cache)} | Missing: {len(missing)}"
                )
                return

    if not args.dry_run:
        save_checkpoints(cache_path, cache, missing_path, missing)
    print(
        f"\nBatch {args.batch} finished. New items: {processed}. "
        f"Cache entries: {len(cache)} | Missing: {len(missing)}"
    )


def save_checkpoints(cache_path: Path, cache: dict, missing_path: Path, missing: dict) -> None:
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
    missing_path.write_text(json.dumps(missing, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()

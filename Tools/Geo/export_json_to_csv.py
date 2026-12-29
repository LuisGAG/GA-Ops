r"""
Exporta o cache de distâncias (JSON) e/ou pendências (missing_routes.json) para CSV
compatível com Excel (UTF-8 BOM, separador ';').
Por padrão, lê e grava em Geo/Output/.

Como usar (a partir da pasta Tools/):
  1. Tudo junto em um único CSV (padrão -> Geo/Output/cache_km_pf.csv):
     python .\Geo\export_json_to_csv.py

  2. Apenas o cache com rota (ignora missing):
     python .\Geo\export_json_to_csv.py --mode cache --out .\Geo\Output\cache_km_pf.csv

  3. Apenas as pendências (missing_routes.json) para revisão manual:
     python .\Geo\export_json_to_csv.py --mode missing --out .\Geo\Output\missing_routes.csv

  4. Gerar os dois CSVs de uma vez (cache + missing separados):
     python .\Geo\export_json_to_csv.py --mode cache --out .\Geo\Output\cache_km_pf.csv --missing-out .\Geo\Output\missing_routes.csv

  5. Caminhos personalizados:
     python .\Geo\export_json_to_csv.py --cache .\Geo\Output\cache_distances.json --missing .\Geo\Output\missing_routes.json --mode all --out .\Geo\Output\export_all.csv
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

FIELDNAMES = [
    "ibge",
    "uf",
    "city",
    "lookup_key",
    "km",
    "duration_min",
    "status",
    "origin",
    "reason",
    "updated_at",
]


def load_json_dict(path: Path) -> dict:
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    return data if isinstance(data, dict) else {}


def rows_from_cache(cache: dict) -> list[dict]:
    rows: list[dict] = []
    for key, entry in cache.items():
        if not isinstance(entry, dict):
            continue
        rows.append(
            {
                "ibge": entry.get("ibge", key),
                "uf": entry.get("uf", ""),
                "city": entry.get("city", ""),
                "lookup_key": entry.get("lookup_key", ""),
                "km": entry.get("km", ""),
                "duration_min": entry.get("duration_min", ""),
                "status": "ok",
                "origin": entry.get("origin", ""),
                "reason": "",
                "updated_at": entry.get("updated_at", ""),
            }
        )
    return rows


def rows_from_missing(missing: dict) -> list[dict]:
    rows: list[dict] = []
    for key, entry in missing.items():
        if not isinstance(entry, dict):
            continue
        rows.append(
            {
                "ibge": entry.get("ibge", key),
                "uf": entry.get("uf", ""),
                "city": entry.get("city", ""),
                "lookup_key": entry.get("lookup_key", ""),
                "km": "",
                "duration_min": "",
                "status": "missing",
                "origin": entry.get("origin", ""),
                "reason": entry.get("reason", ""),
                "updated_at": entry.get("updated_at", ""),
            }
        )
    return rows


def write_csv(path: Path, rows: list[dict], delimiter: str) -> None:
    rows.sort(key=lambda r: (str(r["uf"]), str(r["city"]), str(r["ibge"])))
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDNAMES, delimiter=delimiter)
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Export Geo distance cache and/or missing routes to CSV.")
    parser.add_argument("--cache", type=Path, default=Path("Geo/Output/cache_distances.json"))
    parser.add_argument("--missing", type=Path, default=None, help="Default: missing_routes.json next to cache")
    parser.add_argument(
        "--mode",
        choices=["all", "cache", "missing"],
        default="all",
        help="What to export to --out: 'all' (default), 'cache' only, or 'missing' only",
    )
    parser.add_argument("--out", type=Path, default=Path("Geo/Output/cache_km_pf.csv"))
    parser.add_argument(
        "--missing-out",
        type=Path,
        default=None,
        help="Optional separate CSV path (e.g. Geo/Output/missing_routes.csv) in the same run",
    )
    parser.add_argument("--delimiter", default=";", help="CSV delimiter (default: ';')")
    args = parser.parse_args()

    missing_path = args.missing if args.missing else args.cache.with_name("missing_routes.json")
    cache = load_json_dict(args.cache) if args.mode in ("all", "cache") else {}
    missing = (
        load_json_dict(missing_path)
        if (args.mode in ("all", "missing") or args.missing_out is not None)
        else {}
    )

    if args.mode == "all":
        main_rows = rows_from_cache(cache) + rows_from_missing(missing)
    elif args.mode == "cache":
        main_rows = rows_from_cache(cache)
    else:
        main_rows = rows_from_missing(missing)

    write_csv(args.out, main_rows, args.delimiter)
    print(f"Exported {len(main_rows)} rows ({args.mode}) -> {args.out}")

    if args.missing_out is not None:
        missing_rows = rows_from_missing(missing)
        write_csv(args.missing_out, missing_rows, args.delimiter)
        print(f"Exported {len(missing_rows)} rows (missing) -> {args.missing_out}")


if __name__ == "__main__":
    main()
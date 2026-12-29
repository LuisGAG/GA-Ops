# Geo

Utilities and cache pipelines for cross-referencing municipalities across the country and computing road distances state by state to a target origin city using the Google Routes API (Compute Routes Essentials).

## Scope

- State-by-state municipality catalogs and normalization keys.
- Batch distance calculation scripts with resume/checkpoint support and quota controls.
- Cached distance datasets (`JSON` / `SQLite` / export tables) designed to feed both spreadsheets and offline-first web tools.

## How it works

1. **Municipality catalog (`IBGE`):** loads state batches (`1A`, `1B`, `1C`, `1D`, `2`) and normalizes municipality names/codes for consistent lookup keys.
2. **Resume & deduplication:** reads existing `cache_distances.json` and `missing_routes.json` before calling the API so already-processed IBGE codes are skipped.
3. **Distance calculation (`fetch_distances.py`):** queries the Google Routes API from `--origin` (default: `Passo Fundo, RS, Brasil`) with `--sleep` pacing, handles zero/missing route fields safely, and isolates unreachable or non-road municipalities (such as fluvial/island cities) in `missing_routes.json`.
4. **Checkpoints:** persists progress periodically (every 25 items), on `--limit` checkpoints, and at the end of each batch.

## Usage

```powershell
python -m py_compile .\Geo\fetch_distances.py
python .\Geo\fetch_distances.py --batch 1A --limit 5 --dry-run

$env:GOOGLE_MAPS_API_KEY="YOUR_KEY"
python .\Geo\fetch_distances.py --batch 1A --limit 0 --cache .\Geo\cache_distances.json
Remove-Item Env:GOOGLE_MAPS_API_KEY
```

## WARNING

- Authentication uses `GOOGLE_MAPS_API_KEY` via environment variables; keep API keys and billing credentials out of the repository.
- Large generated caches or raw API responses (such as `cache_distances.json` and `missing_routes.json`) can be ignored or partitioned by batch as needed.
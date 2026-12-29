# Geo

Utilitários e pipelines de cache para cruzar municípios do país e calcular distâncias rodoviárias estado a estado até uma cidade de origem usando a Google Routes API (*Compute Routes Essentials*).

## Escopo

- Catálogos de municípios por UF e chaves de normalização.
- Scripts de cálculo em lote com suporte a retomada/checkpoint e controle de cota.
- Bases de cache de distâncias (`JSON` / `SQLite` / tabelas exportadas) pensadas para alimentar tanto planilhas quanto ferramentas web *offline-first*.

## Como funciona

1. **Catálogo de municípios (`IBGE`):** carrega os lotes por estado (`1A`, `1B`, `1C`, `1D`, `2`) e normaliza nomes/códigos para manter chaves de consulta consistentes.
2. **Retomada e deduplicação:** lê os arquivos `cache_distances.json` e `missing_routes.json` existentes antes de chamar a API, pulando códigos IBGE já processados.
3. **Cálculo de distâncias (`fetch_distances.py`):** consulta a Google Routes API a partir de `--origin` (padrão: `Passo Fundo, RS, Brasil`) com intervalo `--sleep`, trata rotas zeradas ou campos ausentes com segurança e isola municípios sem rota terrestre contínua (como áreas fluviais ou insulares) em `missing_routes.json`.
4. **Checkpoints:** salva o progresso periodicamente (a cada 25 itens), nos limites de `--limit` e ao final de cada lote.

## Uso

```powershell
python -m py_compile .\Geo\fetch_distances.py
python .\Geo\fetch_distances.py --batch 1A --limit 5 --dry-run

$env:GOOGLE_MAPS_API_KEY="SUA_CHAVE"
python .\Geo\fetch_distances.py --batch 1A --limit 0 --cache .\Geo\cache_distances.json
Remove-Item Env:GOOGLE_MAPS_API_KEY
```

## ATENÇÃO

- A autenticação usa `GOOGLE_MAPS_API_KEY` via variável de ambiente; mantenha chaves de API e credenciais de faturamento fora do repositório.
- Caches grandes gerados ou respostas brutas da API (como `cache_distances.json` e `missing_routes.json`) podem ser ignorados ou particionados por lote conforme a necessidade.
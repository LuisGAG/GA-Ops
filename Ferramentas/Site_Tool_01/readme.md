# Site_Tool_01

Custom quotation web tool (planned as an offline-first PWA) built around structured input rules, deterministic normalization, and duplicate/follow-up triage.

## Quotation & Formatting Rules

- **Input schema (v1.33):** 31 input columns (`C:AG`, from `Cliente` to `Orçamento Enviado (R$)`). Exclude calculated/formula columns, totals, diffs, cost breakdowns, and conditional formatting metadata from export blocks.
- **Empty values:** Emit real blanks (contiguous `;` separators, never literal `""`) when information is missing to reduce spreadsheet calculation load.
- **Geometry normalization:** Normalize dimensions first so `Largura (L)` holds the smaller value and `Comprimento (C)` holds the larger value. Default `Altura (H)` to `6` when omitted; default `Qtd` to `1` for new quotes while preserving historical values.
- **Identification, dates & status:** Keep `Obs` before `Montagem (SIM/NÃO)` with no `;` characters. Restrict `Status` to the 8 v1.33 values (`Fechado`, `Negociando`, `Retornar`, `Orçando`, `Sem resposta 1º contato`, `Sem resposta 2º contato`, `Sem resposta 3º contato`, `Perdido`) or blank for legacy rows without status.
- **Closures, flashing & drainage:** Explicit customer specifications always override defaults. Set `Fechamento Largura (1/2)` and `Fechamento Comprimento (1/2)` to `2` when both are blank **and** `Placa Pré-Moldada (h)` or `Isolamento Lateral (LISO/SAND/SEMI)` is present (without an explicit open-shed request); otherwise leave blank. Auto-fill `Portão (m)` with `10` only when both closures are `2` and the gate field is blank. Apply a `max` floor on `Calha (1/2)` relative to `Platibanda Comprim (1/2)` unless explicitly stated otherwise.
- **Materials, add-ons & pricing:** Populate `Piso (S/N)`, `Lanternim (S/N)`, `Telha Sanduíche (LISO/SAND/SEMI)`, and `Isolamento Lateral (LISO/SAND/SEMI)` only when mentioned. Format monetary values with decimal comma and no thousands separator or currency symbol (e.g., `5000,00`).
- **Variations & options:** Expand multiple options or `ou` variations into one row per option; keep `1º Contato` (new lead) or `Retorno` (repeat lead) on the first row and `Variação` on additional rows in the same batch.
- **Duplicate triage (outside CSV):** Match primarily by normalized `Telefone` + `UF` (fallback `Cliente` + `Cidade` + `UF`). For equal quote values, report outside the CSV, keep the earliest `1º Contato`, reference the latest quote date in triage without overwriting `Orçamento`, and use the latest `Próximo Contato`. For conflicting values on the same quote, alert outside the CSV with values/dates and ask how to proceed.

## Public Repository Hygiene

Keep real lead histories, exports, and local database snapshots out of Git.
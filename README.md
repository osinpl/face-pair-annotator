# Face Pair Annotator

Wielodostepowa aplikacja webowa do anotacji par obrazow (oryginal + zmodyfikowany)
zoptymalizowana pod szybkosc pracy (skroty klawiszowe, tryb pelnoekranowy, kontrola
obrazu). Workflow: anotacja -> recenzja. Schemat zadania konfigurowalny przez plik
JSON. Eksport do JSON w stylu COCO.

## Stack

- Frontend: React + TypeScript + Vite, Konva (canvas), Zustand, TanStack Query, Tailwind.
- Backend: Node + Express + TypeScript, Prisma ORM, JWT, Zod.
- Baza: SQLite w pierwszej implementacji, z przelaczeniem na PostgreSQL w produkcji.

Monorepo (npm workspaces): `apps/web`, `apps/server`, `packages/shared`.
Caly projekt jest samowystarczalny i przenosny — mozna przeniesc katalog w inne
miejsce bez modyfikacji (sciezki wzgledne / przez `.env`).

## Wymagania

- Node.js >= 18 (testowane na 24), npm >= 9.

## Szybki start

```bash
# 1. Zaleznosci (z korzenia repo)
npm install

# 2. Konfiguracja srodowiska
cp .env.example apps/server/.env   # (jesli brak) — wartosci domyslne dzialaja od razu

# 3. Pakiet wspoldzielony (typy)
npm run build --workspace @fpa/shared

# 4. Baza danych: migracja + seed (uzytkownicy + przykladowe pary)
npm run db:migrate
npm run db:seed
# (po npm install klient Prisma generuje sie automatycznie przez postinstall)

# 5. Uruchomienie (API :4000, web :5173)
npm run dev
```

`npm run dev` zwalnia porty 4000 i 5173 (stare procesy po przerwaniu Ctrl+C) i buduje
`@fpa/shared` przed startem. Frontend zawsze nasluchuje na **http://localhost:5173**
(`strictPort` — jesli port zajety, Vite przerwie start zamiast przechodzic na 5174).

Otworz http://localhost:5173 i zaloguj sie:

- `annotator@example.com` / `password` — anotator
- `reviewer@example.com` / `password` — recenzent
- `admin@example.com` / `password` — admin

### Pusta strona lub „Internal Server Error” na :5173

Zwykle dziala stary, uszkodzony proces Vite na porcie 5173, a nowy dev startuje na
5174/5175. Uruchom ponownie `npm run dev` z korzenia repo (skrypt `dev:kill-ports` to
naprawia). Jesli problem zostaje:

```bash
npm run dev:kill-ports
rm -rf node_modules apps/web/node_modules apps/web/.vite
npm install
npm run dev
```

## Dane wejsciowe (pary obrazow)

Obrazy leza w katalogu wskazanym przez `DATA_DIR` (domyslnie `apps/server/data/images`).
Import datasetu (ekran "Datasety", rola admin/reviewer) obsluguje dwie metody:

### 1. Upload pliku ZIP (zalecane)

Wgraj archiwum `.zip` ze struktura: jeden katalog na pare obrazow, a w nim pliki
`original.*` i `modified.*` (dowolne rozszerzenie obrazu). Opcjonalnie `meta.json`
w katalogu pary (scalany do metadanych pary). Przyklad:

```
00001/
  original.png
  modified.png
  meta.json        # opcjonalnie, np. {"note": "..."}
00002/
  original.jpg
  modified.jpg
...
0000n/
  ...
```

Pary sa sortowane naturalnie wg nazwy katalogu (00001, 00002, ... 00010). Archiwum jest
rozpakowywane do `DATA_DIR/<slug-nazwy>-<timestamp>/` (z zabezpieczeniem przed zip-slip).
Limit rozmiaru ustawia `MAX_UPLOAD_BYTES` (domyslnie 2 GB).

### 2. Z katalogu serwera

Wskaz podkatalog w `DATA_DIR`. Parowanie przez:

- Konwencje nazw: `<id>_original.<ext>` + `<id>_modified.<ext>` (rozpoznawane sufiksy:
  original/orig/src/real/a oraz modified/mod/distorted/fake/edited/gen/b).
- Manifest `JSON` (lista `{ "original": ..., "modified": ... }`) lub `CSV`
  (kolumny `original,modified`).

Seed generuje przykladowy dataset (`sample/`) z 3 parami SVG.

> `npm run db:seed` dziala jak **reset stanu**: kasuje wszystkie anotacje (wraz z
> regionami i recenzjami) oraz wszystkie przydzialy par dla kazdego datasetu w
> systemie, po czym odtwarza dataset `sample` i przypisuje go anotatorowi.
> Datasety i pary wgrane wczesniej (np. z ZIP) pozostaja, ale traca przydzialy.

## Przelaczenie na PostgreSQL (produkcja)

W `apps/server/prisma/schema.prisma` zmien:

```prisma
datasource db {
  provider = "postgresql"   // bylo "sqlite"
  url      = env("DATABASE_URL")
}
```

oraz w `.env` ustaw `DB_PROVIDER=postgresql` i `DATABASE_URL` na connection string
Postgresa. Nastepnie `npm run db:migrate`. Model danych nie uzywa natywnych enumow ani
typu Json (statusy/role jako String, JSON jako String), wiec migracja jest bezposrednia.

## Panel administratora — uzytkownicy

Dostepny po zalogowaniu jako **ADMIN** (zakladka „Uzytkownicy” w menu).

- **Tworzenie konta** — email, nazwa, haslo (min. 8 znakow), rola (`ANNOTATOR`, `REVIEWER`, `ADMIN`).
- **Edycja** — zmiana nazwy, emaila, roli.
- **Reset hasla** — ustawienie nowego hasla przez administratora.
- **Dezaktywacja** — konto pozostaje w bazie (historia anotacji i recenzji), ale uzytkownik nie moze sie zalogowac; aktywna sesja JWT jest odrzucana po kolejnym zapytaniu API.

Ograniczenia: administrator nie moze dezaktywowac siebie; nie mozna usunac ostatniego aktywnego administratora (zmiana roli lub dezaktywacja).

Recenzent (`REVIEWER`) widzi na liscie `/users` tylko **aktywnych** uzytkownikow (np. przy przypisywaniu zespolu w Datasety).

Endpointy (tylko ADMIN, poza `GET /users` dla REVIEWER):

| Metoda | Sciezka | Opis |
|--------|---------|------|
| `POST` | `/users` | Nowy uzytkownik |
| `PATCH` | `/users/:id` | Edycja profilu |
| `PATCH` | `/users/:id/password` | Reset hasla |
| `PATCH` | `/users/:id/active` | Aktywacja / dezaktywacja |

## Workflow wielu anotatorow (multi-rater)

Kazdy dataset moze miec **zespol anotatorow** (`DatasetAnnotator`). Przypisanie
zespołu tworzy te same pary pracy dla kazdego czlonka (`Assignment` per para × user).

### Przypisanie zespolu

Ekran „Datasety” → sekcja „Przypisz zespol do datasetu”. Wybierz dataset,
zaznacz wielu anotatorow i liczbe par (pierwsze N po kolejnosci). Endpoint:
`POST /datasets/:datasetId/assign-team` z `{ userIds[], count?, pairIds? }`.

Stary endpoint `POST /datasets/assign` (jeden `userId`) nadal dziala — deleguje
do assign-team.

### Postep datasetu

`GET /datasets/:id/progress` zwraca m.in. `status` (`NOT_CONFIGURED` |
`IN_PROGRESS` | `COMPLETED`), pasek postepu (% par z pelnym zestawem N zatwierdzonych
ocen), statystyki per uzytkownik oraz liste niepelnych par.

Para jest **kompletna**, gdy kazdy czlonk zespolu ma anotacje `APPROVED` dla tej pary.
Dataset jest **ukonczony**, gdy wszystkie pary w zakresie sa kompletne.

### Kolejka anotatora

`POST /assignments/auto` zwraca nastepna pare **tylko z wlasnych przydzialow**
(`PENDING` / `IN_PROGRESS` / `REJECTED`). Nie tworzy juz globalnie wolnych par.
Opcjonalny filtr: `?datasetId=...`.

## Eksport (schema v2)

Ekran „Datasety” → „Eksport JSON” przy datasecie. **Wymagany `datasetId`.**

Eksport zawiera wylacznie pary z **pelnym zestawem N zatwierdzonych ocen** (N = liczba
czlonkow zespolu). Pozostale trafiaja do `export_report.incomplete_pairs`.

```json
{
  "info": { "schema_version": 2, "dataset_id": "..." },
  "export_report": {
    "expected_raters": 3,
    "exported_pairs": 120,
    "skipped_pairs": 15,
    "incomplete_pairs": [{ "pair_id": "...", "approved_count": 2, "missing_authors": ["a@x.com"] }]
  },
  "pairs": [{
    "pair_id": "...",
    "rater_count": 3,
    "ratings": [{ "author": "...", "author_id": "...", "has_differences": true, "regions": [...] }]
  }],
  "annotations": [{ "pair_id": "...", "rating_author_id": "...", "bbox": [...] }]
}
```

Po pobraniu pliku UI pokazuje modal z podsumowaniem raportu (wyeksportowane vs pominiete pary).

## Eksport (poprzedni format)

Wczesniejsze wersje eksportowaly po jednym wpisie per anotacja bez grupowania ocen.
Od `schema_version: 2` oceny sa grupowane w `ratings[]` wewnatrz kazdej pary.

## Konfiguracja schematu zadania

`config/task-schema.json` definiuje kroki, skale naturalnosci, liste regionow twarzy,
katalog emocji, tag jakosci i skroty. Zmiana nie wymaga modyfikacji kodu.

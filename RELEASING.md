# Publikowanie aktualizacji Shadow Browser

## Pierwsze wydanie

1. Utwórz publiczne repozytorium GitHub i umieść w nim projekt. Publiczny dostęp jest potrzebny, aby zainstalowana aplikacja mogła pobierać wydania bez tokena.
2. Nie dodawaj `node_modules`, `dist` ani plików `.env`.
3. Wersja aplikacji w `package.json` i `package-lock.json` musi odpowiadać tagowi wydania. Obecna wersja to `1.0.1`.
4. Utwórz i wypchnij tag `v1.0.1`. Workflow GitHub Actions zbuduje instalator Windows i przygotuje szkic wydania.
5. Sprawdź szkic w sekcji GitHub Releases i opublikuj go. Dopiero opublikowane wydanie będzie dostępne dla aplikacji.

## Kolejne wydania

Zwiększ wersję w obu plikach `package.json` i `package-lock.json`, wypchnij kod, a następnie utwórz tag `vX.Y.Z` zgodny z wersją. Workflow ponownie przygotuje szkic do sprawdzenia i opublikowania.

Po opublikowaniu wydania Shadow sprawdza aktualizacje przy uruchomieniu oraz co sześć godzin. Pobraną aktualizację instaluje po zamknięciu przeglądarki.

Zatwierdzenie wpisu w lokalnej Strefie właściciela publikuje opis w „Co nowego”; nie publikuje plików programu. Publikację właściwego wydania zatwierdza się w GitHub Releases.

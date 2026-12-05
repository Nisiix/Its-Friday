---
name: collaudo
description: Metodo di collaudo di It's Friday. Usala quando provi una funzione aggiunta o modificata, scrivi un test o devi dare un verdetto SUPERATO / NON SUPERATO.
---

# Collaudo di It's Friday

## 1. Capire cosa è cambiato
- Leggi la differenza (`git diff origin/main...HEAD --stat` e i file toccati) e scrivi in una riga per ogni modifica cosa deve succedere per la persona.
- Per ogni riga indica dove si prova: logica condivisa (`tests/unit`), Worker e D1 (`tests/integration`), schermata (`tests/e2e`).

## 2. Controlli automatici, in quest'ordine
1. `npm run typecheck`
2. `npm test`
3. `npm run test:integration`
4. `npm run build` (vue-tsc non vede gli errori nei template)
5. Browser: `npx playwright test --trace off`. In una sessione cloud usa una configurazione locale che imposta `launchOptions.executablePath` sul browser già installato; non eseguire `playwright install`. Prima chiudi i processi rimasti di `scripts/dev.mjs`, `vite`, `tests/server.mjs`.

Se qualcosa fallisce, riesegui solo ciò che è fallito mentre si corregge; la serie completa una volta alla fine.

## 3. Prova nel browser della funzione
- Percorri il flusso come una persona nuova: primo accesso senza gruppo, poi con gruppo, da autore dell'ordine di gruppo e da partecipante.
- Larghezze: 320, 390 e 1280 px. Tema chiaro e scuro. Almeno italiano e tedesco (testi più lunghi).
- Su ogni schermata controlla: nessuno scorrimento orizzontale (`scrollWidth <= innerWidth`), nessun testo tagliato o sovrapposto, pulsanti alti almeno 44 px, nessuna chiave di catalogo mostrata al posto del testo, campi con etichetta, stato vuoto e stato d'errore.
- Barra in basso su telefono: l'ultimo contenuto e i pulsanti non devono restare coperti.
- Conserva le immagini delle schermate provate e allegale al rapporto.

## 4. Test da scrivere
- Un test per ogni comportamento nuovo, che fallisca senza la modifica. Nei test del browser cerca gli elementi per etichetta italiana, come fanno quelli esistenti.
- Tabelle nuove: aggiungile all'azzeramento dei dati di prova in `tests/server.mjs`.
- Avvisi che si chiudono da soli: usa `page.clock`.

## 5. Rapporto
```
Modifiche provate: …
Automatici: typecheck ok/ko, unità n/n, integrazione n/n, build ok/ko, browser n/n
Prova a mano: schermate e larghezze viste
Difetti: [gravità] file o schermata, passi, atteso, ottenuto, area che deve correggere
Non provato e perché: …
Verdetto: SUPERATO | NON SUPERATO
Da ricordare: …
```
Aggiorna `docs/COLLAUDO-LOCALE.md` con i numeri reali quando cambiano.

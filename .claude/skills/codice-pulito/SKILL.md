---
name: codice-pulito
description: Regole di codice pulito e design pattern di It's Friday. Usala ogni volta che scrivi, modifichi o revisioni codice TypeScript, Vue o CSS del progetto.
---

# Codice pulito in It's Friday

Vale per chiunque scriva codice nel progetto. In revisione, una violazione è un rilievo con file, punto e correzione.

## Principi
1. **Un solo posto per ogni conoscenza (DRY).** Prima di scrivere cerca se esiste già: validazioni e modelli in `packages/contracts`, ricerca dei comuni in `apps/web/src/towns.ts`, stato e chiamate in `state.ts`. Alla seconda copia si estrae, non alla terza.
2. **Una responsabilità per unità.** Una funzione fa una cosa e il nome la dice (`nearbyTowns`, non `process`). Un componente Vue mostra un pezzo di interfaccia; la logica riusabile sta in una funzione `use…` (composable) o in un modulo.
3. **Nomi che spiegano.** Niente abbreviazioni che vanno decifrate (`municipalityCode`, non `mc`). I booleani si leggono come domande (`isOpen`, `hasHistory`).
4. **Il commento dice perché, non cosa.** Una riga sopra la scelta non ovvia (un limite, un caso di confine, una decisione della persona). Niente commenti che ripetono il codice.
5. **Niente codice morto.** Ciò che non è più usato si toglie nello stesso cambiamento: chiavi di catalogo, regole CSS, funzioni, parametri.
6. **Errori espliciti.** Il server rifiuta l'ingresso non valido con un codice (`fail('INVALID_INPUT')`); il client lo traduce in un testo del catalogo. Mai un `catch` vuoto senza un commento che dica perché è giusto ignorare.
7. **La modifica più piccola che risolve** (skill `ponytail`): niente astrazioni per casi che non esistono ancora.

## Design pattern usati nel progetto (riusali, non inventarne di paralleli)
- **Composable** (`useTownSearch`): stato + comportamento condivisi fra componenti, restituiti come oggetto.
- **Modulo con stato unico** (`state.ts`, `towns.ts`): un'istanza per l'app, caricamenti memorizzati in una `Promise` così la rete si usa una volta sola.
- **Repository** (`apps/api/src/repository.ts`): solo qui si parla con D1; `domain.ts` contiene regole pure, provabili senza database.
- **Validatori condivisi** (`packages/contracts`): la stessa regola per client e server.
- **Catalogo dei testi**: nessuna stringa visibile scritta nel componente.

## CSS
- **Token prima dei valori.** Colori, raggi, spazi, ombre e durate sono variabili in `:root`; nei componenti si usano le variabili, non numeri ripetuti.
- **Una regola, un posto.** Ogni selettore è definito una volta nella sezione del suo componente; le varianti per larghezza stanno accanto, non in blocchi aggiunti in fondo al file. Mai correggere sovrascrivendo più in basso: si modifica la regola originale.
- **Sezioni con titolo** nell'ordine: token, base, layout, componenti, pagine, movimento.
- **Specificità bassa.** Classi singole; niente `!important`, niente catene di selettori per vincere su un'altra regola.
- **Movimento** solo dentro `prefers-reduced-motion:no-preference`.
- Bersagli di tocco di almeno 44 px, contrasto del testo di almeno 4,5:1, nessuno scorrimento orizzontale a 320 px.

## Prima di consegnare
- Rileggi la differenza come farebbe un revisore: nomi, duplicati, codice morto, commenti inutili.
- `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run build`, test nel browser: esito vero.
- Un comportamento nuovo ha un test che fallirebbe senza la modifica.

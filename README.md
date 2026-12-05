# It's Friday

Organizzazione dei pranzi aziendali: turni, scelta del locale, richieste personali e recensioni.

## Stato

La piattaforma è implementata e verificata localmente; non è ancora distribuita su Cloudflare. La specifica aggiornata è in [ITS-FRIDAY-PIANO.md](ITS-FRIDAY-PIANO.md).

- Vue con login Google, gruppi e sottogruppi, rotazioni, passaggio del turno, inviti, proposte e sondaggi con due o tre alternative.
- Ordini, richiesta personale definitiva con ricevuta, recensioni, storico e statistiche dei locali. In parità o con zero voti decide l'autore del sondaggio.
- Backup JSON del gruppo e importazione atomica in un nuovo gruppo, con archivio in sola lettura e accessi da ricreare. Nessun trasferimento di proprietà.
- Worker con autenticazione e autorizzazioni, migrazioni D1, vincoli e scritture atomiche con idempotenza e scadenze verificate al commit.
- D1 condiviso per ambiente e separazione logica dei gruppi. Sheets è un riepilogo opzionale: un errore Google non annulla un ordine confermato in D1.
- Avatar Google verificato oppure predefinito, senza upload o storage immagini. Interfaccia in cinque lingue, temi chiaro/scuro e layout mobile.
- PWA installabile, pagina offline senza cache dei dati personali e progetto Android TWA per Play Store. La compilazione Android richiede ancora identità, SDK e firma effettivi.
- Selettore del gruppo in **Impostazioni → Workspace → Città**, menu a sinistra e profilo come ultima voce a destra.
- **Aiuto** sotto Impostazioni, con checklist per ruolo e FAQ ricercabili. Bozze di scelta/sondaggio in memoria separate per account e gruppo; ripresa dopo riaccesso e abbandono delle bozze non più valide.
- Suggerimenti dei locali già usati nel comune selezionato, con riuso esplicito della filiale. Ricevute tecniche minime, indici dei job e log senza contenuti personali.
- Dataset ISTAT versionato; anteprima Just Eat con inserimento manuale quando la fonte non è disponibile.
- Tutorial di 45 secondi in dieci varianti lingua/tema, generato dalla build effettiva; controlli e workflow di rilascio Cloudflare.

I passaggi che richiedono account, credenziali e dati del titolare sono raccolti in [Da configurare](docs/DA-CONFIGURARE.md). Le prove eseguite e i limiti sono nel [verbale di collaudo locale](docs/COLLAUDO-LOCALE.md).

La [revisione critica con il piano di completamento](docs/AUDIT-E-PIANO-COMPLETAMENTO.md) distingue problemi corretti, verifiche remote e funzionalità ancora parziali. La validazione locale non chiude automaticamente tutti i criteri del piano.

## Guida tecnica Cloudflare

[Configurazione e implementazione Cloudflare](docs/CLOUDFLARE-SVILUPPATORE.md): procedura riservata allo sviluppatore, con account, quote, ambienti, template Wrangler, D1, Google, segreti, sincronizzazione Sheets, test, CI, backup e diagnosi. Non va incorporata nella guida utente dell'app.

L'[originale del piano](docs/archivio/ITS-FRIDAY-PIANO-2026-12-03.md) è conservato come riferimento storico; per le decisioni attuali usare il piano in radice e la guida tecnica.

## Build unica web e Android

Dopo la configurazione iniziale di JDK/SDK, identità Android e firma:

```sh
npm run build:all
```

Genera sito/PWA, tutorial, bundle Worker, APK e AAB in `release/<revisione>-android<versionCode>/`. Verifica i prerequisiti e termina con errore se Android non è configurato; non dichiara pronto un pacchetto mancante e non pubblica su Cloudflare o Google Play.

[Guida Android e Play Store](docs/ANDROID-PLAY-STORE.md): configurazione completa, strumenti, chiavi, associazione del dominio, installazione e requisiti dello store. `npm run build:web` resta disponibile per il solo sito; `npm run build:all -- --debug` produce il pacchetto Android di test. Non è stato compilato un AAB/APK su questo computer, che non ha il toolchain Android.

## Avvio locale

Con Node.js 24 o successivo, dalla radice:

```sh
npm ci
npm run build
npm run setup:local
npm run dev
```

Aprire `http://localhost:5173`. `setup:local` crea una chiave casuale in `.dev.vars` escluso da Git e applica le migrazioni al D1 locale. Il login normale richiede un Client ID Google di sviluppo in `wrangler.jsonc` e l'origine autorizzata nella console Google. Il locale non usa account dimostrativi attivabili in produzione.

## Verifiche e build

```sh
npm run typecheck
npm test
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run build
npm run test:pwa
npm run test:runtime
npm run tutorial:build
npm run check:release
npm run test:media
npx wrangler deploy --dry-run --env staging
```

I test E2E e il generatore tutorial avviano server riservati alle fixture sulle porte 5173/8787: fermare `npm run dev` prima di eseguirli e non avviarli contemporaneamente. `test:runtime` usa il vero runtime locale workerd/D1; i test d'integrazione usano SQLite con adapter D1. Nessuno di questi comandi distribuisce l'app o scrive su Google.

La build web precede il tutorial: una nuova build sostituisce `dist`, quindi rigenerare sempre i video prima di verificare/pubblicare gli asset. Il rilascio manuale GitHub Actions controlla la configurazione, esegue test e tutorial, registra il punto di recupero, applica le migrazioni e distribuisce l'ambiente scelto. È bloccato dai segnaposto remoti attuali.

## Provenienza della skill

[DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail), licenza MIT. Installazione limitata alla skill richiesta, senza hook globali.

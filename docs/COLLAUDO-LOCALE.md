# Collaudo locale

Data: 5 dicembre 2026, dopo l’integrazione di main, PR 3, PR 7 e del lavoro Codex residuo (branch `claude/project-thread-i9w4kk`). Build verificata: `local-03fce96ce5275d14`. Ambiente Windows locale, Node/Playwright/workerd; nessun deploy remoto. I file di test contengono esclusivamente dati sintetici.

## Verifiche eseguite

| Controllo | Esito | Portata |
| --- | --- | --- |
| `npm run typecheck` | Superato | Vue/TypeScript e Worker |
| `npm test` | 42 test superati (5 dicembre, con «Chi paga» e giorni del pranzo) | Contratti, dominio, sondaggi, backup/ripristino, anteprima prossimo giro e configurazione Android |
| `npm run test:integration` | 20 test superati (5 dicembre, con «Chi paga» e solo ordini di gruppo) | SQLite con adapter D1, HTTP, guardie al commit, ricevute minime e replay, isolamento, suggerimenti locali, indici, storico paginato, riepilogo solo di gruppo con i vecchi pranzi individuali conservati ma esclusi, import atomico, mock Sheets |
| `npm run test:e2e` | 58 test superati (5 dicembre, solo ordini di gruppo: tolti i test del pranzo registrato da soli, aggiunto `office.spec.ts`; Chromium in cloud) | Browser Chromium, menu laterale della landing fino a 1150 px, quattro formati touch, contrasti, testo 200%, recupero bozze e identità sintetiche |
| `npm run test:pwa` | Superato | Installabilità Chromium, cache del solo aiuto pubblico e recupero dopo offline |
| `npm run test:media` | Non rieseguito dopo l’integrazione (superato il 4 dicembre) | Player: riproduzione, 45 secondi, 1280×960, lingua/tema e sottotitoli |
| Build unica/Android | Preflight verificato, compilazione non eseguita | Rifiuta configurazione, JDK/SDK e firma mancanti. Nessun APK/AAB generato |
| Dipendenze npm | Non ricontrollate dopo l’integrazione (0 vulnerabilità il 4 dicembre) | Non equivale a un audit delle dipendenze Maven Android |
| `npm run build` | Superato | Build Vue, font locali, dataset e revisione |
| `npm run test:runtime` | Superato | Vero runtime locale workerd/D1: migrazione, batch, ordine, ricevuta, backup/importazione |
| `wrangler deploy --dry-run --env staging` | Non rieseguito dopo l’integrazione (superato il 4 dicembre) | Preparazione bundle e configurazione; non distribuisce né verifica servizi remoti |
| Configurazione produzione | Non ricontrollata dopo l’integrazione (rifiutata come previsto il 4 dicembre) | Mancano Client ID, origine, UUID D1 e dati privacy reali; il gate impedisce il rilascio incompleto |
| Tutorial | Non rigenerato dopo l’integrazione (superato il 4 dicembre) | Dieci flussi ricatturati sulla build di allora; video riusati soltanto dopo coincidenza degli hash delle catture, manifest e player verificati |

Gli scenari browser coprono landing/privacy/rotta protetta, percorso proposta-richiesta-recensione, permessi del turno, modifica della rotazione durante polling, bozza dopo sessione scaduta, chiusura del sondaggio a pagina aperta, download/import del backup, posizione di Città/menu/profilo, dieci combinazioni lingua/tema a 320 px passaggio dinamico scelta diretta ↔ sondaggio, gruppo senza membri, modalità d’ordine e impostazioni con preferenze a chip. La nuova matrice verifica anche ritorno da Aiuto, bozze separate per account/gruppo, scarto dopo scelta concorrente, risposta o 401 tardivi di una vecchia sessione, cancellazione amministrativa del sondaggio senza autore, suggerimenti dei locali, checklist asincrona e ricerca nelle FAQ.

I contrasti dei token di testo e dei bordi sono verificati nei due temi; sono controllati reflow con testo al 200% e ritorno del focus dopo Escape nel dialogo. Non è una certificazione WCAG né una prova con lettore di schermo o zoom reale del browser.

La matrice touch verifica 320×740, 390×844, 844×390 e 768×1024, compresi richiesta, ricevuta, gruppo, profilo, guida e dialogo a tre locali. Sono viewport emulati, non dispositivi reali.

Il test del login sostituisce Google Identity Services con un adapter riservato al processo di test. Non dimostra firma/JWKS, consenso, audience o origini Google reali. Il Worker distribuito usa il verificatore Google e non ha un endpoint di login dimostrativo o seed.

I test Sheets simulano OAuth e le risposte delle API. Verificano prezzi numerici, testo letterale anziché formule, assenza di append duplicanti, file estraneo rifiutato, stato incerto persistente e ordini D1 conservati. Non dimostrano i permessi o il comportamento distribuito di Google reale.

La revisione dell’header verifica anche bandiere SVG e sigle lingua, uso da tastiera/chiusura della tendina, icona sole/luna, modalità Sistema e persistenza delle scelte.

## Dati e consultazioni pubbliche

Il dataset ISTAT è stato acquisito dalla fonte ufficiale il 4 dicembre 2026: 7.894 comuni, con URL, istante e SHA-256 nel file versionato `packages/comuni/comuni.json`. Non viene scaricato a ogni ricerca dell'utente.

La consultazione diretta tramite il parser attuale ha dato:

| Menu | Esito osservato | Comportamento applicativo |
| --- | --- | --- |
| AL Bocconcino, Milano | Fonte non disponibile al tentativo | Inserimento manuale disponibile |
| Pizzeria Pepe Nero, Roma | Nome, città e CAP `00132` recuperati; fasce del venerdì non disponibili al parser attuale | Anteprima parziale, orari esplicitamente sconosciuti |

Questi risultati sono distinti dai dati sintetici dei test/tutorial e dalle osservazioni storiche riportate nel piano originale. Non si può garantire che tutti i menu espongano sempre indirizzo e orari leggibili.

## Limiti e verifiche ancora necessarie

- Accesso Google reale, scadenza/rinnovo e rotazione delle chiavi; due utenti e un estraneo sullo staging.
- Risorse Cloudflare effettive, Cron remoto, CPU Free fredda/calda, righe D1 e quote.
- Collegamento Drive/Sheets reale, revoche, cambio file durante un invio e riconciliazione dopo esito incerto.
- Prova remota di Time Travel/export SQL e conservazione dei backup applicativi, con file rappresentativi.
- Audit manuale di accessibilità, browser mobili reali e revisione editoriale madrelingua completa.
- Compilazione APK/AAB con JDK/SDK/firma, installazione e login reale in Android TWA, Play App Signing e associazione del dominio.
- Attivazione della procedura manuale di cancellazione account con contatto e politica effettivi.
- Funzionalità parziali e interventi strutturali elencati nell'[audit e piano di completamento](AUDIT-E-PIANO-COMPLETAMENTO.md).

I test superati non chiudono automaticamente le caselle di accettazione remota del piano. Le attività che richiedono il responsabile sono raccolte in [Da configurare](DA-CONFIGURARE.md).

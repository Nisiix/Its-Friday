# It's Friday — configurazione e implementazione Cloudflare

**Destinatario: esclusivamente lo sviluppatore e il gestore tecnico della piattaforma.**

Revisione del 4 dicembre 2026. **Aggiornamento concordato: avatar Google oppure predefinito; R2 e upload immagini sono rimossi dall’architettura attiva.** Questa guida integra [il piano](../ITS-FRIDAY-PIANO.md). Non è contenuto della guida utente, non va copiata in `apps/web/public` e non deve comparire nelle schermate dei colleghi. I creatori dei gruppi non devono avere un account Cloudflare o usare la CLI.

**Stato del repository:** frontend Vue, Worker, schema D1, client Sheets, script e test sono implementati o in verifica locale. La configurazione account/credenziali e il collaudo Google/Cloudflare reali restano i passaggi finali. I template non dimostrano un deploy remoto. Consultare README e verbale di collaudo per i controlli effettivamente eseguiti.

## 1. Decisioni e risultato atteso

Decisioni confermate dal committente:

- Cloudflare sostituisce Cloud Run e Apps Script.
- Un database D1 condiviso per ambiente conserva tutti i gruppi dell'MVP, separati logicamente. Nessun D1 per singola azienda in questa versione.
- Un commit D1 conferma l'ordine e la ricevuta. Google Sheets è un riepilogo sincronizzato: i problemi Google non annullano l'ordine.
- La guida infrastrutturale è riservata allo sviluppatore.
- In parità l'autore del sondaggio sceglie fra i primi a pari merito; con zero voti sceglie fra le opzioni proposte.

Distribuire un Worker con due handler: `fetch()` per sito/API e `scheduled()` per scadenze e outbox. Usare Static Assets per Vue, binding `DB` per D1 senza storage di file immagine. Mantenere Google come unico provider di identità e chiamare direttamente le API Google per il riepilogo.

Non aggiungere Supabase, Cloud Run, Apps Script, Durable Objects, Queues o KV come prerequisiti. Se un limite misurato rende necessaria una modifica, presentarla come decisione esplicita, con costo e conseguenze. Non introdurre servizi accessori solo perché disponibili.

## 2. Costi e controlli prima di aprire gli ambienti

Quote pubblicate verificate il 4 dicembre 2026; ricontrollarle prima di un rilascio o cambio piano.

| Servizio | Quota gratuita pertinente | Conseguenza per il progetto |
| --- | --- | --- |
| Workers Static Assets | Richieste ai file statici gratuite e illimitate; 25 MiB per file; 20.000 file per versione Free | Vue, dataset, font e tutorial; non instradare tutti gli asset attraverso codice Worker |
| Workers Free | 100.000 richieste HTTP/giorno, 10 ms CPU per invocazione, 128 MB per isolate | Misurare parser, JWT e proiezioni; il tempo di attesa della rete è diverso dal tempo CPU |
| D1 Free | 5 milioni righe lette/giorno, 100.000 scritte/giorno; 10 database/account; 500 MB per database, 5 GB totali/account | Due database remoti, staging e produzione; il locale è emulato. Le quote sono condivise con gli altri progetti dell'account |
| D1 Time Travel Free | Ripristino negli ultimi 7 giorni, sempre attivo | Affiancare export e prova di ripristino; il riepilogo Sheets non sostituisce il backup |
| Workers Paid, solo se scelto | Minimo 5 USD/mese, consumi oltre le quote incluse | Non è richiesto per partire su Workers/D1 Free; non attivarlo automaticamente |

Fonti: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [limiti Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [limiti D1](https://developers.cloudflare.com/d1/platform/limits/), [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/).

**Nessun servizio foto da attivare.** Il sistema mostra l’avatar del token Google verificato, altrimenti il file statico `/avatar.svg`. Non servono bucket, servizi di trasformazione immagini o sottoscrizioni R2.

Dominio personalizzato facoltativo e relativo rinnovo sono separati. Anche GitHub Actions, encoder e spazio per artefatti tutorial hanno limiti propri. Usare dapprima `workers.dev`, non acquistare un dominio per il collaudo.

**Verifica di fattibilità obbligatoria della fase 1:** prima di promettere il funzionamento interamente gratuito, misurare su staging verifica Google con chiavi in cache e cache fredda, parser su HTML ai limiti ammessi e un ciclo Cron rappresentativo. Rete lenta e lavoro crittografico hanno effetti diversi sul consumo CPU. Se una funzione necessaria supera la quota, ottimizzarla e misurare di nuovo; se non basta, proporre un vincolo di input o un cambio piano. Non eliminare la validazione per rientrare nel limite.

## 3. Prerequisiti e responsabilità tecniche

Lo sviluppatore deve disporre di:

1. Accesso al repository scelto, con facoltà di configurare GitHub Actions e gli environment di rilascio.
2. Node.js 24 o successivo e npm. Su Windows usare `npm.cmd`/`npx.cmd` se PowerShell blocca i launcher `.ps1`.
3. Un account Cloudflare della piattaforma, email verificata, autenticazione a più fattori e accesso a Workers/D1. Lo stesso account ospita staging e produzione, con risorse distinte.
4. Nessuna risorsa di storage per avatar: gli URL Google sono letti solo dal token verificato.
5. Accesso a un progetto Google Cloud per configurare il login OAuth e le API Sheets/Drive. Non serve distribuire Cloud Run né associare un server Google al sito.
6. Due account Google di collaudo e un foglio privato di staging dedicato, senza ordini reali. Un terzo account estraneo è utile per i test di isolamento.
7. Decisioni reali del titolare su privacy, conservazione, contatto assistenza e destinazioni aziendali consentite. Non inventare nomi o contatti nella pagina pubblica.

Il committente può dover concedere questi accessi allo sviluppatore. Questo non comporta distribuire questa guida ai normali utenti della piattaforma. Per l'accesso a un foglio, chiedere al suo proprietario soltanto l'autorizzazione di condivisione necessaria.

## 4. Preparazione del repository

Lavorare nella radice del progetto. Leggere `AGENTS.md`, il piano e `.agents/skills/ponytail/SKILL.md`.

Struttura presente:

```text
apps/web/                    Vue 3, Vite, router hash, i18n e stili
apps/api/src/index.ts        entry point Worker fetch + scheduled
apps/api/src/                auth, autorizzazioni, comandi dominio, D1, Sheets
apps/api/migrations/         SQL D1 versionato
packages/contracts/         tipi e validazione condivisi
packages/comuni/             dataset ISTAT versionato
tests/unit/                 dominio e parser
tests/integration/          D1 e adapter del Worker
tests/e2e/                  Playwright multiutente
tutorial/                   copione, catture, render HyperFrames e sottotitoli
docs/                       questa guida e documentazione del progetto
wrangler.jsonc              configurazione Worker dalla radice
.dev.vars.example           soli nomi e valori fittizi
.github/workflows/          controlli e rilascio
```

Installare con `npm ci`: le dipendenze, incluso Wrangler, JWT, parser e renderer, sono già fissate nel lockfile. Nel seguito `npx wrangler` indica il binario locale; controllare `npx wrangler --version` prima di intervenire. Per aggiornamenti futuri verificare la versione compatibile, aggiornare il lockfile e ripetere i controlli. Non copiare uno scaffold C3 sopra il progetto.

Script disponibili:

| Script | Compito |
| --- | --- |
| `npm run dev` | Avviare Vite su 5173 e Worker locale su 8787 con proxy `/v1` |
| `npm run typecheck` | TypeScript strict su frontend, Worker e contratti |
| `npm test` | Test unitari già presenti e nuovi test di dominio |
| `npm run test:integration` | Batch, guardie, ricevute e mock Google su SQLite con adapter D1 |
| `npm run test:runtime` | Migrazioni, batch e ricevute nel runtime effettivo workerd/D1 locale |
| `npm run test:e2e` | Flussi Playwright con API locali di fixture riservate al test |
| `npm run build` | Build Vue e identificativo della revisione, senza deploy; tipi e Worker si verificano separatamente |
| `npm run comuni:sync` | Scaricare/versionare il dataset ufficiale, senza modifiche remote automatiche |
| `npm run tutorial:build` | Catturare e renderizzare le dieci varianti sulla build candidata |
| `npm run check:release` | Bloccare asset mancanti, fuori limite o di un'altra revisione |
| `npm run check:config -- staging` | Bloccare il rilascio con segnaposto di ambiente ancora presenti |

Non introdurre nei bundle pubblici login di test, utenti dimostrativi attivabili in produzione o bypass di autorizzazione. Le fixture appartengono soltanto ai processi di test.

## 5. Account Cloudflare e autenticazione della CLI

1. Aprire il dashboard Cloudflare con l'account della piattaforma. Individuare l'**Account ID** nelle informazioni dell'account/Workers; non confonderlo con Zone ID o ID D1.
2. Dal terminale del progetto eseguire:

```text
npx wrangler login
npx wrangler whoami
```

3. Completare il login nel browser e verificare che `whoami` mostri l'account destinato alla piattaforma. Non incollare token OAuth nei file del progetto.
4. Se sono presenti più account, riportare l'Account ID corretto nella configurazione e mantenere token CI limitati a quello stesso account.
5. In **Workers & Pages**, controllare che il piano Workers sia Free. L'attivazione di Workers Paid non è un passaggio richiesto da questa procedura.
6. I nomi delle voci del dashboard possono cambiare; in caso di differenza usare il collegamento alla documentazione ufficiale e la versione CLI fissata, non configurare risorse nell'account sbagliato.

La CLI locale usa login interattivo; GitHub Actions userà un token API dedicato. [Autenticazione locale e CI](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

## 6. Creare le risorse separate per ambiente

Convenzione scelta per gli esempi:

| Ambiente | Worker | Database D1 |
| --- | --- | --- |
| Locale | Processo Wrangler su 8787 | Emulazione locale |
| Staging | `its-friday-staging` | `its-friday-staging` |
| Produzione | `its-friday-production` | `its-friday-production` |

Non riutilizzare il database di produzione nei test.

Creare D1 una sola volta per ambiente:

```text
npx wrangler d1 create its-friday-staging
npx wrangler d1 create its-friday-production
```

Conservare gli UUID restituiti; sono i `database_id` da inserire nel template seguente. Non ripetere `create` a ogni rilascio e non confondere UUID di staging e produzione. La procedura non richiede un terzo database remoto per il locale. [Creazione D1](https://developers.cloudflare.com/d1/get-started/)

Gli avatar non richiedono risorse Cloudflare separate. Procedere alla configurazione del Worker e del suo binding D1.

## 7. Configurazione Wrangler dalla radice

Modificare il file `wrangler.jsonc` già presente. Sostituire i valori `CONFIGURE_*` e gli UUID fittizi `00000000-…`; impostare gli URL reali dell’ambiente. Il controllo `check:config` rifiuta questi segnaposto. L'Account ID e gli UUID delle risorse identificano risorse: non sono chiavi di autenticazione; il materiale segreto va nei secrets.

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "its-friday-local",
  "main": "apps/api/src/index.ts",
  "compatibility_date": "2026-12-04",
  "assets": {
    "directory": "./apps/web/dist",
    "binding": "ASSETS",
    "run_worker_first": [
      "/v1",
      "/v1/*"
    ],
    "not_found_handling": "single-page-application"
  },
  "vars": {
    "APP_ENV": "local",
    "APP_ORIGIN": "http://localhost:5173",
    "GOOGLE_CLIENT_ID": "CONFIGURE_GOOGLE_CLIENT_ID",
    "SHEETS_SYNC_ENABLED": "false",
    "WORKSPACE_DESTINATIONS": "[]",
    "PRIVACY_CONTROLLER": "",
    "PRIVACY_CONTACT": "",
    "PRIVACY_POLICY": ""
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "its-friday-local",
      "database_id": "00000000-0000-0000-0000-000000000000",
      "migrations_dir": "apps/api/migrations"
    }
  ],
  "env": {
    "staging": {
      "name": "its-friday-staging",
      "workers_dev": true,
      "vars": {
        "APP_ENV": "staging",
        "APP_ORIGIN": "https://CONFIGURE_STAGING.workers.dev",
        "GOOGLE_CLIENT_ID": "CONFIGURE_STAGING_GOOGLE_CLIENT_ID",
        "SHEETS_SYNC_ENABLED": "false",
        "WORKSPACE_DESTINATIONS": "[]",
        "PRIVACY_CONTROLLER": "",
        "PRIVACY_CONTACT": "",
        "PRIVACY_POLICY": ""
      },
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "its-friday-staging",
          "database_id": "00000000-0000-0000-0000-000000000001",
          "migrations_dir": "apps/api/migrations"
        }
      ],
      "triggers": {
        "crons": [
          "*/5 * * * *"
        ]
      }
    },
    "production": {
      "name": "its-friday-production",
      "workers_dev": true,
      "vars": {
        "APP_ENV": "production",
        "APP_ORIGIN": "https://CONFIGURE_PRODUCTION.workers.dev",
        "GOOGLE_CLIENT_ID": "CONFIGURE_PRODUCTION_GOOGLE_CLIENT_ID",
        "SHEETS_SYNC_ENABLED": "false",
        "WORKSPACE_DESTINATIONS": "[]",
        "PRIVACY_CONTROLLER": "",
        "PRIVACY_CONTACT": "",
        "PRIVACY_POLICY": ""
      },
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "its-friday-production",
          "database_id": "00000000-0000-0000-0000-000000000002",
          "migrations_dir": "apps/api/migrations"
        }
      ],
      "triggers": {
        "crons": [
          "* * * * *"
        ]
      }
    }
  }
}
```

Lasciare inizialmente disabilitata la sincronizzazione Google finché credenziali e destinazioni non sono verificate. Gli handler `fetch()` devono continuare a funzionare con questa variabile a `false`. `SHEETS_SYNC_ENABLED` è una stringa: interpretare esplicitamente `=== 'true'`, non tramite la sua truthiness.

I binding e le variabili non ereditabili vanno ripetuti in ciascun environment; impostare anche i secrets per ogni environment. Non usare il nome di un ambiente per selezionare arbitrariamente un database dal payload HTTP. I comandi remoti devono avere sempre `--env staging` o `--env production`. La configurazione top-level serve allo sviluppo locale: non eseguire un deploy senza `--env`. [Configurazione e ambienti](https://developers.cloudflare.com/workers/wrangler/configuration/)

Il Worker deve instradare prima `/v1` e `/v1/*`, compresi errori e `OPTIONS`; per il resto può delegare a `env.ASSETS.fetch(request)`. Un'API inesistente produce JSON 404. Impostare `Cache-Control: no-store` sui dati personali e non usare cache CDN condivisa per risposte autenticate. Gli asset con hash possono essere conservati a lungo; HTML e metadati del rilascio devono poter essere aggiornati. [Routing Static Assets](https://developers.cloudflare.com/workers/static-assets/)

Dopo la configurazione generare i tipi dell'ambiente dalla versione Wrangler fissata:

```text
npx wrangler types --env staging
```

Includere il file generato nel `tsconfig` del Worker. Aggiungere i tipi dei secrets senza copiarne i valori. La generazione dei tipi non crea risorse, non applica SQL e non dimostra che un secret sia configurato.

## 8. Schema D1 e migrazioni

La migrazione iniziale è già in `apps/api/migrations/0001_initial.sql`. Applicarla senza generarne un duplicato. In particolare: unicità richiesta/recensione/voto, un turno corrente per gruppo, un ordine valido per turno, appartenenze e ID annidati nello stesso gruppo, guardie transazionali e outbox.

Solo per successive modifiche allo schema, creare una nuova migrazione versionata:

```text
npx wrangler d1 migrations create DB initial_schema --env staging
```

Scrivere il SQL nel file creato in `apps/api/migrations`. Non inserire dati reali, token o email di produzione. Non modificare una migrazione già applicata a produzione: crearne una successiva. Le migrazioni devono essere compatibili con la versione Worker precedente durante il rollout.

Elencare e applicare prima al database emulato:

```text
npx wrangler d1 migrations list DB --local
npx wrangler d1 migrations apply DB --local
```

Eseguire i test di integrazione. Poi applicare a staging:

```text
npx wrangler d1 migrations list DB --remote --env staging
npx wrangler d1 migrations apply DB --remote --env staging
```

Solo dopo il collaudo e un punto di recupero verificato applicare a produzione:

```text
npx wrangler d1 migrations list DB --remote --env production
npx wrangler d1 migrations apply DB --remote --env production
```

Le stesse migrazioni SQL sono usate nei tre ambienti, con stato di applicazione distinto. Le operazioni remote modificano dati reali: non usarle come test locale. [Migrazioni D1](https://developers.cloudflare.com/d1/reference/migrations/), [comandi D1](https://developers.cloudflare.com/workers/wrangler/commands/d1/)

### Atomicità implementata e collaudo remoto

Gli statement di `DB.batch()` sono atomici e sequenziali; fallire un vincolo deve annullare tutto. Non fare una lettura, un `await fetch(Google)` e poi una scrittura assumendo che lo stato sia rimasto invariato.

Una guardia SQL iniziale può verificare in transazione ruolo, appartenenza, revisione, stato e scadenza, facendo fallire un `CHECK` se non sono validi; anche l'inserimento/rimozione della guardia deve essere nel batch. Non considerare riuscita una mutazione solo perché un `UPDATE ... WHERE revision = ?` non ha generato un errore: può aver cambiato zero righe. I retry conservano la chiave e il payload originali.

Usare l'ora di accettazione SQL della mutazione per il limite esclusivo. Una richiesta rimasta in coda non deve essere accettata sulla base di un `Date.now()` catturato prima della coda. Ogni modifica amministrativa rilevante deve invalidare la revisione letta dal comando concorrente. [Semantica batch D1](https://developers.cloudflare.com/d1/worker-api/d1-database/)

## 9. Sviluppo locale e connessione frontend–API

1. Configurare Vite con base `/`, output `apps/web/dist`, router hash e client API con prefisso relativo `/v1`.
2. In modalità sviluppo configurare il proxy Vite `/v1` verso `http://localhost:8787`. In questo modo il browser continua a chiamare `http://localhost:5173/v1/...`.
3. Creare una prima build degli asset prima di avviare Wrangler se la directory configurata non esiste.
4. Dopo le migrazioni locali avviare il Worker:

```text
npx wrangler dev --port 8787
```

5. In alternativa al singolo Worker, eseguire `npm run build`, `npm run setup:local` e `npm run dev`: il comando aggregato avvia Vite/Worker e chiude entrambi con Ctrl+C. `setup:local` non sovrascrive i secrets locali esistenti.
6. Usare le risorse emulabili locali di Wrangler. Non usare `--remote` per aggirare un problema locale: potrebbe scrivere nei servizi veri. Controllare i binding stampati all'avvio.
7. Verificare `/v1/health`, che restituisce `{ "ok": true }` senza ID risorse; verificare una API protetta, che deve rispondere 401 senza Google.
8. Provare fixture e flussi locali prima dell'uso di identità reali. Nessun endpoint di seed o login fittizio deve entrare nella build pubblicata.

## 10. Configurare l'accesso Google

È una configurazione dello sviluppatore nel progetto Google della piattaforma. Non richiede che ogni azienda installi Apps Script.

1. Nella console Google creare o selezionare il progetto dedicato al login della piattaforma. Annotare progetto e responsabili senza copiare credenziali nel repository.
2. Aprire **Google Auth Platform** e configurare nome applicazione, email di supporto, contatti tecnici e audience.
3. Per un servizio utilizzabile da aziende diverse scegliere audience esterna; un'app interna a una sola organizzazione impedisce gli accessi esterni. Finché il consenso è in test aggiungere esplicitamente gli account di collaudo. Non dichiarare il login pubblico completato finché lo stato/audience reale non lo permette.
4. Richiedere solo identificazione, profilo ed email (`openid`, `email`, `profile`). L'esportazione Sheets usa credenziali tecniche separate: non richiedere a tutti i colleghi accesso ai propri file Drive.
5. Creare client OAuth di tipo **Applicazione web**, preferibilmente separati per sviluppo/staging e produzione.
6. Aggiungere le origini JavaScript esatte: `http://localhost:5173`, l'origine HTTPS effettiva del Worker staging e quella della produzione. Se si usa direttamente la UI su 8787, aggiungere anche `http://localhost:8787` al client di sviluppo. Un'origine non include `/#/app`, `/v1`, percorsi o slash finali.
7. Il flusso scelto è Google Identity Services con callback JavaScript che riceve l'ID token, non un codice OAuth server. Non inventare un redirect URI necessario per un flusso diverso. Se si cambia flusso, aggiornare piano e verifiche.
8. Configurare branding, homepage e privacy con gli URL pubblici reali. Verificare domini e requisiti di pubblicazione se Google li richiede per la configurazione scelta.
9. Impostare `GOOGLE_CLIENT_ID` nelle vars Worker dell’ambiente. Il frontend lo legge da `/v1/public-config`: non esiste una seconda variabile Vite da mantenere allineata. Il Client ID è pubblico; nessun client secret entra nel frontend.
10. Nel Worker verificare il token con una libreria compatibile Workers/Web Crypto, per esempio `jose` fissata a una versione verificata; usare endpoint chiavi Google ufficiale fisso, cache e gestione rotazione `kid`. Verificare algoritmo, issuer, audience ed expiry prima di leggere `sub`, email e `hd`. Non limitarsi a decodificare base64 o chiamare `tokeninfo` per ogni richiesta di produzione.
11. Implementare `POST /v1/session/google` con profilo univoco D1 e protezione del flusso login contro token injection/CSRF. Se si usa nonce, deve essere legato al login iniziato e verificato; un nonce scelto liberamente nel payload non aggiunge una protezione. Le chiamate successive ricontrollano il bearer, mentre i permessi di gruppo vengono letti dallo stato attuale.
12. Verificare login iniziale, account già esistente, annullamento, scadenza, token per audience diversa, doppio primo accesso e logout. Il logout cancella sessione in memoria e cache personali; non dichiarare revocato presso Google un bearer solo perché la UI lo ha dimenticato.

Fonti: [Google, verifica ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token), [jose](https://github.com/panva/jose), [Web Crypto Workers](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/).

## 11. Segreti e variabili

| Nome | Dove | Segreto? | Uso |
| --- | --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Vars Worker | No | Audience del verificatore |
| `APP_ENV`, `APP_ORIGIN` | Vars Worker | No | Ambiente e origine consentita |
| `WORKSPACE_DESTINATIONS` | Vars Worker | No | Allowlist tecnica di domini, Drive e cartelle autorizzati |
| `PRIVACY_CONTROLLER`, `PRIVACY_CONTACT`, `PRIVACY_POLICY` | Vars Worker | No | Titolare, contatto e informativa completa in testo semplice; obbligatori in produzione |
| `SHEETS_SYNC_ENABLED` | Vars Worker | No | Attivazione controllata del processore outbox |
| `PREVIEW_SIGNING_KEY` | Secret Worker per ambiente | Sì | Firma dei token di invito |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Secret Worker per ambiente | Sì | Chiave e identità del servizio per Sheets/Drive |
| `CLOUDFLARE_API_TOKEN` | Secret GitHub environment | Sì | Deploy/migrazioni CI; non serve all'app in runtime |
| `CLOUDFLARE_ACCOUNT_ID` | Configurazione o variabile CI | No | Account di destinazione |

Generare una chiave casuale forte per la firma delle anteprime con un generatore crittografico e custodirla nel gestore segreti del titolare. Staging e produzione devono usare chiavi diverse. Non copiare comandi con il segreto come argomento, né stamparlo nei log.

Caricare i secrets tramite prompt interattivo Wrangler:

```text
npx wrangler secret put PREVIEW_SIGNING_KEY --env staging
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_JSON --env staging
npx wrangler secret list --env staging
```

Ripetere separatamente per `--env production`, usando valori di produzione. Il secret JSON Google deve essere JSON valido completo, con newline PEM rappresentate correttamente come `\n` nel JSON. Non trasformare il PEM in una stringa diversa copiandolo da una shell. Validarne il parsing localmente senza stampare la chiave.

`wrangler secret put` crea una nuova versione del Worker e la distribuisce subito: va trattato come una modifica operativa, anche quando si cambia soltanto un secret. Nel primo bootstrap il Worker deve rifiutare le funzioni che non hanno ancora i secrets, senza bypass. Per aggiornamenti che devono essere atomici con il codice valutare i comandi versionati o `deploy --secrets-file` supportati dalla CLI fissata, con il file temporaneo privato fuori dal repository. Non ruotare chiavi in produzione durante un collaudo di staging. [Comandi e distribuzione dei secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

Per il locale usare `.dev.vars` escluso da Git; commettere solo `.dev.vars.example` vuoto/fittizio. Non mescolare `.env` e `.dev.vars` per lo stesso scopo. I file specifici `.dev.vars.staging` non vengono completati automaticamente con i valori del file generico: fornire tutti i secrets necessari. Non utilizzare secrets di produzione nel locale. [Secrets Workers](https://developers.cloudflare.com/workers/configuration/secrets/)

## 12. Identità tecnica Google per Sheets e Drive

Questo passaggio è per lo sviluppatore autorizzato nel progetto Google, non per i colleghi che ordinano.

1. Abilitare **Google Sheets API** e **Google Drive API** nel progetto dedicato all'integrazione. Non abilitare Cloud Run o Apps Script per questa architettura.
2. Creare un service account dedicato alla piattaforma, separato fra staging e produzione. Annotarne l'email tecnica da mostrare al solo creatore nella schermata di collegamento.
3. Non assegnare indiscriminatamente ruoli Owner/Editor al progetto Google. I permessi IAM del progetto non concedono automaticamente accesso ai documenti: il file deve essere condiviso esplicitamente con il service account.
4. Non attivare domain-wide delegation per l'MVP. Condividere soltanto i file/cartelle dedicati che l'azienda ha autorizzato. Se le policy aziendali vietano la condivisione, il riepilogo resta non collegato e l'app continua in D1; discutere un'alternativa autorizzata prima di cambiare il modello di accesso.
5. Se la policy consente chiavi del service account, creare una chiave JSON, conservarla in un gestore segreti e caricarla con il comando della sezione 11. Non inviarla in chat, in una issue o a un utente dell'app. Se la creazione chiavi è vietata, non tentare di aggirare il blocco: verificare una soluzione di federazione effettivamente supportata prima di implementarla.
6. Implementare lo scambio JWT bearer del service account verso l'endpoint OAuth Google ufficiale usando Web Crypto o una libreria mantenuta compatibile Workers. Richiedere solo gli scope necessari a Sheets e metadati Drive. Cache del token fino a poco prima della sua scadenza; mai un nuovo scambio per ogni riga. Non esporre token o errori Google completi al browser.
7. Il verificatore del file deve normalizzare spreadsheet ID, controllare tipo Google Sheet nativo, collocazione autorizzata e permesso reale di scrittura. Usare `supportsAllDrives` dove richiesto dalle API Drive se si supportano Drive condivisi. Non fidarsi di un dominio digitato dall'utente o del semplice fatto che il servizio veda il file.
8. Predisporre nel backend una configurazione attendibile delle cartelle/Drive aziendali ammessi, modificabile solo dagli operatori tecnici. Il client può proporre un file, non autorizzare una nuova cartella con un campo arbitrario.
9. Implementare la prova monouso: codice casuale legato a creatore/gruppo/file, breve scadenza, hash in D1; il creatore lo inserisce nell'area tecnica richiesta. Il Worker lo legge e verifica anche una scrittura innocua nella stessa area prima di attivare il collegamento. Il codice non è una password del file.
10. Preparare le linguette gestite solo se mancanti, controllando versione e intestazioni. Non sovrascrivere un foglio aziendale generico. Rifiutare un file già associato a un altro gruppo.
11. Con gli account di staging provare permesso in sola lettura, permesso revocato, ID estraneo, prova scaduta, file già in uso e cartella non consentita. Solo dopo abilitare `SHEETS_SYNC_ENABLED: 'true'` e ridistribuire staging.

Fonti: [Service account OAuth](https://developers.google.com/identity/protocols/oauth2/service-account), [Sheets batch](https://developers.google.com/workspace/sheets/api/guides/batch).

## 13. Sincronizzazione implementata e recupero

D1 conferma sempre l’operazione applicativa prima di contattare Google. La stessa transazione salva ricevuta, revisione ed evento outbox. Ogni gruppo ha un solo evento aggregato: le modifiche successive aumentano la revisione da esportare. La coda non conserva token o copie dei voti eliminati.

1. Il Cron seleziona al massimo tre destinazioni dovute. Se la sincronizzazione è disattivata, nessuna richiesta Google parte. Il comando Riprova del creatore anticipa un tentativo ammesso.
2. Una lease D1 di quattro minuti ammette un solo esecutore. Si caricano lo stato D1 corrente, i metadati del file e il marcatore di appartenenza. Non si mantiene una transazione D1 aperta durante la rete.
3. Per il primo collegamento usare un file dedicato, senza le linguette gestite preesistenti. La scheda tecnica con il codice di prova è ammessa. Se esistono già linguette Ordini, Richieste di ordine, Recensioni, Sondaggio corrente o Storico sondaggi, il file deve avere in _ItsFriday!A2 il medesimo ID gruppo e in C2 la versione schema 1. Un file estraneo viene rifiutato, senza cancellarne i valori.
4. Un unico batch Sheets crea le linguette mancanti e sostituisce i valori di tutte le linguette gestite con lo snapshot D1 completo, inclusa la revisione tecnica. Non usa append e non modifica le altre linguette. Le celle gestite non sono uno spazio per inserimenti manuali: usare altre linguette per elaborazioni aziendali. Un nuovo export riscrive anche intestazioni e righe spostate nelle aree gestite.
5. Le stringhe sono stringValue letterali; i prezzi sono numberValue in euro, con formato EUR. Nessuna formula deriva da input utente. I gusti personali non si esportano.
6. Prima dell’invio si verifica che lease e revisione della destinazione siano ancora correnti e si persiste il marcatore di esito incerto. Dopo il successo, ack della revisione e pulizia del marcatore avvengono in un batch D1. Se nel frattempo arrivano ordini nuovi, la revisione successiva resta pendente.
7. Gli errori definitivi prima della scrittura vengono riprovati dopo cinque minuti. Alcuni rifiuti HTTP espliciti permettono un nuovo tentativo; timeout, errori di rete dopo l’invio e risposte ambigue conservano lo stato incerto. Non c’è un retry automatico aggressivo per questi casi.
8. Finché l’esito è incerto, non parte un secondo export sullo stesso file e la UI non mostra Aggiornato. La semplice scadenza della lease non prova che Google abbia fermato la richiesta precedente. Anche il pulsante Riprova rifiuta il tentativo incerto.
9. Il cambio file richiede una nuova prova ed è atomico sul puntatore D1/revisione: il nuovo collegamento parte In attesa, non già Aggiornato. Il primo export ricostruisce il nuovo file. Un job precedente rimane legato al vecchio file e non può scrivere nel nuovo per errore.
10. Il lavoro è proporzionale all’intero storico del gruppo. Misurare dimensione del batch, CPU, righe D1 e latenza Google prima di aumentare il volume. L’MVP non implementa aggiornamenti incrementali con coordinate di riga assegnate in D1.

### Procedura per un export incerto

1. Registrare gruppo, ambiente, revisione e orario dell’errore senza copiare piatti, note o credenziali nei log.
2. Verificare nel file la revisione in _ItsFriday!B2 e lo stato delle richieste Google disponibili. Il solo timeout non autorizza a sbloccare la riga outbox.
3. Se non è dimostrabile che ogni vecchio invio sia terminato, lasciare fermo quel file. La via di recupero sicura dell’MVP è un nuovo file dedicato, verificato dal creatore nelle impostazioni. Il vecchio file resta un riepilogo storico che non deve più essere considerato aggiornato.
4. Verificare nel nuovo file revisione, ID, conteggi, stati e somma dei prezzi. Solo dopo considerare riuscita la riconciliazione. Non modificare manualmente uncertain o lease in D1 per forzare un secondo scrittore sul vecchio file.
5. D1 e le ricevute restano disponibili durante tutto il recupero. Non cancellare l’outbox e non importare Google come fonte autorevole.

I test locali verificano proiezioni ripetute, blocco dei file estranei e arresto dopo un invio di esito incerto. Restano da collaudare su Google reale crash, risposte tardive, due esecutori e cambio file durante un invio. Non si promette una transazione distribuita o esattamente una consegna fra D1 e Google.

Alla pubblicazione del sondaggio successivo D1 elimina i voti individuali precedenti; Sheets può conservarli fino alla successiva sincronizzazione riuscita. L’informativa deve descrivere questa latenza e la conservazione dei backup.

## 14. Avatar Google, parser e protezione delle risorse

### Avatar Google e immagine predefinita

- Leggere `picture` solo dopo aver verificato il token Google. Accettare HTTPS e host `googleusercontent.com` o suoi sottodomini, senza credenziali nell’URL.
- Conservare l’URL nel profilo, senza scaricare o salvare il file. Non usare il valore di un campo modificabile dal browser per impostarlo.
- Mostrare l’immagine con `referrerpolicy="no-referrer"`; se manca o fallisce il caricamento usare `/avatar.svg`.
- Nessun endpoint di upload, cancellazione o elaborazione immagini. Non serve un bucket R2 o Cloudflare Images.
- Aggiornare avatar e nome al nuovo login senza sovrascrivere gusti, tema e lingua.

### Anteprima Just Eat

- Allowlist di host HTTPS e percorsi menu italiani; porte standard, niente userinfo, niente IP diretti. Un link HTTPS diverso può essere salvato come link utente ma non scaricato dal server.
- Ogni redirect viene controllato manualmente prima di seguirlo. Limitare numero redirect, byte letti con streaming e timeout complessivo. Non scaricare intere risposte giganti prima di verificare la dimensione.
- Parser HTML/JSON senza esecuzione script; distinguere consegna/ritiro e known/closed/unknown. Non introdurre Browser Rendering o browser headless come requisito occulto del piano gratuito.
- Ricevuta anteprima firmata, breve, legata a utente e URL; il nome corretto manualmente è un campo separato. Non fidarsi di indirizzi/orari rinviati dal browser senza verifica della ricevuta.
- Limitare le richieste per identità e gruppo con un meccanismo persistente verificato, senza assumere che una mappa JavaScript sia globale. Anche questo consumo D1 entra nelle misure di quota.
- Se fonte o parser falliscono, mantenere disponibile l'inserimento manuale. Un nuovo errore della fonte non modifica gli snapshot storici.

## 15. Cron e processi periodici

Il template usa un Cron ogni 5 minuti in staging e ogni minuto in produzione. Sono frequenze tecniche di recupero, non una garanzia che ogni evento sia eseguito al secondo. L'account Free ammette un numero limitato di trigger; conteggiare quelli degli altri progetti. I cron sono UTC. [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)

Implementare un solo orchestratore `scheduled()` che:

1. Seleziona un numero limitato di sondaggi/turni scaduti tramite indici.
2. Applica la stessa transizione idempotente usata dalle API, senza saltare più posizioni in attesa durante l'inattività.
3. Processa un numero limitato di proiezioni Sheets se abilitate.
4. Esegue pulizie limitate di prove e registri temporanei secondo la conservazione approvata.
5. Registra solo durata, ID richiesta/esecuzione, conteggi ed esito tecnico, senza dati di pranzo o credenziali.

Limitare lavoro e subrequest per invocazione; il Cron Free ha un budget CPU ristretto. Una coda crescente deve produrre un segnale operativo, non un ciclo infinito. `ctx.waitUntil` non è una coda durevole e non esonera dai limiti del runtime.

Una lettura o mutazione a `orderCutoffAt` deve chiudere/rifiutare correttamente anche con Cron disattivato. Un sondaggio con vincitore unico recuperato dopo entrambe le scadenze crea una sola volta l'ordine già chiuso e avanza il turno secondo il piano.

## 16. Primo deploy di staging

Prima del deploy devono esistere entry point, asset, schema applicato, binding D1 e secrets necessari. Non distribuire dati o strumenti di fixture. Se l'origine Worker effettiva non è ancora nota, eseguire il primo deploy con API protette che rifiutano audience non configurate e sync Google disabilitata; non aggiungere bypass temporanei. Copiare l'URL restituito e completare origine Google, variabili e secondo deploy.

Eseguire dalla radice dopo avere configurato staging:

```text
npm ci
npm run typecheck
npm test
npm run test:integration
npm run test:e2e
npm run build
npm run test:runtime
npm run tutorial:build
npm run check:release
npm run check:config -- staging
npx wrangler deploy --dry-run --env staging
npx wrangler deploy --env staging
```

Le migrazioni staging della sezione 8 precedono il deploy. Il dry-run controlla bundle e configurazione, non prova le autorizzazioni Google o la correttezza dei dati remoti. Verificare che gli asset siano quelli appena generati e che il tutorial riporti lo stesso commit.

Dall'URL HTTPS restituito:

1. Aprire landing, privacy, tutorial e login a 320/390/1440 px.
2. Verificare che `/#/app` da anonimo richieda Google e conservi la destinazione.
3. Entrare con utente A, creare il gruppo e verificare la persistenza D1 dopo refresh.
4. Invitare B ed eseguire scelta, due richieste, chiusura, recensioni e storico personale.
5. Tentare lettura e mutazione con C estraneo, anche conoscendo gli ID.
6. Collegare il foglio privato, abilitare la sync, verificare due righe e la somma numerica. Revocare il permesso e confermare che nuovi ordini D1 continuino a riuscire.
7. Verificare avatar Google, assenza foto e immagine Google non raggiungibile: negli ultimi due casi compare il predefinito.
8. Provare proposte simultanee, retry e revoca membro concorrente.

Conservare un verbale con commit, ambiente, prove reali/fixture e limiti rimasti. Non dichiarare superata la fase 1 senza login Google e mutazione D1 reali su staging.

## 17. Tutorial e Static Assets

Mantenere le dieci varianti lingua–tema previste. Playwright registra componenti dell'app candidata con dati sintetici e API di test locali. HyperFrames monta le scene; WebVTT e trascrizione derivano dal medesimo copione.

- Generare dopo la build web e prima del deploy, in `apps/web/dist/tutorial/<git-sha>/<locale>/<theme>/`.
- La landing risolve gli URL con la base `/` e punta al git SHA della propria build.
- Ogni MP4 deve stare sotto 25 MiB, limite per singolo asset. Comprimere e verificare durata, qualità e decodifica; non tagliare le lingue per aggirare il limite. Se necessario valutare una destinazione media separata con costo e accesso approvati.
- Una scena mancante, un render fallito, un sottotitolo assente o un mismatch di commit interrompono la pubblicazione.
- Gli asset Vue non comprendono `docs/`, configurazioni, migrazioni, fixture o screenshot diagnostici privati. Il Worker bundler include solo codice necessario al runtime; verificare la directory caricata.

## 18. GitHub Actions e pubblicazione di produzione

### Credenziali CI

1. Nel dashboard Cloudflare aprire **Account API tokens** e creare un token dedicato al rilascio, usando il template per modifica Workers come punto di partenza.
2. Limitare l'account al solo account della piattaforma. Abilitare soltanto i permessi richiesti da deploy e migrazioni: Workers Scripts e D1 in scrittura. I nomi dei permessi nel dashboard possono cambiare; verificare con un dry-run e il comando previsto. Il job ordinario non deve creare o cancellare database.
3. Non usare Global API Key. Dare al token una scadenza e un responsabile di rotazione. Cloudflare può non offrire la stessa granularità di isolamento per nome Worker che offre per account: non promettere che il solo nome dell'environment limiti i poteri del token.
4. In GitHub creare environment `staging` e `production`. Salvare `CLOUDFLARE_API_TOKEN` come secret e `CLOUDFLARE_ACCOUNT_ID` come variabile/secret dell'environment. Configurare accesso al rilascio secondo le regole del repository e la disponibilità del piano GitHub.
5. Non copiare nel job i secrets runtime Google: sono già memorizzati per ambiente in Cloudflare. Il job non deve stamparli o leggerli dal dashboard.

Fonte: [Cloudflare con GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).

### Workflow presenti

1. **Pull request:** checkout del commit, Node della versione fissata, `npm ci`, tipi, unitari, integrazione D1 locale, E2E, build. Nessun token remoto per codice di PR non affidabile. Non usare `pull_request_target` per eseguire codice della PR con secrets.
2. **Candidato al rilascio:** stessi controlli più `tutorial:build`, verifica manifest SHA e dimensioni asset. Tenere browser ed encoder fissati. Salvare catture di errore come artefatti diagnostici con conservazione limitata, senza dati reali.
3. **Staging:** utilizzare l'environment dedicato, autenticazione token, migrazioni remote compatibili e deploy `--env staging`, poi smoke test reali.
4. **Produzione:** pubblicare esattamente il commit collaudato. Registrare il punto di recupero D1, applicare le migrazioni compatibili e distribuire con `--env production` sito e Worker assieme. Non ricostruire usando versioni di dipendenze differenti.
5. Impostare una concurrency di rilascio per ambiente. Una volta iniziata una migrazione/deploy non cancellare automaticamente il job precedente per pubblicare il successivo: attendere e verificare lo stato.
6. Dopo il deploy verificare landing, login, API protette, asset e un'operazione controllata con account tecnico. Se il rilascio fallisce dopo una migrazione, il vecchio Worker deve restare compatibile con lo schema.

Non è necessario collegare anche Workers Builds al repository se GitHub Actions è il canale scelto. Evitare due sistemi che pubblicano in parallelo lo stesso Worker.

### Comandi finali di produzione

Usarli solo dopo le verifiche di staging e i passaggi di backup:

```text
npx wrangler d1 migrations apply DB --remote --env production
npx wrangler deploy --dry-run --env production
npx wrangler deploy --env production
```

Non confondere il successo di `deploy` con il superamento del collaudo applicativo. Annotare URL reale, versione Worker, git SHA, schema e destinazioni Google effettive.

## 19. Backup, aggiornamenti e recupero

### Backup applicativo di un gruppo

In Impostazioni il creatore scarica un JSON completo del gruppo entro 1 MB/2.000 record. L'importazione crea un altro gruppo di cui l'importatore è creatore, con rotazione ferma, archivio in sola lettura e membri da reinvitare. Non trasferisce proprietà, credenziali, preferenze, inviti, voti individuali o collegamento Sheets. Non riassociare automaticamente gli ID storici agli account reali.

La UI contrassegna lo storico importato: il file può essere modificato da chi lo possiede e non costituisce una nuova prova dell'identità degli autori. Non commetterlo, non usarlo come fixture e custodirlo nello spazio aziendale autorizzato. La politica deve prevedere chi lo esporta e conserva. Per volumi oltre il limite occorre un intervento tecnico; non aumentare il limite senza collaudare CPU, memoria e atomicità. Questa funzione non sostituisce il backup dell'intero D1 descritto sotto.

### Prima di una migrazione remota

Verificare il database corretto, registrare il bookmark e produrre un export in una directory privata fuori dal repository:

```text
npx wrangler d1 time-travel info DB --env production
npx wrangler d1 export DB --remote --env production --output PERCORSO_PRIVATO_BACKUP.sql
```

Sostituire il percorso, proteggere il file perché contiene dati personali e verificarne la leggibilità. Non commetterlo né caricarlo come artefatto pubblico. Per retention oltre i 7 giorni Free servono export conservati secondo una politica esplicita; non affidarsi a un bookmark scaduto.

### Recupero

1. Provare prima su staging il recupero del database. Time Travel ripristina dati, non codice Worker, contenuti Sheets.
2. In produzione bloccare controllatamente le scritture durante il ripristino, spegnere temporaneamente la sync e impedire nuovi job di export; mantenere disponibile una pagina di stato.
3. Conservare un export dello stato attuale e registrare il punto scelto. Per un ripristino autorizzato usare:

```text
npx wrangler d1 time-travel restore DB --bookmark BOOKMARK_VERIFICATO --env production
```

4. Verificare schema, conteggi, ricevute, turni correnti e scadenze. Il comando cambia il database: non eseguirlo come controllo di sola lettura.
5. Associare una versione Worker compatibile. Il rollback del codice non annulla automaticamente una migrazione D1 : non trattarlo come rollback dell'intero sistema.
6. L’avatar Google non richiede ripristino di file: verificare il riferimento o usare l’immagine predefinita.
7. Gli export Google possono essere più recenti di D1 ripristinato. Ricostruire una nuova revisione del riepilogo dallo stato D1 scelto, verificando prima di riattivare la sync. Non importarli automaticamente nel DB per riempire il divario.
8. Riattivare le scritture e il Cron solo dopo i controlli; registrare l'intervento e l'eventuale perdita di dati rispetto al punto di recupero concordato.

Fonti: [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [export e comandi D1](https://developers.cloudflare.com/workers/wrangler/commands/d1/).

## 20. Diagnosi per lo sviluppatore

| Sintomo | Verifica | Azione |
| --- | --- | --- |
| Origin Google non consentita | Origine effettiva, schema/porta, client ID dell'ambiente | Correggere origini e GOOGLE_CLIENT_ID nell’ambiente corretto, poi ridistribuire il Worker |
| 401 dopo login | Firma, audience, issuer, expiry, chiavi Google e orologio | Correggere verificatore/configurazione, ripetere login; non bypassare il controllo |
| `/v1/...` risponde HTML | `run_worker_first` e router del Worker | Fare passare tutte le API, incluse inesistenti, dal codice API |
| Binding `DB` assente | Configurazione environment e tipi generati | Ripetere binding non ereditabili e ridistribuire l'ambiente corretto |
| Tabella non trovata | Migrazioni locali/remoto e database ID | Applicare migrazioni nell'ambiente previsto, mai cancellare il DB come prima soluzione |
| Conflitti o doppie righe | Guardie, vincoli e chiavi idempotenza | Correggere il protocollo; testare due istanze e timeout dopo commit |
| D1 quota esaurita | Righe lette/scritte, indici, scansioni e frequenza polling | Ridurre scansioni; mostrare errore ritentabile. Nessun fallback in memoria o nel foglio |
| Worker error 1102 | CPU/memoria su metriche, cache JWT, parser e proiezioni | Riprodurre il carico, ottimizzare o proporre una modifica esplicita del piano |
| Sheets 403/404 | Identità tecnica, API abilitate, condivisione e cartella consentita | Ripristinare accesso/prova e riprendere outbox; l'ordine D1 resta confermato |
| Sheets ha righe duplicate o arretrate | ID applicativi, tentativi incerti e revisione proiezione | Fermare export del gruppo e riconciliare da D1; niente append correttivi ciechi |
| Cron non visibile subito | Ambiente, configurazione trigger, UTC e propagazione | Controllare dashboard/esecuzioni; la scadenza deve comunque valere nelle API |
| Tutorial vecchio o non carica | SHA, base asset, MIME, MP4 sotto 25 MiB, tracce | Ricostruire il commit candidato e pubblicare gli asset coerenti |
| Local funziona, staging no | Secrets e binding specifici per ambiente | Controllare nomi, presenza e audience senza stampare valori segreti |

I log applicativi emettono request ID, durata, stato HTTP, metodo e categoria dell’endpoint, senza ID di gruppo, percorsi completi o query. Usare queste categorie per diagnosticare aumenti di 401/403/429/5xx e richieste lente; collegare allarmi e metriche nel proprio ambiente dopo aver misurato una baseline. Non derivare da questi log la CPU Free, le righe D1 o il volume dell’arretrato: vanno letti nelle metriche del servizio.

La migrazione `0003_job_indexes.sql` sostituisce l’indice generico `outbox_due` con `outbox_ready`, parziale e coprente, senza cancellare dati. Turni e sondaggi usano già `turn_current` e la chiave primaria: non si creano indici duplicati. Applicare tutte le migrazioni in ordine anche nei collaudi; non eseguire soltanto `0001_initial.sql`. Le tabelle residue non sono rimosse prima di averne verificato il contenuto.

Le nuove ricevute tecniche referenziano le entità: non cancellare righe applicative senza includerle nella politica di conservazione dei replay. Le ricevute pregresse rimangono leggibili; questa modifica non introduce cancellazione automatica o modifica dei tempi di conservazione.

Per ogni incidente conservare solo request ID, commit, ambiente, orario UTC, categoria errore e durata. Eventuali comandi di tail/log devono evitare dati personali; non condividere dump con token o chiavi.

## 21. Verifiche di uscita e consegna tecnica

- [ ] Risorse staging e produzione distinte, inventario con proprietari e URL reali.
- [ ] Piano Free verificato; nessuna promessa di costo zero illimitato.
- [ ] CLI e dipendenze fissate, lockfile e tipi Worker coerenti.
- [ ] D1 con migrazioni, vincoli, guardie e indici; test reali di concorrenza.
- [ ] Google reale con audience corretta e isolamento gruppo a ogni richiesta.
- [ ] D1 conferma la richiesta anche con Google offline; ricevuta ripristinata dopo refresh.
- [ ] Sheets collegato con prova e destinazione autorizzata; retry non duplica e non scrive revisioni obsolete.
- [ ] Avatar Google verificato e ripiego sul predefinito.
- [ ] Scadenze esatte senza dipendenza dal Cron; UTC e Europe/Rome verificati.
- [ ] CPU/quote misurate sulle operazioni richieste, incluse cache fredda e proiezioni complete.
- [ ] Dieci tutorial del medesimo commit, asset nei limiti e deploy bloccato su errore.
- [ ] CI senza secrets su PR e senza doppio canale di deploy.
- [ ] Backup/ripristino provati su staging, recupero D1 e riconciliazione Sheets documentati.
- [ ] Privacy completata con soggetti e conservazione reali; impostazioni territoriali verificate, non presunte.
- [ ] Guida utente dell'app priva di account Cloudflare, Wrangler, binding, token e comandi di gestione infrastrutturale.
- [ ] Verbale separa test con fixture, test su Cloudflare e test reali Google/Just Eat. Nessuna casella è completata solo perché descritta in questo documento.

## Eliminazione di un account

La richiesta arriva per email e si esegue a mano. Gli ordini individuali (`personal_orders`) hanno `ON DELETE CASCADE` sul profilo: `DELETE FROM profiles WHERE id=?` li rimuove insieme al profilo. Le righe nei gruppi (membri, richieste, recensioni) non dipendono dal profilo e vanno trattate secondo l’informativa.

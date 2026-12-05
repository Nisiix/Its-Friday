# Passaggi esterni prima del rilascio

Destinatario: sviluppatore incaricato e responsabile tecnico. La piattaforma è implementata localmente; questi passaggi richiedono gli account effettivi. Non inviare chiavi o token in chat. La procedura completa è in [CLOUDFLARE-SVILUPPATORE.md](CLOUDFLARE-SVILUPPATORE.md).

## 1. Cloudflare

1. Accedere all'account destinato alla piattaforma con MFA e verificare Workers Free. Non occorre attivare R2 o un piano a pagamento.
2. Dalla radice eseguire `npx wrangler login` e `npx wrangler whoami`; verificare l'account prima di creare risorse.
3. Eseguire una volta `npx wrangler d1 create its-friday-staging` e `npx wrangler d1 create its-friday-production`.
4. Copiare gli UUID restituiti nei rispettivi `env.staging.d1_databases` e `env.production.d1_databases` di `wrangler.jsonc`. Il binding resta `DB`. Non usare lo stesso database nei due ambienti. Stato attuale: il D1 di staging è creato e collegato (`3d3c1896-…`); manca quello di produzione. `check:config` rifiuta un UUID condiviso fra ambienti, compreso il locale.
5. Individuare il sottodominio Workers dell'account e impostare le origini HTTPS esatte dei due Worker in `APP_ORIGIN`. Non includere percorsi o hash. Il dominio personalizzato è facoltativo.
6. Il workflow **Rilascio Cloudflare** genera e carica `PREVIEW_SIGNING_KEY` se il Worker non l'ha ancora (staging configurato così il 4 dicembre 2026). In alternativa, generare due chiavi crittografiche distinte di almeno 32 byte e custodirle nel gestore segreti; caricarle con `npx wrangler secret put PREVIEW_SIGNING_KEY --env staging` e il corrispondente comando per produzione. Il valore si inserisce al prompt, senza argomenti o log pubblici.
7. Elencare e applicare le migrazioni prima a staging: `npx wrangler d1 migrations list DB --remote --env staging`, poi `npx wrangler d1 migrations apply DB --remote --env staging`.

Gli ID e i nomi non sono credenziali. Il token API Cloudflare e le chiavi di firma lo sono. Un dry-run non crea l'ambiente remoto e non misura la quota CPU Free.

## 2. Login Google

1. Nel progetto Google della piattaforma configurare Google Auth Platform: nome app, contatti, audience e account di test.
2. Creare un client OAuth **Applicazione web** per sviluppo/staging e uno per produzione. Il flusso è Google Identity Services con callback JavaScript, non un server che riceve un codice OAuth.
3. Aggiungere le origini autorizzate: `http://localhost:5173`, l'origine reale di staging e quella di produzione, ciascuna nel client corretto. Aggiungere `http://localhost:8787` solo se si usa direttamente la UI su quella porta.
4. Copiare il Client ID in `GOOGLE_CLIENT_ID` nelle vars di ciascun ambiente. La UI lo legge dall'API pubblica; non esiste un client secret nel browser.
5. Completare homepage, contatti e privacy nel progetto Google e lo stato di pubblicazione/audience necessario. Provare due account reali più un estraneo.

Gli inviti dell'MVP accettano indirizzi per cui Google è autorevole: Gmail oppure account Workspace con claim `hd` verificato. Il percorso di verifica aggiuntiva per un account Google con email esterna non è ancora implementato: non promettere il supporto di quegli inviti prima di completarlo.

## 3. Riepilogo Sheets, facoltativo

Gli ordini funzionano in D1 anche lasciando `SHEETS_SYNC_ENABLED` a `false`.

1. Abilitare Sheets API e Drive API nel progetto Google. Creare un service account dedicato per ambiente; non serve delega a livello di dominio o Apps Script.
2. Se la policy aziendale permette chiavi JSON, conservarle nel gestore segreti e caricare `GOOGLE_SERVICE_ACCOUNT_JSON` nel relativo Worker tramite `wrangler secret put`. Non commettere il file e non caricarlo in GitHub come artefatto.
3. Predisporre un file di staging dedicato e condividerlo in modifica con l'email tecnica del service account. Non riutilizzare un file con schede aziendali omonime alle aree gestite.
4. Configurare `WORKSPACE_DESTINATIONS` con il dominio reale, gli ID dei Drive condivisi ammessi o gli ID delle cartelle padre ammesse. Esempio di forma JSON da adattare, non destinazione già autorizzata:

```json
[{"domain":"azienda.example","driveIds":[],"folderIds":["ID_CARTELLA_AUTORIZZATA"]}]
```

5. Il dominio viene confrontato con `hd` del creatore verificato. Per i file fuori dai Drive condivisi si controllano la cartella padre diretta e un proprietario del dominio. Un'etichetta digitata dall'utente non autorizza una cartella. Staging e produzione devono usare destinazioni separate.
6. Nell'app, il creatore apre Impostazioni, sceglie il **Gruppo attivo**, inserisce dominio e link del file e avvia la verifica. Crea la scheda `_ItsFriday`, inserisce il codice in A1 e conferma il collegamento entro dieci minuti.
7. Abilitare la sync nelle vars e ridistribuire staging. Verificare due richieste da 9,50 € e 8,00 €: due righe, valori numerici e totale 17,50 €. Provare revoca dell'accesso, retry e recupero di un esito incerto secondo la guida tecnica.

Le aree gestite vengono ricostruite da D1. Gli altri fogli del file non vengono modificati. Dopo un esito di scrittura incerto non forzare l'outbox con modifiche SQL: usare la procedura di riconciliazione.

## 4. Informativa e conservazione

Prima della produzione il titolare deve fornire `PRIVACY_CONTROLLER`, `PRIVACY_CONTACT` e `PRIVACY_POLICY`, con dati e testo effettivi. La pagina rende il testo come contenuto semplice, senza eseguirne HTML. Il controllo di produzione rifiuta i tre valori vuoti.

Definire anche chi gestisce le richieste sui dati, conservazione dei registri e dei backup JSON/SQL, accesso al foglio e localizzazione applicabile. La conservazione automatica dei dati applicativi non è ancora configurata: va implementata sulla politica approvata, come indicato nell'audit. Non considerare il testo generico dell'app un'informativa completa.

## 5. Repository, CI e staging

1. Il repository è [Nisiix/Its-Friday](https://github.com/Nisiix/Its-Friday), ramo `main`; il primo sorgente con lockfile è pubblicato. Caricare il nuovo candidato verificato prima del rilascio.
2. In GitHub creare gli environment `staging` e `production`. Configurare per ciascuno `CLOUDFLARE_API_TOKEN` come secret e `CLOUDFLARE_ACCOUNT_ID` come variabile. Il token deve essere limitato all'account e ai permessi Workers/D1 necessari.
3. Lasciare i secrets runtime Google in Cloudflare. Non renderli disponibili alle pull request. Non aggiungere un secondo canale di deploy concorrente con Workers Builds.
4. Eseguire `npm run check:config -- staging`, poi il workflow manuale **Rilascio Cloudflare** per staging sul commit candidato.
5. Collaudare davvero login Google, isolamento, due richieste, sondaggio, recensioni, scadenze, Sheets, backup/importazione e recupero D1. Misurare CPU, subrequest e letture/scritture D1 sul piano scelto. I test locali non sostituiscono questo passaggio.
6. Registrare esito e limiti. Solo dopo un punto di recupero verificato eseguire lo stesso workflow per produzione sul commit collaudato. Non distribuire con segnaposto o fixture.

## Cosa deve fornire il responsabile

- Accesso all'account Cloudflare e al repository scelto, oppure configurazione delle risorse da parte del suo sviluppatore.
- Progetto/client Google, audience e account autorizzati per il collaudo.
- Dominio e destinazioni Sheets autorizzate, soltanto se si abilita il riepilogo.
- Titolare, contatto, informativa e politica di conservazione reali.
- Per Android: origine HTTPS definitiva, applicationId e versione, JDK/SDK con licenze accettate, chiave di caricamento custodita e certificato Play App Signing. La [guida Android](ANDROID-PLAY-STORE.md) porta questi dati nel comando unico `npm run build:all`.

Non occorrono foto private, bucket avatar, Apps Script o Cloud Run. I normali colleghi usano l'app e non devono configurare Cloudflare.

La richiesta di eliminazione account è accessibile anche pubblicamente da `/#/elimina-account` e usa l'email `PRIVACY_CONTACT`. La procedura è manuale: il titolare deve ricevere e gestire le richieste, con verifica dell'identità, tempi e conservazione reali. Completare questo processo prima della revisione Play Store; il link non equivale a una cancellazione automatica già effettuata.

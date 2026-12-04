# PWA, Android e build unica

Guida per lo sviluppatore. Decisione confermata: PWA installabile dal browser e applicazione Android **Trusted Web Activity (TWA)** per Google Play. Serve Internet per accedere e inviare ordini. Non è prevista una seconda applicazione con dati offline.

## Stato verificato

Il sito ha manifest, icone 192/512 e maskable, icona iOS, modalità standalone, aree sicure e istruzioni di installazione nelle impostazioni. Il test sulla build di produzione locale supera il controllo di installabilità di Chromium. Il service worker conserva soltanto una pagina pubblica di aiuto offline: non salva API, token, profili, piatti o recensioni, né invia richieste in seguito senza un nuovo comando dell'utente.

La confezione Android è in `android/`, con Gradle Wrapper verificato, Android Browser Helper 2.8.0, SDK target 36 e fallback Custom Tabs. Non usa WebView, notifiche, SDK pubblicitari, posizione o pagamenti. Il login rimane quello del sito, eseguito dal browser; va provato su dispositivo reale prima dello store. [Architettura TWA](https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities), [integrazione ufficiale](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide), [browser sicuri per Google](https://developers.google.com/identity/protocols/oauth2/policies#browsers).

**Limite attuale:** su questo computer non sono presenti JDK/Android SDK e manca l'identità di produzione. Non è stato compilato un AAB/APK e non è stata eseguita una prova Android reale. I controlli impediscono di presentare una build incompleta come pronta. Manifest PWA e shell Android non equivalgono a un'approvazione Google Play.

## Il comando unico

Dopo la configurazione iniziale descritta sotto, dalla radice:

```powershell
npm run build:all
```

Il comando:

1. Verifica configurazione Android, JDK, SDK, integrità del Wrapper e variabili di firma. Se manca un prerequisito termina con errore prima del lavoro costoso.
2. Genera le icone dal vettore del progetto e costruisce il sito/PWA.
3. Cattura e rende dieci tutorial della stessa build, poi controlla gli asset.
4. Prepara il bundle Worker con Wrangler in dry-run, senza distribuire.
5. Compila e firma APK e Android App Bundle con Gradle.
6. Raccoglie i risultati in `release/<revisione-web>-android<versionCode>/`:

```text
web/                         sito, manifest, icone e tutorial
worker/                      bundle Cloudflare
android/app-release.aab     file da caricare nel Play Console
android/app-release.apk     installazione diretta per il collaudo
release.json                 revisione, versione e artefatti della build
```

Una build fallita non produce un `release.json` di successo. Il comando non carica file su Google Play e non pubblica su Cloudflare.

Per il collaudo Android di sviluppo, dopo gli stessi prerequisiti ma senza chiave release:

```powershell
npm run build:all -- --debug
```

Questo produce il solo APK debug, non un AAB da distribuire. Usare configurazione/origine di staging e certificato di test, senza aggiungere una firma debug alla produzione.

Restano disponibili `npm run build:web` per il sito e `npm run build:android` per ricompilare la shell. Non occorre ricompilare il pacchetto Android a ogni modifica dei contenuti web, ma ogni rilascio del sito deve restare compatibile con le app installate.

## 1. Prerequisiti del progetto

1. Installare Node.js 24 o successivo, poi `npm ci` nella radice.
2. Eseguire `npx playwright install chromium`: serve per icone, test e tutorial. In Linux/CI usare `--with-deps` dove necessario.
3. Configurare e collaudare Cloudflare/Google secondo [la guida tecnica](CLOUDFLARE-SVILUPPATORE.md). Stabilire l'origine HTTPS definitiva del sito. Non usare localhost nel pacchetto di produzione.
4. Prevedere connessione per il primo download di Gradle, plugin e librerie Maven. I tempi e lo spazio di build sono distinti dai limiti di esecuzione Workers.

## 2. Java e Android SDK su Windows

Le versioni fissate sono Gradle 8.13 e Android Gradle Plugin 8.13.2. Usare JDK 17 o 21; il preflight ammette le versioni 17–23 compatibili con questa distribuzione. Non selezionare un JDK più recente senza aggiornare/verificare anche Gradle e AGP. [Compatibilità AGP](https://developer.android.com/build/releases/agp-8-13-0-release-notes), [scelta del JDK](https://developer.android.com/build/jdks).

1. Installare gli strumenti Android tramite Android Studio/SDK Manager oppure la distribuzione ufficiale a riga di comando. Se si usa il JDK incluso in Android Studio, verificare la versione effettiva nella directory `jbr` prima di impostare il percorso.
2. In SDK Manager installare Android SDK Platform 36, Build-Tools 35.0.0, Platform-Tools e Command-line Tools. I Build-Tools 35.0.0 sono quelli attesi dall'AGP fissato, anche se compile/target sono 36.
3. Leggere e accettare le licenze SDK con gli strumenti ufficiali, soltanto se autorizzati. Il progetto non scrive hash di accettazione per aggirarle e non scarica un SDK di nascosto.
4. Nella sessione PowerShell impostare i percorsi effettivi. Gli esempi sono percorsi da sostituire:

```powershell
$env:JAVA_HOME = 'C:\Percorso\Jdk17'
$env:ANDROID_HOME = 'C:\Percorso\Android\Sdk'
& "$env:JAVA_HOME\bin\java.exe" -version
```

Con i command-line tools già installati, l'equivalente dei componenti SDK è:

```powershell
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" 'platforms;android-36' 'build-tools;35.0.0' 'platform-tools'
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" --licenses
```

Le voci del SDK Manager possono cambiare. Verificare che esistano `platforms/android-36/android.jar` e `build-tools/35.0.0/aapt2.exe`. Su macOS/Linux usare i percorsi e i launcher del proprio sistema; gli script Node della build restano gli stessi.

## 3. Identità e configurazione Android

1. Copiare `android/app-config.example.json` in `android/app-config.json`.
2. Impostare `origin` all'origine HTTPS di produzione, senza percorso/hash/porta. Deve servire la piattaforma e il suo manifest.
3. Scegliere `applicationId`, per esempio `it.azienda.itsfriday`, di cui si gestirà la disponibilità in Play Console. È l'identità Android definitiva: cambiarla dopo la pubblicazione significa pubblicare un'altra app.
4. Impostare `versionCode` intero crescente e `versionName`. Aumentare `versionCode` a ogni nuovo caricamento sullo store. La build non lo incrementa automaticamente, per permettere ricostruzioni controllate.
5. Inizialmente le impronte possono essere `[]`, se la chiave Play App Signing non è ancora disponibile. Il pacchetto è generabile, ma l'associazione TWA non è completa: potrà apparire la barra Custom Tab. Completare il passo 6 prima della distribuzione.

```json
{
  "origin": "https://its-friday.example.it",
  "applicationId": "it.azienda.itsfriday",
  "versionCode": 1,
  "versionName": "0.1.0",
  "sha256CertFingerprints": []
}
```

Questo file contiene **solo configurazione pubblica** e va versionato quando è reale: la CI deve poter rigenerare Digital Asset Links a ogni rilascio del sito. Non inserirvi percorsi di keystore, password o chiavi; il validatore rifiuta campi aggiuntivi. Per una configurazione separata impostare `ANDROID_CONFIG_FILE` a un percorso assoluto oppure relativo alla directory `android/`.

## 4. Chiave di caricamento e firma

Per la release usare una chiave di caricamento conservata dal responsabile, separata dai secrets Cloudflare/Google. Non è il service account di Sheets.

1. Conservare il keystore in uno spazio privato, fuori dal repository, con backup autorizzato.
2. Se serve crearne uno, usare `keytool` del JDK e lasciare che richieda la password, senza inserirla negli argomenti:

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore 'C:\PercorsoPrivato\its-friday-upload.jks' -alias 'its-friday-upload' -keyalg RSA -keysize 2048 -validity 10000
```

3. Impostare nella sola sessione che esegue la build:

```powershell
$env:ANDROID_KEYSTORE_PATH = 'C:\PercorsoPrivato\its-friday-upload.jks'
$env:ANDROID_KEY_ALIAS = 'its-friday-upload'
$storeSecret = Read-Host 'Password keystore' -AsSecureString
$env:ANDROID_KEYSTORE_PASSWORD = [System.Net.NetworkCredential]::new('', $storeSecret).Password
$keySecret = Read-Host 'Password chiave' -AsSecureString
$env:ANDROID_KEY_PASSWORD = [System.Net.NetworkCredential]::new('', $keySecret).Password
npm run build:all
```

Le password passano al processo Gradle e non sono stampate né salvate negli artefatti. Rimuoverle dall'ambiente/chiudere la sessione dopo l'uso. In CI usare il gestore secrets e file temporanei privati. Non caricare il keystore come artefatto e non commettere `local.properties`.

## 5. Prima build e controlli locali

```powershell
npm run check:android
npm run typecheck
npm test
npm run test:integration
npm run test:e2e
npm run build:all
```

Per controllare la PWA separatamente su una build esistente:

```powershell
npm run test:pwa
# Dopo avere generato anche i tutorial:
npm run test:media
```

I test E2E, PWA e tutorial usano 5173/8787: eseguirli in sequenza, con il server di sviluppo fermo. Il test PWA verifica manifest, installabilità Chromium, cache limitata all'aiuto pubblico, ricaricamento senza rete e recupero dopo riconnessione. Il test di una firma/configurazione non sostituisce la compilazione Gradle né l'installazione su Android reale.

Installare l'APK di collaudo su dispositivo/emulatore autorizzato con `adb install -r PERCORSO_APK`. Provare login, invito, selezione del gruppo, scelta diretta/sondaggio, richiesta, ricevuta, recensione, tastiera, rotazione schermo, pulsante Indietro, logout e assenza di rete. Una password o una richiesta non devono essere salvate in log o inviate automaticamente dopo la riconnessione.

## 6. Google Play e Digital Asset Links

1. Il responsabile crea/verifica il proprio account Play Console, sceglie il tipo corretto e paga l'eventuale registrazione. La fonte ufficiale indica **25 USD una tantum**; verificare condizioni e valuta nel proprio account. La build non crea l'account e non esegue pagamenti. [Registrazione](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en).
2. Creare la scheda app con nome/identità corretti e caricare l'AAB in un canale di test. Non caricare l'APK debug come release. Abilitare/configurare Play App Signing secondo la procedura del Console.
3. In Play Console recuperare la SHA-256 del **certificato di firma dell'app distribuita**. Non confonderla con il certificato della chiave di caricamento usata sul PC: possono differire.
4. Aggiungere la SHA-256 completa in `sha256CertFingerprints`. Il build web produce `/.well-known/assetlinks.json` associando certificato e `applicationId`. Pubblicare il sito aggiornato e verificare HTTP 200, JSON e assenza di redirect/autenticazione su quell'URL.
5. Installare l'app dal canale di test Play e verificare che la relazione sia riconosciuta. La TWA deve aprire il dominio corretto; se la verifica fallisce può apparire il browser Custom Tab. Non nascondere la barra con un WebView per aggirare il problema. [Firma e associazioni](https://developer.chrome.com/docs/android/trusted-web-activity/android-for-web-devs).
6. Verificare la politica target API vigente prima di ogni invio: il progetto targetta API 36, ma i requisiti cambiano. Aggiornare insieme AGP/Gradle/SDK se richiesto. [Requisiti target API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en).
7. Per i nuovi account personali soggetti alla regola, la fonte corrente richiede un test chiuso con almeno 12 tester iscritti continuativamente per 14 giorni prima della richiesta di accesso alla produzione. Non presumere che si applichi allo stesso modo a ogni tipo di account. [Requisiti test](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en).

## 7. Privacy, account e scheda store

Completare nome sviluppatore, contatti, descrizione, icone, screenshot, classificazione, accesso per i revisori e Data safety sui dati **effettivamente** trattati dalla piattaforma. Non dichiarare assenza di raccolta dati: esistono login, profili, richieste e recensioni.

L'app crea un profilo al primo login. Per questo è stato aggiunto **Eliminazione dell'account** nelle impostazioni e nel footer, con pagina pubblica `/#/elimina-account`. Il contatto deve essere una vera email di assistenza e la procedura manuale deve essere gestita dal titolare: il pulsante avvia una richiesta, non dichiara che la cancellazione sia già avvenuta. Google consente fra i percorsi web anche un contatto email dedicato. [Requisiti eliminazione account](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en).

Prima dell'invio allo store:

- Compilare e collaudare `PRIVACY_CONTACT`, `PRIVACY_CONTROLLER` e `PRIVACY_POLICY` reali. Il gate di produzione richiede un contatto email valido.
- Stabilire e provare la gestione delle richieste di cancellazione, inclusi D1, ricevute tecniche, Sheets e backup. Definire nel testo effettivo eventuali conservazioni e i tempi, senza inventarli nel codice.
- Gestire anche il caso del creatore di un gruppo: il divieto di trasferimento nella UI non può diventare un impedimento alla richiesta. Il responsabile tecnico deve eseguire il recupero/chiusura autorizzato secondo la politica approvata. Non cancellare gruppi aziendali con un SQL improvvisato.
- Fornire al revisore un percorso di accesso funzionante e autorizzato, senza introdurre un bypass in produzione.
- Verificare Google reale in TWA, rientro dal consenso e cancellazione tramite il contatto. La pagina pubblica deve restare disponibile anche dopo disinstallazione.

Lo store può richiedere ulteriori informazioni o correzioni. Un AAB firmato e una PWA installabile non garantiscono l'approvazione. La pubblicazione resta un'azione esplicita del responsabile dopo il collaudo.

## Diagnosi rapida

| Problema | Controllo |
| --- | --- |
| `app-config.json` mancante | Copiare l'esempio e compilare i valori pubblici; non inventare un package definitivo |
| JDK non trovato/non supportato | `JAVA_HOME`, `java -version`, compatibilità Gradle 8.13 |
| SDK incompleto | `ANDROID_HOME`, platform 36, Build-Tools 35.0.0 e licenze accettate |
| Firma assente | Quattro variabili `ANDROID_KEY*`, file e alias corretti; nessuna password negli argomenti |
| Gradle download/checksum fallito | Rete e checksum ufficiali; non disabilitare la verifica per aggirare l'errore |
| Barra del browser nell'app | Certificato della versione realmente installata, applicationId e assetlinks pubblicato |
| Google rifiuta l'accesso | Origine/client corretti, browser supportato, nessun WebView; confrontare con il browser normale |
| PWA senza pulsante Installa | Criteri del browser, manifest/icone/HTTPS e installazione manuale dal menu; non tutti i browser espongono lo stesso evento |
| Ordine offline | Riconnettersi e inviare di nuovo gli stessi dati; non esiste una coda automatica offline |

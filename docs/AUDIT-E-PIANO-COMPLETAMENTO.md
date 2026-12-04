# Revisione critica e piano di completamento

Revisione del 4 dicembre 2026. Destinatario: committente e sviluppatore. Questo documento confronta il codice con il piano e con le decisioni successive; non certifica un rilascio remoto. Evidenze e comandi sono nel [collaudo locale](COLLAUDO-LOCALE.md).

## Verdetto

La base applicativa è funzionante e verificata localmente. Non è ancora pronta per essere dichiarata collaudata in produzione: mancano account/configurazione effettivi, misure sui limiti Free e prove reali Google/Sheets/Cloudflare. Esistono inoltre parti della specifica ancora parziali, elencate sotto: non sono tutte risolvibili inserendo credenziali.

Non aggiungere servizi a pagamento o nuovi provider per chiudere questi punti senza una decisione esplicita. Per l'MVP restano Workers, D1 e Google; Sheets è facoltativo.

## 1. Coerenza del design

La revisione visiva ha controllato le impostazioni desktop e il modulo della proposta. I test verificano navigazione/profilo, dashboard a 320 px nelle dieci combinazioni lingua/tema e flussi touch a 320×740, 390×844, 844×390 e 768×1024, compresi ordine, ricevuta, gruppo, profilo, guida e dialogo a tre locali.

- Marchio, font locali, arancione, superfici, pannelli, campi e pulsanti seguono lo stesso sistema. Le azioni principali sono riconoscibili e gli errori non dipendono soltanto dal colore.
- Il menu è a sinistra sul desktop e scorre orizzontalmente sul mobile. Il profilo è l’ultima voce a destra; dopo l’accesso il tema si sceglie in Impostazioni. Il selettore del gruppo compare soltanto in Impostazioni → Città.
- **Città** è una denominazione richiesta dal committente per il gruppo, mentre **Comune** identifica il locale. Il testo sotto il selettore chiarisce la differenza; non si devono collegare i due valori automaticamente.
- La scelta parte da un locale. Aggiunta/rimozione delle alternative attiva o disattiva il sondaggio automaticamente; il quarto locale è impedito nella UI e nell'API. Le schede hanno chiavi stabili: rimuovere la prima non sposta il contenuto della seconda in un componente con stato precedente.
- L'anteprima mostra indirizzo, consegna nel giorno selezionato e ultima lettura. Il fallimento della fonte lascia un'indicazione esplicita per l'inserimento manuale.
- Il backup distingue archivio importato e dati operativi. Gli ordini importati sono segnalati in elenco e dettaglio e non accettano nuove recensioni.

**Limiti della verifica:** non è un audit completo WCAG. Servono ancora prove manuali con lettore di schermo, zoom 200/400%, tastiera su tutti i dialoghi e verifica dei contrasti dei controlli, anche negli stati disabilitati. La matrice touch usa Chromium emulato: non sostituisce Safari/iOS, tastiere reali o Android TWA su dispositivo. Data picker e selettore file nativi seguono anche la lingua/configurazione del browser.

Le preferenze nell’intestazione sono state compattate: lingua con bandiera SVG e due lettere, tema con icona sole/luna e opzioni Sistema/Chiaro/Scuro. Verificati tastiera, focus e persistenza; il profilo resta a destra.

## 2. Coerenza dei testi

Sono stati corretti:

- Il significato di **I miei ordini**: contiene i pranzi recensiti dall'utente, come previsto dal piano. La guida lo spiega; le ricevute delle richieste sono nel dettaglio dell'ordine. Le traduzioni del titolo sono state allineate.
- Il riferimento a un generico pulsante Riprova che non esiste nel modulo di richiesta: la guida ora indica di usare nuovamente **Invia richiesta**, con gli stessi dati.
- La promessa eccessiva che ogni bozza fosse sempre conservata: il messaggio generale non la fa più. Il recupero è implementato per richiesta personale e recensione; il test browser verifica esplicitamente la richiesta personale.
- La ricerca della guida, che prima suggeriva di cercare locali o comuni, ora ha un'etichetta coerente con gli articoli.
- I conteggi dei sondaggi usavano il simbolo delle stelle, confondendo voti e recensioni: ora sono chiamati voti.
- Gli stati Sheets distinguono aggiornato, attesa, errore, disattivazione e verifica tecnica di un esito incerto. Non presentano ogni guasto come semplice attesa.
- Le medie usano la formattazione della lingua selezionata; gli orari settimanali seguono quella stessa lingua.
- Le istruzioni per creare gruppi/configurare la rotazione e collegare Sheets sono filtrate per ruolo nella guida. I comandi Cloudflare restano nella documentazione tecnica.

I cataloghi hanno le stesse chiavi e gli stessi parametri nelle cinque lingue. Questo controllo non equivale a una revisione editoriale madrelingua di ogni frase. Restano da completare gli articoli FAQ e i messaggi specifici descritti nel piano sotto; alcuni casi ricevono ancora un errore generico di validazione.

## 3. Flussi verificati e copertura

| Flusso | Evidenza locale | Cosa manca per il collaudo completo |
| --- | --- | --- |
| Landing, privacy, rotta protetta, ritorno dal login | Browser con identità sintetiche | Login Google reale, audience e comportamento del consenso |
| Rotazione personale e per reparto, sequenza congelata, passaggio, assenze | Test di dominio; modifica non salvata preservata durante polling | Sessioni concorrenti reali e casi amministrativi completi sul browser |
| Scelta diretta → due/tre alternative → ritorno a scelta diretta | Test browser con aggiunta/rimozione e pubblicazione | Collaudo mobile del modulo completo |
| Voto unico, vincitore, parità, zero voti, recupero tardivo | Dominio; browser con chiusura a pagina aperta | Cron remoto e risposte concorrenti su staging |
| Sondaggio senza autore attivo | Creatore annulla, senza scegliere il vincitore; test di dominio | Percorso browser amministrativo completo |
| Richiesta personale definitiva e ricevuta | Dominio, SQL, browser e workerd/D1 locale | Due account Google reali e refresh dopo riaccesso |
| Sessione scaduta mentre si invia una richiesta | Test browser: ritorno allo stesso ordine con bozza conservata | Browser mobili e cancellazione del login Google reale |
| Recensione, storico personale, ritiro e statistiche | Dominio e browser per il percorso principale | Matrice completa permessi/filtri/storico con molti dati |
| Anteprima menu e fallback | Parser sintetico, ricevute firmate e consultazione pubblica separata | Stabilità della fonte, condizioni applicabili e CPU su staging |
| Sheets: numeri, stringhe letterali, retry, file estraneo, esito incerto | Adapter D1 e API Google simulate | Permessi Drive/Sheets reali, cambio file durante invio, crash e risposte tardive |
| Backup/importazione | Dominio, HTTP, rollback SQL, workerd/D1 e browser download/import | File rappresentativi, conservazione aziendale e prova con account reali |
| Temi, lingue e layout | Parità cataloghi e dashboard a 320 px, dieci varianti | Accessibilità manuale e tutte le pagine nei due temi |
| Tutorial | Catture della build reale con dati sintetici e render HyperFrames | Controllo finale dei media e riproduzione nel browser per ogni rilascio |

Non sono implementati acquisto, pagamento, caricamento foto o un catalogo universale dei ristoranti: sono esclusioni deliberate della versione concordata, non funzionalità dimenticate.

## 4. Problemi logici corretti nella revisione

1. **Scadenze al commit incomplete.** Il controllo SQL copre ora anche ritiro, creazione del sondaggio prima della chiusura del voto e risoluzione. Una richiesta rimasta in coda non usa soltanto l'ora letta prima della coda.
2. **Alternative duplicate.** Il server rifiuta locali ripetuti, compreso lo stesso menu con nomi differenti. Un sondaggio richiede due o tre alternative; una sola è una scelta diretta.
3. **Perdita della sequenza in modifica.** Il polling non reinizializza la configurazione quando i dati rilevanti non sono cambiati.
4. **Sondaggio bloccato dopo rimozione dell'autore.** Il creatore può annullarlo, conservando la regola per cui soltanto l'autore scioglie la parità.
5. **Gruppo senza responsabile Workspace.** Nessun trasferimento di proprietà; rimozione/declassamento del creatore sono impediti. La ripartenza con un altro creatore usa backup/importazione.
6. **Primo export su un file aziendale generico.** Schede gestite preesistenti prive del marcatore corretto vengono rifiutate. Non si procede a svuotarle.
7. **Risultati Workspace di un gruppo precedente.** Le risposte tardive non vengono mostrate se nel frattempo è cambiato il gruppo selezionato.
8. **Overflow della somma monetaria.** La somma viene validata in centesimi sicuri, anche nel ripristino.
9. **Importazione parziale o con accessi ereditati.** Nuovi ID, storico in sola lettura, nessun invito/permesso ripristinato e creazione atomica del nuovo gruppo. Il file è un archivio fornito dall'importatore, non una nuova attestazione di azioni dei vecchi account.
10. **Tutorial tagliato.** L'inquadratura è stata adattata per includere il modulo e la conferma, senza tagliare il fondo delle catture.

## 5. Rischi strutturali ancora aperti

**Estensione mobile aggiunta dopo la prima revisione:** manifest/icone e service worker sono implementati; il controllo Chromium di installabilità e il test della cache/offline sono superati. Il progetto Android Gradle/TWA e il comando unico sono predisposti, con Wrapper verificato e nessuna nuova dipendenza npm di confezionamento. Non sono stati compilati APK/AAB perché mancano strumenti, identità e firma reali. Questa verifica resta P0 prima di dichiarare l'app Android pronta, insieme a login reale in TWA, associazione del dominio, installazione e revisione Play Store. Vedi [guida Android](ANDROID-PLAY-STORE.md).

È presente un percorso pubblico/in-app di richiesta cancellazione via email, ammesso dalla documentazione Google; non è una cancellazione automatica. Prima della pubblicazione va attivata e provata la procedura del titolare, anche per dati Sheets/backup e creatore del gruppo. La politica di conservazione e l'operazione effettiva non si deducono dalla presenza di un link.

| Priorità | Problema e conseguenza | Intervento |
| --- | --- | --- |
| P0, prima della produzione | Configurazione remota e privacy non completate; nessuna prova di Google reale o CPU Free | Completare il collaudo di staging e il gate di rilascio della fase A |
| P1, prima di aumentare l'uso | `Repository.load` carica l'intero aggregato e `GroupView` invia tutto lo storico; il polling ripete questo lavoro. La paginazione visiva non limita i dati trasferiti | Separare stato corrente e pagine di storico, interrogazioni indicizzate e aggregati SQL |
| P1 | Sheets ricostruisce tutto il riepilogo. Il costo cresce con ordini e recensioni; un esito incerto richiede intervento tecnico | Misurare il volume e, se necessario, introdurre proiezioni incrementali mantenendo serializzazione e riconciliazione |
| P1 | Le ricevute tecniche possono duplicare contenuti dei risultati, inclusi dati del sondaggio. Non esiste ancora una retention completa approvata | Minimizzare i risultati persistiti e definire cancellazione coerente fra DB, export e backup |
| P1 condizionale | Inviti per account Google con email esterna non autorevole sono rifiutati | Aggiungere una verifica dell'indirizzo prima di aprire questo caso d'uso |
| P1 | Le bozze delle proposte/sondaggi non hanno il recupero completo già presente per la richiesta personale | Conservare in memoria per account/gruppo e gestire riaccesso, cambio gruppo e conflitti |
| P2 | Sorgenti e componenti hanno sezioni molto compatte; ci sono tabelle residue non usate (`avatar_orphans`, `sheet_projection_rows`) | Formattazione mirata e migrazione di pulizia dopo verifica che siano vuote e senza riferimenti |
| P2 | Il successivo assegnatario nel dialogo di passaggio non è sempre nominato quando inizia il giro seguente | Calcolare l'anteprima con la stessa sequenza effettiva usata da `openNext` |
| P2 | Lo stato del collegamento nella guida dipende anche dal caricamento asincrono del gruppo | Aggiornare la checklist al cambio del gruppo e del ruolo, con risposte tardive ignorate |

Il backup applicativo ha un limite esplicito di 1 MB/2.000 record. Non è cifrato dal formato, non è un backup automatico e non sostituisce D1 Time Travel. Se si perde l'accesso al creatore prima di avere un file esportato, rimane necessario il recupero tecnico autorizzato dell'infrastruttura.

## 6. Piano completo delle attività residue

### A — Rilascio controllato e verifiche reali, P0

**Dipendenze:** account e dati effettivi del responsabile, elencati in [Da configurare](DA-CONFIGURARE.md). **Responsabili:** sviluppatore per infrastruttura/collaudo; titolare per privacy e conservazione.

1. Configurare staging e produzione separati, OAuth, secrets, policy delle destinazioni e informativa. Mantenere Sheets disattivato finché la destinazione non è verificata.
2. Eseguire il workflow sul candidato e provare login A/B, estraneo C, appartenenze revocate, scadenze esatte e retry dopo commit. Provare due proposte concorrenti, proposta contro sondaggio e revoca concorrente.
3. Collegare un file reale, verificare valori numerici e autorizzazioni; simulare errore, esito incerto e cambio file. Verificare che gli ordini D1 continuino senza Google.
4. Misurare CPU fredda/calda, righe D1, dimensioni risposte, subrequest e batch Sheets. Registrare carico e soglie, senza promettere gratuità illimitata.
5. Provare Time Travel/export SQL su staging, backup/importazione applicativa e recupero dopo interruzione. Registrare Worker, schema, commit e bookmark.

**Accettazione:** verbale remoto con esito delle prove e nessun superamento non gestito del piano scelto. Se il Free non basta, presentare ottimizzazione o costo prima di cambiarlo.

### B — Copertura completa dei flussi e della guida, P1/P2

**Dipendenze:** nessun nuovo provider per bozze, guida o storico. Per email esterne serve una scelta esplicita del servizio/modalità di verifica.

1. Bozze di scelta e sondaggio isolate per account/gruppo, salvate solo in memoria, riprese dopo nuova autenticazione; invalidarle quando il turno cambia. Testare cambio account, gruppo, link d'aiuto e conflitto con una scelta altrui.
2. Completare FAQ per login interrotto, invito scaduto, foglio in sola lettura/revocato, scadenza, richiesta già accettata e turno non assegnato. Dare un'azione disponibile per ogni caso, senza ripetere l'intero onboarding.
3. Correggere checklist asincrona, anteprima del prossimo giro ed etichette specifiche dei sottogruppi. Mostrare esplicitamente l'esito di recupero tardivo del sondaggio.
4. Aggiungere suggerimenti dei locali già esistenti durante il manuale: nome normalizzato e comune, selezione esplicita, nessuna fusione automatica di filiali omonime.
5. Se si conferma il supporto di email Google esterne, implementare prova monouso dell'indirizzo, scadenza, consumo atomico, limiti e retry. Finché manca, mantenere il rifiuto sicuro e spiegare il limite nell'invito.
6. Completare la matrice browser amministrativa e mobile; verificare tastiera/lettore di schermo, focus, contrasti e messaggi in tutte le lingue.

**Accettazione:** nessuna bozza perde dati nei percorsi promessi; guida e permessi concordano; omonimi restano distinti; ogni caso di errore porta a un'azione corretta. Rigenerare e controllare il tutorial dopo le modifiche visibili.

### C — Volumi, interrogazioni e dati, P1

**Dipendenze:** baseline misurata nella fase A e politica di conservazione approvata. Non scegliere limiti arbitrari di conservazione dei dati personali.

1. Introdurre API dello stato corrente e DTO ridotti; usare davvero i cursori nello storico e query dedicate per dettaglio e statistiche. Rendere stabili ordinamento e cursori mentre arrivano nuovi ordini.
2. Indicizzare lo stato/scadenza dei job e limitare il lavoro di Cron rispetto allo storico; verificare i piani delle query. Testare più gruppi e un arretrato senza monopolizzare l'esecuzione.
3. Misurare il batch Google massimo; solo se necessario, adottare coordinate stabili e aggiornamenti incrementali. Non sostituire il blocco degli invii incerti con retry sovrapposti.
4. Minimizzare le ricevute tecniche mantenendo l'idempotenza e cancellare i dati secondo la politica approvata, inclusi backup e copie del riepilogo. Provare il caso di cancellazione con outbox pendente.
5. Per backup oltre il limite MVP, progettare un export/import a parti con manifest, checksum, anteprima e completamento atomico. Non aumentare semplicemente il limite HTTP senza misurare memoria/CPU e limiti D1.

**Stato al 4 dicembre 2026 (punti 1 e 2, parziale):** la vista del gruppo, il dettaglio ordine e lo storico leggono una porzione del D1 (turno/round/sondaggio/ordine correnti più gli ordini richiesti) invece dell'aggregato completo; l'aggregato completo resta per le scritture e quando c'è una scadenza da applicare. La vista non contiene più lo storico (`currentOrder` e `progress` al posto di `orders`); lo storico è paginato dal server con cursore sul criterio di ordinamento, stabile all'arrivo di nuovi ordini. Il Cron usa l'indice `turn_current`. Restano: filtro/ordinamento dello storico calcolati su righe leggere di tutti gli ordini del gruppo, `/venues`, `/me/reviews`, sondaggi storici e backup ancora sull'aggregato completo; misure su staging.

**Accettazione:** payload e lavoro per richiesta limitati dalla pagina/stato corrente; nessun dato perso durante concorrenza, ripristino o pulizia; quote e tempi misurati sul volume concordato.

### D — Manutenzione e consegna, P2

1. Formattare i moduli toccati e rimuovere gli elementi inutilizzati con migrazioni successive, senza riscrivere SQL già applicato.
2. Consolidare le regole di scadenza e di ordinamento nei punti condivisi già esistenti, evitando copie divergenti fra UI e API.
3. Collegare metriche operative e diagnosi sanitizzata al responsabile tecnico; documentare quota esaurita, arretrato e recupero. Non registrare piatti, note, token o chiavi.
4. Ripetere solo i controlli coinvolti dalle modifiche, poi il gate completo del rilascio e il tutorial. Aggiornare questo audit chiudendo i punti con prove verificabili.

**Accettazione:** guida tecnica e codice concordano, una sola pipeline di deploy, procedure di recupero provate e responsabile operativo identificato.

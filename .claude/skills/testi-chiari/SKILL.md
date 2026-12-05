---
name: testi-chiari
description: Scrittura dei testi d'interfaccia di It's Friday in 5 lingue. Usala quando scrivi o cambi etichette, pulsanti, aiuti, errori, guida o landing.
---

# Testi chiari

1. **Di' cosa succede.** Un pulsante nomina l'azione e il suo oggetto ("Invia la mia richiesta"), mai solo "Salva" o "OK" quando c'è ambiguità.
2. **Un termine per concetto.** Usa il glossario del progetto: "ordine di gruppo" (il pranzo pubblicato), "richiesta" (ciò che ciascuno vuole), "ordine individuale" (annotazione privata). Niente sinonimi fra menu, titoli, pulsanti, errori e guida.
3. **Errori utili.** Cosa è successo, poi cosa fare. Mai gergo interno (MVP, rilascio, configurazione) davanti a chi usa l'app.
4. **Aiuto dove nasce il dubbio.** Una riga sotto il campo, collegata con `aria-describedby` e fuori dal `<label>`, così il nome accessibile non cambia.
5. **Niente promesse.** Scrivi ciò che l'app fa oggi. L'acquisto e il pagamento avvengono sul sito del locale o della piattaforma di consegna: dillo dove serve.
6. **Cinque lingue, stesso senso.** Ogni chiave ha `[it,en,de,fr,es]` con gli stessi segnaposto `{nome}`. Traduci il significato, non le parole; controlla lunghezza su telefono (tedesco e francese sono più lunghi). Singolare con `<chiave>One` e `plural()`.
7. **Verifica.** Una chiave usata deve esistere nel catalogo; un'etichetta cambiata va cambiata anche nei test e2e e in `tutorial/build.mjs`. Rileggi il testo nella schermata vera, non solo nel file.

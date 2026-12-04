# Android shell

La configurazione TWA segue la [guida ufficiale Chrome](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide) e usa Android Browser Helper 2.8.0 (Google, Apache-2.0) tramite Maven. Non contiene copie del codice della libreria.

Il Gradle Wrapper 8.13 proviene da `https://raw.githubusercontent.com/gradle/gradle/v8.13.0/gradle/wrapper/gradle-wrapper.jar`. SHA-256 verificato con il checksum ufficiale: `81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f`. Licenza Gradle in `LICENSE-GRADLE.txt`.

La distribuzione Gradle è fissata e verificata da `distributionSha256Sum`. La prima build la scarica dai servizi ufficiali. Java e Android SDK restano prerequisiti dello sviluppatore.

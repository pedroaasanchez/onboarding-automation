# Onboarding-Automatisierungssystem - Bachelorarbeit

Dieses Repository enthält den Quellcode für den Prototyp zur Automatisierung des Onboarding-Prozesses, der im Rahmen der Bachelorarbeit von **Pedro André Sanchez Valdivieso de Souza** entwickelt wurde.


## 📂 Projektstruktur

Dieses Projekt wurde lokal mit `clasp` und modernen Webentwicklungswerkzeugen entwickelt. Der Code ist in die folgenden Verzeichnisse gegliedert:

* **`/clasp_project`**: Das Stammverzeichnis für das lokale Entwicklungsprojekt. Es enthält den gesamten Quellcode, die Tests und die Konfigurationsdateien.
    * **`/src`**: Enthält den gesamten Quellcode der Anwendung.
        * **`/src/backend`**: Der Google Apps Script Code (Controller, Database, APIs), der mit **Rollup** gebündelt wird.
        * **`/src/frontend`**: Die HTML-, CSS- und clientseitigen JavaScript-Dateien, die mit **Vite** gebündelt werden.
    * **`/tests`**: Enthält alle Unit-Tests für das Projekt und spiegelt die Struktur von `/src` wider. Die Tests werden mit **Jest** geschrieben und ausgeführt.
    * **`/docs`**: Enthält die automatisch generierte Dokumentation für das Projekt.
        * **`/docs/code`**: Die vollständige Quellcode-Dokumentation, generiert durch JSDoc. Sie können sie einsehen, indem Sie die `index.html`-Datei in diesem Ordner in Ihrem Browser öffnen.
        * **`/docs/coverage`**: Der Jest-Testabdeckungsbericht. Sie können ihn durch Öffnen der `index.html`-Datei in diesem Ordner einsehen.
* **`/uml`** & **`/out/uml`**: Der Quellcode (`.puml`) und die gerenderten Ausgaben (`.png`/`.svg`) der für die Bachelorarbeit erstellten UML-Diagramme.

**Hinweis:** Das Verzeichnis `/dist` (Distribution) ist nicht in diesem Repository enthalten, da es sich um ein Build-Artefakt handelt, das während des Deployment-Prozesses automatisch aus dem `/src`-Verzeichnis generiert wird.

---

## 🚀 Click-and-Run-Version (für die Bewertung)

Um diesen Prototyp ohne manuelle Einrichtung zu testen, folgen Sie bitte dieser Anleitung. Dadurch wird eine private, voll funktionsfähige Kopie des gesamten Projekts (Google Sheet, Google Form und der gesamte zugehörige Code) in Ihrem eigenen Google Drive erstellt.


### Schritt 1: Projektordner kopieren

1.  Klicken Sie auf den folgenden Link, um den Hauptprojektordner in Google Drive zu öffnen:
    **[➡️ Projektordner öffnen](https://drive.google.com/drive/folders/1Gi5tXjHX47PDRp91On5iDrs35O76zMQu?usp=share_link)**
2.  Klicken Sie oben auf den Ordnernamen (neben dem kleinen Pfeil) und wählen Sie **"Kopie erstellen"**.
3.  Google Drive erstellt einen Ordner namens "Kopie von Google Workspace Project" in Ihrem "Mein Laufwerk". Sie können diesen Ordner umbenennen, wie Sie möchten.

### Schritt 2: Datenbank-Tabelle kopieren

1.  Öffnen Sie den soeben erstellten Ordner in Ihrem Google Drive.
2.  Klicken Sie auf den folgenden Link, um eine Kopie der Google Sheet-Datenbank zu erstellen. Diese Kopie enthält den gesamten Apps Script Code.
    **[➡️ Kopie der Datenbank erstellen](https://docs.google.com/spreadsheets/d/1-f25Zub__-3T4yYJc3aPPO2SZGu4ucrzOoqxfLkZFAg/template/preview)**
3.  Wenn Sie gefragt werden, wo die neue Datei gespeichert werden soll, wählen Sie den in Schritt 1 erstellten Ordner aus.

### Schritt 3: Trigger aktivieren

1.  Öffnen Sie die soeben erstellte Google Sheet-Kopie.
2.  Gehen Sie zu `Erweiterungen > Apps Script`.
3.  Klicken Sie im Skript-Editor auf das Uhren-Symbol ("Trigger") auf der linken Seite.
4.  Klicken Sie auf **"+ Trigger hinzufügen"** und konfigurieren Sie ihn wie folgt:
    * **Auszuführende Funktion:** `onFormSubmit`
    * **Ereignisquelle:** `Aus Tabelle`
    * **Ereignistyp:** `Bei Formularübermittlung`
5.  Klicken Sie auf **Speichern** und autorisieren Sie das Skript, wenn Sie dazu aufgefordert werden.

### Schritt 4 (WICHTIG): Administrator-E-Mail festlegen

Damit das System Sie als Administrator erkennt, müssen Sie Ihre E-Mail-Adresse in den Skripteigenschaften hinterlegen.

1.  Klicken Sie im Apps Script-Editor auf das **Zahnrad-Symbol (⚙️)** auf der linken Seite, um die **Projekteinstellungen** zu öffnen.
2.  Scrollen Sie nach unten zum Abschnitt **"Skripteigenschaften"** und klicken Sie auf **"Skripteigenschaften hinzufügen"**.
3.  Geben Sie die folgenden Werte ein:
    * **Property:** `ADMIN_EMAIL`
    * **Value:** `Ihre-Google-E-Mail-Adresse@gmail.com`
4.  Klicken Sie erneut auf "Skripteigenschaften hinzufügen", um eine zweite Eigenschaft für den Entwicklungsmodus hinzuzufügen:
    * **Property:** `DEVELOPMENT_MODE`
    * **Value:** `true`
    (Dieser Wert stellt sicher, dass alle automatisierten Benachrichtigungen an die oben angegebene ADMIN_EMAIL gesendet werden, anstatt an die produktiven Google Groups der NGO.)
5.  Klicken Sie auf **"Skripteigenschaften speichern"**.

### Schritt 5: Ein neues Formular erstellen

1.  Gehen Sie zurück zu Ihrer Google Sheet-Kopie.
2.  Klicken Sie im Menü auf `Extras > Neues Formular erstellen`. Ein neues, leeres Formular wird erstellt und **automatisch mit dieser Tabelle und dem Dashboard verknüpft**.
3.  Fügen Sie im neuen Formular die folgenden Fragen hinzu (die Titel müssen exakt übereinstimmen):
    * `First Name`
    * `Last Name`
    * `Private Email Address`
    * `Staring Date`
    * `Office`
    * `Supervisor`

### Schritt 6 (Letzter Schritt): Web-Anwendung bereitstellen

Dieser letzte Schritt generiert Ihren persönlichen, funktionierenden Link für die Web-Anwendung.

1.  Klicken Sie im Apps Script-Editor oben rechts auf den blauen **"Bereitstellen"**-Button und wählen Sie **"Neue Bereitstellung"**.
2.  Ein Konfigurationsfenster öffnet sich. Klicken Sie auf das Zahnrad-Symbol ⚙️ neben "Typ auswählen" und wählen Sie **Web-App**.
3.  Stellen Sie sicher, dass bei **"Ausführen als"** Ihr eigenes Google-Konto ausgewählt ist.
4.  Stellen Sie bei **"Wer hat Zugriff?"** die Option **"Jeder mit Google-Konto"** ein.
5.  Klicken Sie auf **"Bereitstellen"**.

Nach Abschluss erhalten Sie einen neuen **Web-App-URL**. Dieser Link ist die URL zu Ihrer funktionierenden Kopie des Onboarding-Dashboards.

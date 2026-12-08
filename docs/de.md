# Elmax

Steuern Sie Ihre **Elmax**-Alarmzentralen aus Gladys: Bereiche scharf und unscharf schalten, Zonen überwachen (Türen, Fenster, Melder), Ausgänge und Rollläden steuern und die in der Zentrale programmierten Szenarien ausführen.

Die Integration nutzt die **Elmax-Cloud** (dasselbe Konto wie die Elmax-App) und kann neuere Zentralen zusätzlich **lokal** im Heimnetz auslesen, ohne vom Internet abzuhängen.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Elmax** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration.

### Elmax-Cloud-Konto

- **E-Mail** und **Passwort**: die der Elmax-App.
- **Zentralen-ID** (optional): leer lassen, um die erste Online-Zentrale des Kontos zu verwenden. Hat Ihr Konto mehrere Zentralen, listet die Schaltfläche **Verbindung testen** sie mit ihrer ID auf.
- **PIN der Zentrale**: erlaubt das Auslesen der Zentrale (Werkseinstellung `000000`, verwendet, wenn das Feld leer ist).
- **Benutzercode**: der am Bedienteil eingegebene Code. Er wird zum Scharf- und Unscharfschalten gesendet und ist **zum Unscharfschalten** aus Gladys **erforderlich**.

### Lokale Verbindung (optional)

Neuere Elmax-Zentralen (lokale API v2, z. B. Phantom64 PRO) antworten direkt im lokalen Netz. Geben Sie ihre **Adresse** (IP) und den **Port** (Standard 443) ein und lassen Sie **HTTPS** aktiviert. Die lokale Verbindung verwendet dieselbe PIN.

Die Zentrale verwendet ein selbstsigniertes Zertifikat: Es wird bei der ersten Verbindung akzeptiert und dann **fixiert** (in `/data` gespeichert). Wird die Zentrale ersetzt oder aktualisiert und ändert sich ihr Zertifikat, meldet die Integration dies: Klicken Sie dann auf **Zertifikat der Zentrale vergessen**.

Sind Cloud **und** lokale Verbindung konfiguriert, bestimmt die Option **Lokale Verbindung bevorzugen**, welcher Kanal zuerst versucht wird. Schlägt dieser fehl, wechselt die Integration auf den anderen: Das Transport-Abzeichen der Geräte zeigt dann einen eingeschränkten Zustand (orangefarbener Punkt) mit dem Grund.

### Aktualisierungsintervall

Die Zentrale wird standardmäßig alle 30 Sekunden gelesen (10 bis 600 s). Nach jedem Befehl wird sie nach 2 und nach 7 Sekunden erneut gelesen, um den neuen Zustand anzuzeigen.

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Meldung nennt die gefundene Zentrale und die Anzahl ihrer Elemente.

## Geräte

Die Geräte erscheinen im Erkennungsbildschirm der Integration. Nur die in der Elmax-App sichtbaren Elemente werden angeboten.

| Elmax-Element          | Gladys-Gerät                                                                                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bereich                | Schalter **Scharf** (ein = total scharf, aus = unscharf), Liste **Scharfschaltmodus** (unscharf, teilweise P1, P2, P1+P2, total, je nach Bereich), schreibgeschützte Sirene **Alarm ausgelöst** |
| Zone (Kontakt, Melder) | Öffnungssensor (offen / geschlossen)                                                                                                                                                            |
| Ausgang                | Ein-/Aus-Schalter                                                                                                                                                                               |
| Rollladen              | Öffnen / Schließen / Stopp und schreibgeschützte Position                                                                                                                                       |

Ein Bereich, der nicht scharf geschaltet werden kann (eine Zone ist offen), lehnt das mit einer eindeutigen Meldung ab.

## Szenen und Dashboards

### Auslöser

- **Elmax-Alarm ausgelöst**: Der Alarm eines Bereichs wurde ausgelöst. Filter: der Bereich. Variablen: Name des Bereichs, Name der Zentrale.
- **Elmax-Bereich scharf oder unscharf**: Ein Bereich hat den Modus gewechselt. Filter: der Bereich, der neue Modus. Variablen: neuer Modus, vorheriger Modus, Name des Bereichs.
- **Elmax-Zentrale online oder offline**: Die Zentrale antwortet nicht mehr oder wieder. Filter: der Status. Variablen: Status, Verbindung (lokal oder Cloud).

Die Zustände (scharf, Alarm, Zone offen) sind auch Gerätefunktionen: Die Standard-Auslöser „Gerätezustand“ funktionieren ebenfalls.

### Aktionen

- **Elmax-Bereich scharf schalten**: ein Bereich oder alle, wenn das Feld leer ist, im gewählten Modus (standardmäßig total). Ausgaben: Anzahl der Bereiche, Modus.
- **Elmax-Bereich unscharf schalten**: ein Bereich oder alle, mit dem konfigurierten Benutzercode. Ausgabe: Anzahl der Bereiche.
- **Elmax-Szenario ausführen**: nach Name oder Nummer. Ausgabe: Name des Szenarios.
- **Elmax-Zentrale lesen**: liest die Zentrale sofort. Ausgaben: Zentrale erreichbar, Alarm ausgelöst, Anzahl scharfer Bereiche, Anzahl offener Zonen.

### Widget „Elmax-Alarm“

Das Dashboard-Widget zeigt die Anzahl scharfer Bereiche und offener Zonen, den Zustand jedes Bereichs (Alarm rot, offene Zone orange) und die Verbindung. Seine Schaltflächen: **Alles scharf** (mit Bestätigung), **Unscharf** (der Benutzercode wird jedes Mal abgefragt und nie im Dashboard gespeichert) und die ersten beiden Szenarien der Zentrale.

## Sicherheit

Passwort, PIN und Benutzercode werden nie in die Protokolle geschrieben. Der Benutzercode wird nur an die Zentrale (oder die Elmax-Cloud) gesendet, im Rumpf der Anfrage.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-elmax/issues).

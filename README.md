# KH-CRM

Version: 3.13.8

## Beschreibung

Internes CRM-System zur Kundenverwaltung,
Vertriebssteuerung und Serviceorganisation.

## Funktionen

- Kundenverwaltung
- Ansprechpartner und Kontakte
- EasyTec ERP Integration
- Microsoft 365 Integration
- Microsoft Entra ID Authentifizierung
- SharePoint Dokumentenverwaltung
- Outlook Kalender und E-Mail
- STARFACE Telefonintegration
- Aufgabenverwaltung
- Aktivitäten und Kundenhistorie
- Verkaufschancen und Vertriebspipeline
- Vertriebskampagnen
- Kundenbesuche und Tourenplanung
- Angebotskalkulation
- Vertriebscontrolling
- Service-Cockpit
- Benutzer- und Rollenverwaltung
- Backup und Restore
- Dark Mode
- Mobile Benutzeroberfläche

## Technologie

- Frontend: React / Vite
- Backend: Node.js / Express
- Datenbank: PostgreSQL 17
- Container: Docker Compose
- Frontend-Dienst: systemd
- Reverse Proxy: Nginx Proxy Manager
- Authentifizierung: Microsoft Entra ID
- ERP: EasyTec / Microsoft SQL Server

## Projektstruktur

backend/          Backend und REST API
frontend/         React Benutzeroberfläche
database/         Datenbankschema und Migrationen

## Konfiguration

.env.example enthält die benötigten Umgebungsvariablen.

Die produktive .env darf nicht in Git gespeichert werden.

## Datenbank

database/schema/khcrm-v3.13.8.sql

Enthält das vollständige Datenbankschema inklusive
Tabellen, Funktionen, Triggern und Berechtigungen.

database/schema/roles.sql

Enthält die PostgreSQL-Rollen ohne Kennwörter.

Eine vollständige Neuinstallation benötigt zusätzlich
initiale Konfigurationsdatensätze und eine lokale
Einrichtung der Zugangsdaten und Systemdienste.

Die bisherigen SQL-Migrationen dienen der Dokumentation.
Das vollständige Schema darf nicht zusätzlich auf eine
bereits initialisierte Datenbank angewendet werden.

## Sicherheit

Keine produktiven Zugangsdaten, Kundendaten,
Datenbanksicherungen oder Tokens im Repository speichern.

## Versionsverwaltung

Repository: Normi76/crm
Hauptbranch: main
Ausgangsversion: v3.13.8

## Lizenz

Nicht zur öffentlichen Verbreitung vorgesehen.

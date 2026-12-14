# Prenotazione laboratori

App web installabile (PWA) per prenotare i laboratori della scuola per giorno e ora di lezione.

## Cosa fa

- **Prenota**: griglia ore × laboratori per il giorno scelto; tocca una cella libera per prenotare (docente, classe, note), anche ogni settimana fino a una data.
- **Prenotazioni**: elenco con ricerca e filtri, esportazione in Excel o copia CSV.
- **Importa file**: Excel (.xlsx, .xls, .ods), CSV, testo (.txt o incollato) e PDF. Dai PDF scansionati il testo viene riconosciuto con l'OCR (italiano); l'anteprima si corregge prima di importare.
  - *Prenotazioni*: colonne `data, ora, laboratorio, docente, classe, note`.
  - *Elenco laboratori*: un nome per riga.
  - *Presenze del personale*: griglia con i numeri dei giorni in intestazione e codici P / F / A / F.Res (come il piano ferie natalizio). I giorni senza nessun presente diventano giorni di chiusura e bloccano le prenotazioni.
- **Laboratori e dati**: laboratori, fasce orarie, personale, giorni di chiusura, backup e ripristino.
- Funziona offline dopo la prima apertura. I dati restano sul dispositivo (usa il backup per spostarli).

Esempi da provare nella cartella `esempi/`.

## Pubblicare su GitHub Pages

1. Carica questi file nella radice del repository.
2. *Settings → Pages → Build and deployment*: Source **Deploy from a branch**, branch **main**, cartella **/ (root)**.
3. Apri `https://<utente>.github.io/<repository>/` e scegli **Installa app** (o "Aggiungi a schermata Home" su iPhone).

Dopo una modifica, cambia `CACHE` in `sw.js` (es. `prenlab-v2`) per aggiornare l'app installata.

# NaNegenMaanden

## Achtergrond

NaNegenMaanden is een Nederlandse documentaire over postnatale depressie, gemaakt door zes studenten van de minor Managen van Creativiteit en Innovatie aan de Hogeschool van Amsterdam. De documentaire brengt persoonlijke ervaringen en verschillende perspectieven in beeld. Het team wil het stigma rond mentale gezondheid na de bevalling doorbreken, het gesprek op gang brengen en meer begrip creëren voor de impact op moeders, partners en naasten.

De website introduceert de documentaire en verkoopt toegang tot één première. Bezoekers bestellen zonder account. Zes teamleden beheren de verkoop en de toegang met individuele accounts.

## Bevestigde premièregegevens

| Onderdeel | Gegevens |
| --- | --- |
| Documentaire | NaNegenMaanden |
| Evenement | Documentairepremière NaNegenMaanden |
| Datum | Woensdag 6 januari 2027 |
| Tijd | 18.30–20.30 uur, Europe/Amsterdam |
| Locatie | LAB111, zaal LAB81/2, Amsterdam, Nederland |
| Maximale ticketvoorraad | 56 |
| Ticketprijs | € 8,00 (800 eurocent) |
| Maximale bruto-ticketomzet | € 448,00 vóór betaal- en andere kosten |

Tijdens het bouwen van de publieke site komen deze gegevens in één centrale configuratie. Vanaf de databasefase is het evenementrecord leidend voor prijs, voorraad, verkooppauze en evenementgegevens. Gebruik tijdzonebewuste timestamps en toon de tijden in Europe/Amsterdam. Bewaar bij elke bestelling de oorspronkelijke prijs en valuta voor bevestiging en afstemming met Stripe.

## Publieke website

- **Home** (`/`) bevat het logo, een filmisch openingsbeeld, de titel, een zorgvuldig geformuleerde introductie, documentaire-informatie, het doel van het project, premièregegevens, actuele ticketbeschikbaarheid, “Bestel je tickets”, veelgestelde vragen en een footer. Voeg de officiële trailer en contactgegevens toe zodra het team die aanlevert.
- **Tickets** (`/tickets`) toont € 8,00 per ticket en de actuele beschikbaarheid. De koper kiest elk geheel aantal tot de resterende voorraad, vult naam, e-mailadres en e-mailbevestiging in en geeft voor ieder ticket de volledige naam van de bezoeker op. De bezoeker controleert de bestelling, accepteert de ticketvoorwaarden, bevestigt kennisname van de privacyverklaring en gaat door naar Stripe Checkout. Bezoekers krijgen dynamisch één naamveld per ticket.
- **Bevestiging** (`/checkout/success`) toont tijdens verwerking een wachtstatus. Na serverbevestiging toont de pagina het bestelnummer, de premièregegevens en voor ieder ticket de naam en eigen QR-code. De koper kan de tickets als PDF downloaden of printen en krijgt uitleg over de bevestigingsmail.
- **Afgebroken checkout** (`/checkout/cancel`) geeft aan dat de aankoop niet is afgerond en biedt een terugweg naar `/tickets`. Een terugkeer vanuit Stripe is op zichzelf geen wijziging van de betaalstatus.
- **Beschikbaarheid** onderscheidt “Uitverkocht” bij 56 verkochte tickets van tijdelijke onbeschikbaarheid door openstaande reserveringen en van gepauzeerde verkoop. Ook directe checkoutverzoeken vallen onder dezelfde databasecontrole.
- **Privacy en voorwaarden** (`/privacy` en `/voorwaarden`) geven inzicht in de verwerking en bewaartermijnen, de prijs, de evenementgegevens en de geldende ticketvoorwaarden. Het team biedt geen vrijwillige annulering of restitutie door de koper. De tekst behoudt verplichte consumentenrechten en verplichtingen bij annulering of een wezenlijke wijziging van het evenement.

Voorgestelde introductie:

> NaNegenMaanden is een documentaire die aandacht vraagt voor postnatale depressie. Door persoonlijke verhalen en verschillende perspectieven zichtbaar te maken, willen we bijdragen aan meer begrip, herkenning en openheid rondom mentale gezondheid na de bevalling.

Neem alleen bevestigde evenementdetails op. Onder meer de speelduur, het specifieke programma, sprekers, getuigenissen, statistieken en medische beweringen vallen buiten de aangeleverde inhoud.

## Vormgeving

De publieke site, checkoutteksten, tickets, e-mails en beheeromgeving zijn Nederlandstalig. Gebruik een mobiele, filmische en redactionele vormgeving met warme ivoor- en beigetinten, gedempt oudroze, houtskoolkleurige tekst en ruime witruimte. De officiële huisstijl heeft voorrang. Besteed aandacht aan contrast, focus, toetsenbordbediening, foutmeldingen bij de velden en ondersteuning van verminderde beweging. Gebruik subtiele animatie en Lucide React waar iconen een functie verduidelijken.

Gebruik het officiële logo, de poster, fotografie en trailer wanneer deze beschikbaar zijn. Gebruik tot die tijd duidelijk gemarkeerde, vervangbare tijdelijke vlakken. Fictieve documentairebeelden en een vervangend gegenereerd logo horen niet bij dit project.

## Technische architectuur

De bestaande Next.js App Router-app met TypeScript, Tailwind, Turbopack, React Compiler en ESLint blijft het uitgangspunt. Cache Components blijven uitgeschakeld. Vercel host de applicatie en GitHub beheert de broncode. De architectuur heeft één Next.js-app met beheerde diensten.

| Onderdeel | Voorgestelde verantwoordelijkheid |
| --- | --- |
| `src/app` | Server Components voor pagina's. Kleine Client Components voor de ticketvelden, statusverversing en camera. |
| `src/app/api` | Route Handlers voor checkout, Stripe-webhooks, geautoriseerde downloads en beheerhandelingen. |
| `src/components` | Herbruikbare publieke en beheercomponenten. |
| `src/lib` | Gedeelde invoerschema's en servermodules voor autorisatie, Supabase, betaalstatus, ticketuitgifte en e-mail. |
| `supabase/migrations` | Versiebeheerde tabellen, functies, toegangsregels en initiële evenementgegevens. |

Supabase PostgreSQL beheert voorraad, betalingen die aan bestellingen zijn gekoppeld, tickets en check-ins. Supabase Auth verzorgt uitsluitend de beheerderssessies. Stripe Checkout verwerkt de betaling, inclusief iDEAL en geschikte betaalmethoden die voor het account beschikbaar zijn. Resend verstuurt transactiemails. Kies in de betreffende fasen een onderhouden QR-generator, browser-scanner en PDF-oplossing en verifieer hun werking op de beoogde omgevingen.

### Gegevensmodel

| Tabel | Belangrijkste gegevens en relaties |
| --- | --- |
| `events` | ID, titel, beschrijving, locatie, zaal, begin/einde, tijdzone, capaciteit, ticketprijs in centen, valuta, verkoopstatus en tijdstempels. |
| `orders` | ID, evenement, uniek bestelnummer, kopersnaam en -e-mail, aantal, prijs en totaal in centen, valuta, betaalstatus, unieke Stripe-sessie en PaymentIntent, reserveringsverval, betaal- en wijzigingstijden, versies van geaccepteerde voorwaarden en bevestigde privacyverklaring. |
| `order_attendees` | Bestelling, volgnummer en volledige naam per gereserveerd ticket. Unieke combinatie van bestel-ID en volgnummer. |
| `tickets` | ID, bestelling, evenement, uniek ticketnummer zoals NNM-0001, gekoppelde bezoeker, QR-tokenhash en zo nodig versleuteld token, status, check-intijd, beheerder en tijdstempels. Eén ticket per betaalde bestelpositie. |
| `admin_users` | Supabase Auth-gebruikers-ID, volledige naam, rol, actief-status en aanmaakdatum. |
| `scan_logs` | Tijd, ticket indien bekend, uitvoerende beheerder, handeling, resultaat en reden voor correcties. |
| `processed_webhook_events` | Uniek Stripe-event-ID, type, verwerkingstijd en resultaat. |
| `email_delivery` | Bestelling, verzendopdracht, status, aantal pogingen, volgende poging, providerreferentie en beperkte foutinformatie. |

Gebruik foreign keys, passende unieke constraints, status- en bedragcontroles, RLS en gerichte indexen, onder meer voor evenement/betaalstatus, openstaande reserveringen, QR-tokenhash en openstaande mailtaken. Bewaar geldbedragen als gehele eurocenten en sla geen betaalkaartgegevens op. Voorgestelde bestelstatussen zijn `pending`, `processing`, `paid`, `failed`, `expired`, `cancelled` en `refunded`. Ticketstatussen zijn `valid`, `checked_in` en `cancelled`. Werk bij gedeeltelijke restituties met een expliciete toewijzing aan tickets en een vastgelegd bedrag, zodat resterende geldige tickets en omzet correct blijven.

De fase 4-migraties gebruiken RLS met standaardweigering en expliciete grants. Alleen de serverrol kan de tabellen lezen en de beschikbare RPC's aanroepen. Geprivilegieerde wijzigingen lopen via databasefuncties in `ticketing_private`. Een order-UUID is de idempotentiesleutel van een checkoutpoging. Totdat het team over herverkoop heeft besloten, blijven terugbetaalde plaatsen administratief bezet.

### Voorraad en betaalverwerking

1. `POST /api/checkout` valideert de invoer op de server, inclusief e-mailbevestiging, aantal en namen. De server bepaalt de prijs en valuta. Een transactiefunctie vergrendelt de evenementrij, controleert verkoopstatus en voorraad en legt bestelling en reservering samen vast. Iedere voorraadmutatie volgt dezelfde vergrendelingsafspraak. Betaalde plus gereserveerde plaatsen blijven samen binnen 56.
2. De server maakt een Stripe Checkout Session met een vaste idempotentiesleutel per bestelpoging, de juiste prijs en een interne bestelreferentie in de metadata. Geef Stripe alleen de gegevens die nodig zijn voor betaling. Sla de sessie-ID en het door Stripe bevestigde vervalmoment op. Stem de reservering af op de sessie. Stripe hanteert voor ingestelde Checkout-vervaltijden een minimum van 30 minuten. [Stripe Checkout Session API](https://docs.stripe.com/api/checkout/sessions/create)
3. Houd plaatsen vast bij onzekere uitkomsten en bij betaalverwerking. Geef ze vrij zodra vaststaat dat er geen betaalbare sessie is aangemaakt, of dat de sessie definitief verlopen of de betaling definitief mislukt is. Een verstreken lokale timestamp of een browserredirect geeft geen plaatsen vrij. Herstel een ontbrekende sessiekoppeling met dezelfde idempotentiesleutel of via afstemming met Stripe. Zorg voor gecontroleerde periodieke afstemming naast webhooks.
4. `POST /api/webhooks/stripe` controleert de Stripe-handtekening op de ongewijzigde requestbody. Verifieer de sessie, bestelreferentie, hoeveelheid, valuta, het bedrag en de definitieve betaalstatus. Behandel dubbele events en events die buiten volgorde binnenkomen met unieke Stripe-event-ID's en toegestane statusovergangen. Bij een bevestigde betaling slaat één transactie de status, tickets en eerste mailtaak op. Bij een betaalmiddel met vertraagde bevestiging blijft de reservering bezet tot een definitieve uitkomst. [Stripe Checkout-fulfilment](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page)
5. Geef een bestelling apart een onvoorspelbaar toegangstoken met beperkte geldigheid, eventueel ingewisseld voor een beveiligde cookie op de bevestigingspagina. Bewaar de hash, beperk toegang tot die bestelling en gebruik dezelfde controle voor status en PDF-download. Bescherm de URL tegen uitlekken via caching, logboeken of referrers. Bestelnummers en Stripe-sessie-ID's zijn geen toegangsbewijs.

### Ticketuitgifte en e-mail

Elk betaald ticket bevat de huisstijl, documentairetitel, bezoekersnaam, ticketnummer, bestelreferentie, € 8,00, datum, tijd, LAB111 en LAB81/2. De QR-code bevat een onvoorspelbaar token zonder persoonsgegevens. De scanner gebruikt straks de hash om het ticket te valideren.

De implementatie leidt het token met HMAC af uit een geheime willekeurige serversleutel, het order-ID en de ticketpositie. Daardoor kan de server de QR-code voor een download of e-mailbijlage opnieuw maken met alleen de hash in het ticketrecord. Voor een veilige herhaalpoging bewaart de mailwachtrij de exacte verzendinhoud tijdelijk versleuteld onder een afzonderlijk afgeleide sleutel.

De e-mail “Jouw tickets voor NaNegenMaanden” gaat automatisch naar de koper en bevat diens naam, bestelnummer, aantal, totaalbedrag, namen en ticketnummers, QR-codes of beveiligde downloadlinks, premièregegevens en instructies voor de ingang. Gebruik een duurzame mailtaak met beperkte retries en een stabiele provider-idempotentiesleutel per verzendopdracht. Bewaar de verzendstatus ook na het verstrijken van de provider-idempotentieperiode. Een bewuste herverzending krijgt een nieuwe verzendopdracht en gebruikt de bestaande tickets. Bij een mailfout blijven bestelling en tickets geldig. [Resend-idempotentie](https://resend.com/docs/dashboard/emails/idempotency-keys)

## Beheer en toegang

- **Login** (`/admin/login`) via Supabase Auth voor zes individueel uitgenodigde teamleden. Elke beschermde pagina, Server Action en Route Handler verifieert de sessie en controleert de actieve autorisatie in `admin_users`. Publieke registratie staat uit.
- **Dashboard** (`/admin`) toont actuele omzet, verkochte, gereserveerde en beschikbare tickets, totaal aantal orders, aantallen ingecheckte en nog verwachte bezoekers, voortgang voor verkoop en check-in en recente aankopen. Leg vast hoe restituties in de omzet en voorraad meetellen.
- **Bestellingen** (`/admin/orders`) toont bestelnummer, kopersnaam en e-mail, aantal, betaalde bedrag, betaalstatus, aankoopdatum en e-mailstatus. Beheerders kunnen zoeken, filteren op betaalstatus, de bestelling met tickets openen, mail opnieuw verzenden en CSV exporteren.
- **Bezoekers** (`/admin/tickets`) toont bezoekersnaam, ticketnummer, koper, bestelnummer, betaalstatus, check-instatus, tijdstip en medewerker. Zoeken kan op bezoeker, koper en ticketnummer. Ondersteun filters voor wel of nog niet ingecheckte bezoekers, handmatige check-in, correctie na bevestiging met auditlog en CSV-export. Gebruik “Niet ingescand”, “Ingescand”, “Ongeldig” en “Geannuleerd”.
- **Scanner** (`/admin/scanner`) gebruikt op iPhone en Android waar mogelijk de achtercamera, via HTTPS. Behandel cameratoestemming, herhaalde detecties en netwerkverlies. Bied handmatig zoeken als terugvaloptie. Geluid of trilling kan de visuele feedback aanvullen.

Het beheer verifieert op de server de Supabase-identiteit en een sessie van maximaal één uur. Afmelding, deactivering of een gewijzigde rol trekt die sessie in. De beheerrol `admin` geeft toegang tot dashboard, klantgegevens, export, herverzending en correcties. De rol `check_in` kan QR-codes scannen en bezoekers opzoeken en inchecken. Bij herverzending bewaart de mailtaak wie de aanvraag deed. De omzet telt alleen betaalde bestellingen. Terugbetaalde tickets blijven voorlopig uit de verkoopvoorraad.

Valideer elke scan op de server en weiger onbekende, onbetaalde, geannuleerde, gerestitueerde en bij een ander evenement behorende tickets. De gecombineerde statuscontrole, conditionele update en auditregistratie lopen in een database-transactie. Bij twee gelijktijdige scans verandert precies één het ticket van geldig in ingecheckt. De tweede ziet de oorspronkelijke check-intijd. Handmatige check-in gebruikt dezelfde functie. Correcties worden apart vastgelegd met medewerker, tijd, reden en oude en nieuwe status.

| Resultaat | Weergave |
| --- | --- |
| Geldig | Groen, “Ticket geldig — bezoeker ingecheckt”, bezoekersnaam, ticketnummer en check-intijd. |
| Dubbel | Oranje, “Dit ticket is al ingescand”, bezoekersnaam en oorspronkelijke check-intijd. |
| Ongeldig | Rood, “Ongeldig ticket”. |
| Verbindingsprobleem | “Validatie is niet beschikbaar”, met mogelijkheid opnieuw te proberen. |

## Beveiliging en privacy

- Houd toegangscontrole op de server en gebruik RLS en expliciete databaseprivileges. Beperk browserrollen tot de strikt noodzakelijke toegang. Beperk de uitvoerrechten op gevoelige databasefuncties. Een service-key omzeilt RLS en hoort alleen in afgeschermde servermodules. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Gebruik Zod of gelijkwaardige schemavalidatie, geparametriseerde queries, veilige tekstweergave en bescherming tegen ongewenste cross-origin mutaties. Beperk gevoelige verzoeken zoals checkout, login, statuscontrole en scans per passend kenmerk met gedeelde limieten. Houd rekening met een gedeeld netwerk bij de ingang.
- Geef publiek alleen noodzakelijke evenement- en voorraadgegevens terug. Log geen contactgegevens, ruwe QR-tokens, downloadlinks of betaalgegevens. Beveilig CSV-export tegen spreadsheetformules en beperk toegang tot de bestanden.
- Gebruik uitsluitend noodzakelijke gegevens voor bestelling, betaling en toegang. Verzamel geen medische gegevens. Leg bewaartermijnen per doel vast en maak het verwijderen of anonimiseren uitvoerbaar. Gebruik geen tracking- of reclamecookies. Controleer vóór livegang verwerkersafspraken, toegang, exportbeheer en privacytekst. [Autoriteit Persoonsgegevens over bewaartermijnen](https://autoriteitpersoonsgegevens.nl/nl/over-privacy/persoonsgegevens/bewaren-van-persoonsgegevens)

## Besluiten en open punten

- **Vastgelegd** – één evenement, 56 tickets, € 8,00, gastbestellingen, individuele QR-tickets, zes beheerders en geen vrijwillige restitutie. Gebruik Stripe-testmodus tijdens ontwikkeling.
- **Nog aan te leveren** – logo, poster, officiële fotografie indien beschikbaar, trailer, huisstijlbestanden en een publiekscontact. Organisator, verantwoordelijke voor persoonsgegevens, eventuele toepasselijke registratie- en belastinggegevens, bewaartermijnen en definitieve voorwaarden moeten vóór livegang worden bevestigd.
- **Nog te besluiten** – verkoopsluiting, afhandeling van terugbetalingen en eventuele herverkoop, door het team goedgekeurde beheerrollen, fallback aan de deur, domein en afzenderadres, en Vercel-abonnement. Zet de productievoorraad pas open na een apart akkoord.
- **Werkafspraak** – afronding per fase, met een overzicht van wijzigingen, uitgevoerde controles en open punten. Wacht op bevestiging voor de volgende grote fase. Commit, push, deployment en livebetalingen vereisen toestemming.

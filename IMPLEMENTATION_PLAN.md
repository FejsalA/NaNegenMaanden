# Implementatieplan NaNegenMaanden

## Status na fase 1

- Bestaande App Router-structuur, `AGENTS.md`, projectconfiguratie, lockbestand en relevante lokale Next.js-documentatie beoordeeld.
- [PROJECT.md](PROJECT.md) bevat de bevestigde premièregegevens, productspecificatie en voorgestelde architectuur. [README.md](README.md) bevat de lokale startinstructies en de geplande inrichting van diensten.
- Baseline op Windows met Node.js 22.15.0 en npm 10.9.2 geslaagd voor ESLint, TypeScript en de productiebuild. De build toont de starterhomepage en de standaard 404-route. Er zijn nog geen functionele tests of integraties.

## Status na fase 2

- De Engelstalige starter is vervangen door een Nederlandstalige premièrepagina met documentaire-introductie, premièregegevens, prijs, gesloten verkoopstatus, FAQ en gedeelde navigatie. De gegevens staan in `src/lib/premiere.ts`.
- `/privacy` en `/voorwaarden` bevatten herkenbare conceptteksten. De filmposter is tijdelijk en de tekstnaam staat op de plek van het nog aan te leveren logo. Trailer en publiekscontact volgen zodra ze beschikbaar zijn.
- ESLint, TypeScript, de productiebuild en HTTP-controles op `/`, `/privacy` en `/voorwaarden` zijn geslaagd. Browsercontrole op mobiel, desktop en met het toetsenbord blijft open omdat de ingebouwde browser niet bereikbaar was en de Firefox-preview niet werd ondersteund.

## Status na fase 3

- `/tickets` toont € 8,00 per persoon en een testvoorraad van 56 tickets. De demo ondersteunt een dynamisch bezoekersveld per ticket, kopersgegevens, e-mailbevestiging, ordercontrole en de voorwaarden en privacyverklaring.
- `/checkout/success` toont een voorbeeld van de wachtstatus. `/checkout/cancel` laat zien hoe een afgebroken poging wordt afgehandeld. De demo houdt de invoer lokaal in de pagina en doet geen reservering, betaling, ticketuitgifte of e-mailverzending.
- ESLint, TypeScript, productiebuild, vijf validatietests en HTTP-controles voor de nieuwe pagina's zijn geslaagd. Een direct bezoek aan de statuspagina met `?paid=true` bleef een voorbeeld van verwerking. De ingebouwde browser was niet bereikbaar. Het dynamisch invullen, teruggaan en doorklikken in een browser blijft te controleren.

## Status na fase 4

- De SQL-migraties definiëren acht tabellen, RLS en functieprivileges. Het officiële evenement is opgenomen met 56 plaatsen, € 8,00 en gesloten verkoop.
- De server kan voorraad opvragen en atomair een order met bezoekers reserveren. Herhaling met hetzelfde order-UUID en dezelfde invoer geeft dezelfde order. Een verlopen lokale reserveringstijd verandert de voorraad niet. Terugbetaalde tickets keren voorlopig niet terug in de voorraad.
- Migraties en SQL-tests zijn uitgevoerd op lokaal PostgreSQL 17.12 met gesimuleerde Supabase-rollen en een minimale `auth.users`-tabel. Twee onafhankelijke sessies probeerden tegelijk de laatste plaats te reserveren. Eén kreeg de plaats en één kreeg `insufficient_inventory`. ESLint, TypeScript, productiebuild en de vijf bestaande validatietests zijn geslaagd.
- Een gekoppeld Supabase-ontwikkelproject en een test via zijn Data API staan open. Het publieke formulier gebruikt nog testgegevens. Koppeling met echte beschikbaarheid en betaalstatus volgt in fase 5.

## Status na fase 5

- De homepage en ticketpagina lezen de actuele voorraad uit Supabase wanneer de Stripe-testcheckout is ingeschakeld. Checkout reserveert atomair, gebruikt uitsluitend de databaseprijs en maakt een Stripe-testsessie met een vaste idempotentiesleutel per order.
- Ondertekende webhooks en het afgeschermde afstemmingsendpoint verwerken bevestigde betalingen, open en vertraagde betalingen, mislukte betalingen en verlopen sessies. Een ontbrekende sessie met een onzekere aanmaakpoging blijft gereserveerd totdat een definitieve uitkomst is vastgesteld.
- De retourpagina leest de betaalstatus via een browsergebonden cookie. Fase 6 voegt ticketuitgifte, e-mail en de definitieve bevestiging toe.
- ESLint, TypeScript, de productiebuild, zeven Node-tests en beide SQL-tests op PostgreSQL 17.12 zijn geslaagd. Een lokale HTTP-proef met PostgreSQL en nagebootste Stripe- en Supabase-API's controleerde prijsvalidatie, de laatste plaats, een onderbroken sessie-aanmaak, ondertekende en herhaalde webhooks, vertraagde betalingen, statusbeveiliging en afstemming van een ontbrekende sessiekoppeling.
- De gehoste Stripe-testbetaling en echte Supabase Data API zijn nog niet getest. Er zijn geen project- of testsleutels geconfigureerd. Ook de definitieve accountconfiguratie van iDEAL/Wero en het inplannen van afstemming staan open.

## Status na fase 6

- Een bevestigde Stripe-betaling geeft één QR-ticket per bezoeker uit en zet één bevestigingsmail klaar in dezelfde databasetransactie. Oudere al betaalde testorders kunnen via afstemming worden aangevuld.
- De bevestigingspagina en PDF-download zijn afgeschermd met de ondertekende statuscookie. De bevestigingsmail bevat de PDF als bijlage. Tijdelijke verzendfouten worden opnieuw geprobeerd met dezelfde versleutelde berichtinhoud en provider-idempotentiesleutel.
- De productiebuild, ESLint, TypeScript, negen Node-tests en drie SQL-tests zijn geslaagd. Een lokale proef met PostgreSQL en nagebootste Stripe-, Supabase- en Resend-API's controleerde dubbele webhooks, afgeschermde download, unieke tickets, mailuitval en retry. De download en mailbijlage zijn gerenderd en de QR-codes uit beide PDF's zijn met de databasehashes vergeleken.
- Gehoste Stripe-, Supabase- en Resend-tests, het plannen van de mailworker en handmatige herverzending via beheer staan open.

## Status na fase 7

- De beheerlogin, activeringspagina en beschermde routes zijn geïmplementeerd. Afmelden en wijzigingen in de beheertoegang trekken opgeslagen beheersessies in. De rol `admin` geeft toegang tot de beheerpagina's.
- Dashboard, orderoverzicht en -details, bezoekersoverzicht, filters, afgeschermde CSV en handmatige herverzending zijn beschikbaar. Het dashboard rekent met de actuele database. Na een dubbele herverzendaanvraag blijft maximaal één verzendopdracht in behandeling.
- ESLint, TypeScript, de productiebuild, elf Node-tests en vier SQL-tests zijn geslaagd. HTTP-proeven met PostgreSQL 17.12 en nagebootste Supabase Auth controleerden activatie, login, directe routes, export, zoekfilters, herverzending, afmelding en het intrekken van toegang. Ook een gewone, een inactieve en een alleen voor check-in aangewezen gebruiker kregen geen beheersessie.
- Zes individuele accounts zijn nog niet ingericht in een gehost Supabase-project. Uitnodigingen, gehoste bezorging en een mobiele browsercontrole staan open. Check-in, correcties en de scanner blijven onderdeel van fase 8.

## Status na fase 8

- `/admin/scanner` verwerkt camerascans en handmatige check-in. Accounts met rol `check_in` mogen de scanner gebruiken. Correcties blijven bij de rol `admin` en vragen een reden en expliciete bevestiging.
- PostgreSQL valideert de order, het evenement en de ticketstatus en registreert de scan in dezelfde transactie. Een dubbele scan krijgt de oorspronkelijke tijd terug. Een correctie legt de voorgaande tijd en medewerker vast en treft alleen de versie die de beheerder zag.
- ESLint, TypeScript, de productiebuild, veertien Node-tests en vijf SQL-tests zijn geslaagd. Een HTTP-proef met PostgreSQL 17.12 en nagebootste Supabase Auth controleerde de wachtende tweede scan, identieke oorspronkelijke check-intijd, handmatige check-in, correctie en beperkte scannerrechten. ZXing las de exacte tokenwaarde uit een door de ticketgenerator gemaakt QR-beeld.
- Cameratoestemming, achtercamera en verbindingsverlies moeten op een echte iPhone en Android-telefoon via HTTPS worden gecontroleerd. De ingesloten browserpreview was niet beschikbaar.

## Fases en afrondingscriteria

| Fase | Werk en resultaat | Afhankelijkheden en controle |
| --- | --- | --- |
| 1 · Inventarisatie en documentatie | Afgerond. Eisen, repo-baseline, verantwoordelijkheden, risico's en beslissingen vastgelegd. | Akkoord voor fase 2 ontvangen. |
| 2 · Publieke site en huisstijl | Publieke pagina's, metadata, vormgeving, FAQ, footer, centrale premièregegevens en gesloten verkoopstatus geïmplementeerd. | Officiële merkbestanden, definitieve juridische tekst en browsercontrole staan open. |
| 3 · Ticketformulier | Testformulier en voorlopige status- en annuleringspagina's geïmplementeerd. | Validatie en routes gecontroleerd. Browsercontrole blijft open. Akkoord nodig voor fase 4. |
| 4 · Supabase en datamodel | Migraties, gesloten evenement, voorraadfuncties, toegangsregels en `.env.example` lokaal afgerond. | PostgreSQL-tests geslaagd. Toepassing en Data API-test op het Supabase-ontwikkelproject staan open. |
| 5 · Voorraad en Stripe | Voorraad, Stripe-testcheckout, ondertekende webhooks, idempotentie en afstemmingsendpoint geïmplementeerd. | Draai de gehoste end-to-end aankoop op een ontwikkelproject met één plaats en controleer accountgebonden betaalmethoden. |
| 6 · Tickets, PDF en e-mail | QR-ticketuitgifte, beveiligde PDF, bevestiging en duurzame e-mailretry geïmplementeerd. | Lokale PDF- en uitvalproef geslaagd. Test het bezorgpad met geconfigureerde gehoste diensten. |
| 7 · Auth en beheer | Login, activatie, autorisatie, dashboard, lijsten, CSV en herverzending geïmplementeerd. | Nodig de zes teamleden uit in het gehoste Supabase-project en doorloop de controles uit de README. |
| 8 · Scanner en check-in | Cameraweergave, servervalidatie, auditlog, handmatige check-in en bevestigde correctie geïmplementeerd. | Gelijktijdigheid en rechten lokaal getest. Een praktijktest op iPhone en Android via HTTPS staat open. |
| 9 · Beveiliging en acceptatie | Doorloop de testmatrix, controleer privacy, uitlekken van tokens, rate limiting, foutpaden en herstelprocedures. Oefen verkoop en entree in een afgescheiden omgeving. | Betrek het team bij de test en registreer uitgevoerde controles, uitkomsten en open bevindingen. |
| 10 · Productie en livegang | Richt productieprojecten, domein, geautoriseerde webhooks, e-mail, beheeraccounts en herstel in. Verifieer de deployment en schakel verkoop afzonderlijk in na akkoord. | Bevestig organisator, juridische teksten, Vercel-plan en kosten, live Stripe-geschiktheid en afzenderdomein. Deployment en livebetalingen vereisen expliciete toestemming. |

De afstemming kan al betaalde testorders uit fase 5 aanvullen met tickets en een mailtaak. De database voorkomt dubbele uitgifte per orderpositie en dubbele bevestigingstaken per order.

## Testmatrix vóór livegang

| Onderdeel | Te verifiëren |
| --- | --- |
| Formulier | Eén en meerdere tickets, juiste aantallen naamvelden, ontbrekende namen, ongeldig of afwijkend e-mailadres, voorwaarden, aantallen boven voorraad en prijs op de server. |
| Stripe | Succesvolle testbetaling, annulering, mislukking, vertraagde bevestiging, dubbele of verlate webhook, verlopen checkout en een onderbroken sessie-aanmaak of -koppeling. |
| Voorraad | Gelijktijdige kopers, vrijgave na definitief verloop, behouden reservering bij verwerking, precies 56 verkocht en afwijzing van ticket 57. Bevestig dat een handmatig API-verzoek ook wordt afgewezen. |
| Bevestiging en e-mail | Veilige verwerking van orderlinks en status, unieke QR-codes, PDF en print, één eerste mail per bestelling, retries na mailfouten en expliciete herverzending zonder nieuwe tickets. |
| Autorisatie | Gast, gewone Supabase-gebruiker, gedeactiveerde en actieve beheerder op pagina's, actions en API's. Test ook afscherming van RLS, exports en downloads. |
| Check-in | Geldige, dubbele, gelijktijdige, onbekende, onbetaalde, andere-event- en geannuleerde scans, handmatige check-in, correctie met auditlog, verbroken verbinding en cameratoegang op iPhone en Android. |
| Gebruik | Mobiele responsiviteit, toetsenbord, leesbare feedback en gerichte CSV-export voor bestellingen en bezoekers. |

Voer na relevante implementatiewijzigingen ESLint, TypeScript, de productiebuild en de betreffende geautomatiseerde tests uit. De voorraadgrens en gelijktijdige check-in vragen integratietests met echte PostgreSQL-transacties. Noteer in dit bestand welke scenario's daadwerkelijk zijn uitgevoerd.

## Risico's en productievereisten

| Risico of afhankelijkheid | Aanpak vóór livegang |
| --- | --- |
| Gelijktijdige checkout of webhook | Gebruik dezelfde evenementvergrendeling voor alle voorraadmutaties, een afzonderlijke idempotentiesleutel voor sessie-aanmaak en unieke constraints voor verwerking, tickets en mailtaken. |
| Open reservering na een providerstoring | Laat een verlopen kloktijd alleen aangeven dat afstemming nodig is. Controleer de providerstatus, waarschuw bij lang openstaande orders en zorg voor snelle geplande en zo nodig handmatige afstemming. Kies het uitvoeringsmechanisme zodra hosting en vereiste intervallen duidelijk zijn. Vercel Hobby ondersteunt voor klassieke Cron Jobs maximaal één uitvoering per dag. [Vercel Cron Jobs](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) |
| Beschikbaarheid betaalmethode | Controleer accountgeschiktheid, activering en de iDEAL-naar-Wero-migratie. Beproef asynchrone betalingen apart en bied alleen betaalmethoden aan waarvan de statusafhandeling is getest. [Stripe iDEAL/Wero](https://docs.stripe.com/payments/ideal) |
| Misbruik van checkout of lek van persoonsgegevens | Beperk verzoeken met gedeelde limieten. Gebruik RLS, minimale grants, korte toegangstokens voor orders, server-only geheimen en logboekredactie. Bescherm persoonsgegevens ook in exports en op gedeelde telefoons. |
| Uitval van e-mail | Een beveiligde PDF blijft beschikbaar op de bevestigingspagina. Bewaar mailtaken en providerreferenties, en regel retry en handmatige herverzending. Voor productie is een geverifieerd Resend-afzenderdomein nodig. [Resend testdomein](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) |
| Slechte wifi, cameraweigering of dubbele scan | Test mobiele verbindingen op locatie, bied handmatige online controle en spreek een gecontroleerde noodprocedure af met het team. Check-in wordt pas bevestigd na serverrespons. |
| Hostingvoorwaarden | Vercel beperkt Hobby tot persoonlijk of niet-commercieel gebruik. Laat de organisator vóór een betaalde lancering bevestigen dat het gebruik is toegestaan, of keur Pro goed als het gebruik commercieel is. De omvang van de première op zichzelf bepaalt de geschiktheid niet. [Vercel Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage) |
| Informatie en tijd tot de première | De officiële huisstijlbestanden zijn nog niet in deze werkmap aangeleverd. De organisator, het publiekscontact, de juridische gegevens en de bewaartermijnen ontbreken in de briefing. Bepaal de verkoopsluiting en plan een praktijktest vóór 6 januari 2027. |

## Productiechecklist

- [ ] Officiële merkbestanden en gecontroleerde Nederlandse publieksinhoud toegevoegd. Contactgegevens bevestigd.
- [ ] Organisator, privacyverantwoordelijke, relevante juridische gegevens, definitieve voorwaarden, bewaartermijnen en afhandeling bij annulering of wijziging bevestigd.
- [ ] Vercel-abonnement en kosten goedgekeurd. Productiedomein en HTTPS ingesteld.
- [ ] Gescheiden Supabase- en Stripe-omgevingen, migraties, databasegrants, RLS, back-up en herstel gecontroleerd. De productievoorraad start op 56 met de verkoop uit.
- [ ] Stripe-account, uitbetalingen, betaalmethoden, webhookgeheim, afstemming en verkoopschakelaar gecontroleerd.
- [ ] Resend-afzenderdomein, DNS, afzenderadres, werkend antwoordadres en bezorging gecontroleerd.
- [ ] Zes individuele beheeraccounts ingericht. Scanner, handmatige check-in, auditlog en noodprocedure aan de deur getest.
- [ ] Testmatrix afgerond. Verkoopsluiting en beleid voor eventuele terugbetalingen en herverkoop bevestigd.
- [ ] Expliciet akkoord voor deployment en livebetalingen verkregen. Verkoop pas daarna geopend.

## Fase 9 en 10 · Productievoorbereiding

De beheerlogin, een Stripe-testbetaling en Resend zijn door de organisator getest. De lokale productiebuild, TypeScript, ESLint, 17 Node-tests bij herhaling en alle zes SQL-suites op een tijdelijke PGlite-database zijn geslaagd. De test voor livebetalingen gebruikt gesimuleerde sessies. Een eerste Node-run had één fout die bij herhaling niet terugkwam.

De organisator heeft publicatie en echte betalingen aangevraagd. De website ondersteunt nu aparte Stripe-omgevingen met controle van sleutel, webhook, sessie en evenement. De nieuwe migratie staat lokaal klaar. De bestaande testdatabase bevat een betaalde testorder. Gebruik voor productie een leeg project, eigen geheimen en een eigen beheeraccount. De installatievolgorde staat in de README.

De website is via de Vercel CLI gepubliceerd op https://nanegenmaanden.vercel.app in het Pro-team NaNegenMaanden. De homepage, ticketpagina met gesloten verkoop, privacy, voorwaarden en login gaven HTTP 200. Beheer en scanner verwezen zonder sessie naar de login. De automatische GitHub-koppeling is niet gelukt.

Het aparte project NaNegenMaanden-Productie is gekoppeld aan Vercel Production. Alle zeven migraties zijn toegepast. Supabase Auth gebruikt de Vercel-URL en openbare registratie staat uit. De dashboardfunctie rapporteert 56 beschikbare tickets, nul verkocht en € 0 omzet. Het evenement accepteert alleen livesessies en de verkoop is gesloten. Supabase Free vereist eigen SMTP voor het aangepaste uitnodigingssjabloon.

Openstaand zijn de activatie en controle van de beheerders, definitieve publieksinformatie, geverifieerde mailafzender, Stripe-livesleutel en live-webhook en praktijkcontrole van bestelling tot entree. Controleer ook de planning voor afstemming en mailherstel.

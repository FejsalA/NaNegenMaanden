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

## Fases en afrondingscriteria

| Fase | Werk en resultaat | Afhankelijkheden en controle |
| --- | --- | --- |
| 1 · Inventarisatie en documentatie | Afgerond. Eisen, repo-baseline, verantwoordelijkheden, risico's en beslissingen vastgelegd. | Akkoord voor fase 2 ontvangen. |
| 2 · Publieke site en huisstijl | Publieke pagina's, metadata, vormgeving, FAQ, footer, centrale premièregegevens en gesloten verkoopstatus geïmplementeerd. | Officiële merkbestanden, definitieve juridische tekst en browsercontrole staan open. |
| 3 · Ticketformulier | Testformulier en voorlopige status- en annuleringspagina's geïmplementeerd. | Validatie en routes gecontroleerd. Browsercontrole blijft open. Akkoord nodig voor fase 4. |
| 4 · Supabase en datamodel | Voeg SQL-migraties, seed met 56 plaatsen en uitgeschakelde verkoop, databasefuncties, RLS en grants toe. Leg omgevingsvariabelen met placeholders vast en maak alleen het voorbeeldbestand trackbaar. | Test op een apart Supabase-project. Controleer anonieme toegang, functieprivileges, constraints en de voorraadtransactie. |
| 5 · Voorraad en Stripe | Koppel echte beschikbaarheid aan de site, activeer Checkout in testmodus, implementeer webhooks, idempotentie, verlopen sessies en herstel van afwijkende betalingen of reserveringen. | Stripe-testaccount met iDEAL/Wero waar beschikbaar. Voer een end-to-end aankoop uit op een tijdelijk evenement met één plaats en test daarna de grens van 56 tickets. |
| 6 · Tickets, PDF en e-mail | Geef tickets met individuele QR-codes uit na betaling. Bouw beveiligde bevestiging, statuscontrole en PDF-download. Verwerk duurzame mailtaken met retries. | Stel testafzender en servergeheimen in. Test meerdere tickets per order, het PDF-resultaat, e-mailuitval en veilige retries. |
| 7 · Auth en beheer | Voeg login voor zes individueel uitgenodigde teamleden, serverautorisatie, dashboard, order- en bezoekersoverzichten, CSV-export en herverzending toe. | Autoriseer expliciet via `admin_users`. Test omzeiling via directe routes, intrekking en de tellingen tegen de database. |
| 8 · Scanner en check-in | Bouw cameraweergave, servervalidatie, auditlog, handmatige check-in en bevestigde correctie. | Test op echte iPhone- en Android-apparaten via HTTPS, inclusief cameratoestemming, netwerkverlies en twee gelijktijdige scans. |
| 9 · Beveiliging en acceptatie | Doorloop de testmatrix, controleer privacy, uitlekken van tokens, rate limiting, foutpaden en herstelprocedures. Oefen verkoop en entree in een afgescheiden omgeving. | Betrek het team bij de test en registreer uitgevoerde controles, uitkomsten en open bevindingen. |
| 10 · Productie en livegang | Richt productieprojecten, domein, geautoriseerde webhooks, e-mail, beheeraccounts en herstel in. Verifieer de deployment en schakel verkoop afzonderlijk in na akkoord. | Bevestig organisator, juridische teksten, Vercel-plan en kosten, live Stripe-geschiktheid en afzenderdomein. Deployment en livebetalingen vereisen expliciete toestemming. |

Fase 5 verwerkt Stripe-events en houdt betrouwbare betaalstatus bij. Fase 6 voegt ticketuitgifte en de eerste mailtaak toe aan dezelfde transactie. Als er tussen beide fasen testorders bestaan, moet de toevoeging al betaalde testorders idempotent kunnen aanvullen of op een nieuwe set testgegevens worden getest.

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

## Overdracht na fase 3

Doorloop het testformulier volgens de [README](README.md) en geef apart akkoord voor fase 4. Fase 4 voegt de Supabase-migraties, het datamodel, de toegangsregels en databasefuncties toe. De officiële merkbestanden en definitieve juridische tekst blijven open.

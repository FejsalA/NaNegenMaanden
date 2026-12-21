# NaNegenMaanden

Website voor de première van een Nederlandse studentendocumentaire over postnatale depressie. De première vindt plaats op woensdag 6 januari 2027, van 18.30 tot 20.30 uur (Europe/Amsterdam), bij LAB111 in zaal LAB81/2 in Amsterdam. De verkoop omvat maximaal 56 tickets van € 8,00.

Lokale map `ticket-website` · GitHub-repository `FejsalA/NaNegenMaanden`.

**Status** · Stripe-testbetalingen geven per bezoeker een QR-ticket uit. Teamleden kunnen de tickets controleren via `/admin/scanner`. Het beheer toont verkoop, bezoekers, check-ins en bevestigingsmails. Zonder testconfiguratie blijft het publieke formulier een demo. De productiekaartverkoop is gesloten.

## Lokaal starten

Gebruik de Node.js 22-versie waarmee deze fase is gecontroleerd, of een compatibele versie. De geïnstalleerde Next.js-handleiding vermeldt Node.js 20.9 als minimum voor Next.js zelf. Gebruik npm en het bestaande `package-lock.json`.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Bekijk de premièregegevens via de navigatie, volg ‘Bekijk tickets’, open de vragen en ga via de footer naar `/privacy` en `/voorwaarden`. Gebruik het toetsenbord om de link ‘Naar de inhoud’ en de FAQ te bedienen.

Open [het ticketformulier](http://localhost:3000/tickets) en kies bijvoorbeeld drie tickets. Vul een verzonnen kopersnaam, tweemaal `alex@example.com` en drie verzonnen bezoekersnamen in. Controleer het testtotaal en de bestelling. Vink beide verklaringen aan en bekijk de voorlopige betaalstatus. Gebruik ‘Test afbreken’ vanuit de ordercontrole om de annuleringspagina te bekijken. Probeer ook een afwijkend bevestigingsadres of een leeg bezoekersveld. De 56 beschikbare tickets zijn testgegevens. Formulierinvoer blijft in het geheugen van de geopende pagina.

| Pad | Huidige inhoud |
| --- | --- |
| `src/app/(public)/` | Homepage, gedeelde navigatie en footer, privacyverklaring, ticketvoorwaarden, ticketformulier en de twee tijdelijke checkoutpagina's. |
| `src/app/layout.tsx`, `src/app/globals.css` | Nederlandse documenttaal, metadata, lettertypes en publieke vormgeving. |
| `src/lib/premiere.ts` | Centrale premièregegevens en Nederlandse weergave van datum, tijd en prijs. |
| `src/lib/ticket-order.ts`, `tests/ticket-order.test.mjs` | Validatie van de demo-invoer en tests voor onder meer namen, e-mail, prijstotaal en de voorraadgrens. |
| `supabase/migrations/`, `supabase/tests/` | Datamodel, eerste evenement, toegangsregels, voorraadfuncties en SQL-tests voor betalingen. |
| `src/app/api/checkout/`, `src/app/api/webhooks/stripe/` | Stripe-test-Checkout, reserveringen, betaalstatus en afstemming met Stripe. |
| `src/app/(public)/checkout/success/`, `src/lib/server/ticket-*.ts` | Bevestiging, afgeschermde PDF-download en verwerking van bevestigingsmails. |
| `src/app/admin/`, `src/lib/server/admin-*.ts` | Uitnodigingsactivatie, login, toegangscontrole, dashboard, bestellingen, bezoekers, CSV en herverzending. |
| `src/app/admin/scanner/`, `src/lib/server/check-in-db.ts` | QR-camera, handmatig opzoeken, servervalidatie en check-in. |
| `public/` | Standaard SVG-bestanden. Officieel beeldmateriaal en huisstijlbestanden zijn nog niet aangeleverd. |
| `package.json`, `package-lock.json` | Scripts en vastgelegde afhankelijkheden. Next.js 16.5.1, React 19.3.1, Tailwind CSS 4.3.3, TypeScript 5 en ESLint 10. |
| `next.config.ts` | React Compiler aan, Tailwind via Turbopack, Cache Components niet ingeschakeld. |
| `tsconfig.json`, `eslint.config.mjs` | Strikte TypeScript-instellingen, alias `@/*`, Next.js- en TypeScript-lintregels. |
| `AGENTS.md` | Repository-instructies. Raadpleeg vóór codewijzigingen de relevante handleidingen onder `node_modules/next/dist/docs/`. |

## Controles

```sh
npm run lint
npm run build
npm exec -- tsc --noEmit --incremental false
npm test
```

De build genereert Next.js-typen. Start een geslaagde productiebuild lokaal met `npm start`. Gebruik op Windows `npm.cmd` als PowerShell het uitvoeren van `npm.ps1` blokkeert. De vier controles zijn in fase 8 uitgevoerd, met Node.js 22.15.0 en npm 10.9.2. Voor Supabase Auth en `npm test` is Node.js 22 of nieuwer nodig. De functionele testmatrix staat in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Geplande omgevingsvariabelen

De huidige publieke pagina's hebben geen dienstcredentials nodig. [`.env.example`](.env.example) bevat de namen en lege voorbeeldwaarden voor sleutels. Bewaar echte lokale waarden uitsluitend in `.env.local` en stel waarden voor preview en productie afzonderlijk in.

| Variabele | Gepland gebruik |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase-project-URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publieke Supabase-sleutel voor de beperkte browserrollen. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase-sleutel die de Postgres-rol `service_role` gebruikt. |
| `STRIPE_TEST_CHECKOUT_ENABLED` | Zet uitsluitend in een geïsoleerde testomgeving op `true` om de databasevoorraad en Stripe-testcheckout te gebruiken. |
| `STRIPE_SECRET_KEY` | Server-only API-sleutel per Stripe-omgeving, in ontwikkeling uitsluitend testmodus. |
| `STRIPE_WEBHOOK_SECRET` | Server-only handtekeninggeheim per webhookbestemming. De lokale Stripe CLI heeft een eigen geheim. |
| `CHECKOUT_STATUS_SECRET` | Willekeurig servergeheim van minimaal 32 tekens voor de ondertekende statuscookie en checkoutlimiet. |
| `CRON_SECRET` | Willekeurig servergeheim van minimaal 32 tekens voor het afgeschermde afstemmingsendpoint. |
| `RESEND_API_KEY` | Server-only sleutel voor transactiemails. |
| `EMAIL_FROM` | Testafzender of afzender op het geverifieerde productiedomein. |
| `NEXT_PUBLIC_SITE_URL` | Vaste publieke basis-URL van de omgeving voor redirects en downloadlinks. |
| `TICKET_TOKEN_SECRET` | Server-only sleutel van 32 willekeurige bytes in base64url. De sleutel leidt QR-tokens af en beveiligt mailinhoud tijdens retries. Houd deze sleutel stabiel voor eerder uitgegeven tickets. |

Geef geheimen nooit een `NEXT_PUBLIC_`-prefix. Beperk servergeheimen tot servermodules en houd ze uit Git, logs en clientcode. Leg extra configuratie pas vast wanneer de toepassing die nodig heeft. [Supabase API-sleutels](https://supabase.com/docs/guides/getting-started/api-keys)

## Service-inrichting

### Supabase en migraties

Maak eerst een apart Supabase-ontwikkelproject en gebruik later een gescheiden productieproject. Initialiseer de CLI-configuratie eenmalig met `supabase init` als die ontbreekt. Meld je daarna aan, koppel het ontwikkelproject en controleer de referentie en de migraties voordat je schrijft. De initiële migratie bevat het première-record met slug `nanegenmaanden`, 56 plaatsen, € 8,00 per ticket en gesloten verkoop. [Supabase-migraties](https://supabase.com/docs/guides/deployment/database-migrations)

```sh
supabase login
supabase link --project-ref PROJECT_REF
supabase db push --remote --dry-run
supabase db push --remote
```

Voer de SQL-tests met een eigenaarssessie uit op een geïsoleerde testdatabase waarop alle migraties zijn toegepast en het première-record nog de beginwaarden heeft. Vul `NANEGENMAANDEN_DEV_DATABASE_URL` lokaal in of gebruik de beveiligde databaseverbinding in je eigen omgeving. De tests rollen hun testdata terug.

```sh
psql "$NANEGENMAANDEN_DEV_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/inventory.sql
psql "$NANEGENMAANDEN_DEV_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stripe_checkout.sql
psql "$NANEGENMAANDEN_DEV_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/ticket_fulfillment.sql
psql "$NANEGENMAANDEN_DEV_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/administration.sql
psql "$NANEGENMAANDEN_DEV_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/check_in.sql
```

De voorraad- en checkoutfuncties zijn alleen beschikbaar voor de serverrol. Houd `ticketing_private` buiten de door Supabase Data API geëxposeerde schema's. De database rekent met de evenementprijs. De checkout hergebruikt bij een retry het order-UUID en de Stripe-idempotentiesleutel. Voor een kosteloze test in de demo blijven deze diensten uitgeschakeld.

### Stripe Checkout en webhooks

1. Pas de migraties toe op een apart Supabase-ontwikkelproject. Gebruik een Stripe-testaccount met de gewenste betaalmethoden. Checkout toont de geschikte, in het Stripe Dashboard ingeschakelde methoden. Controleer daar iDEAL/Wero specifiek. Houd dezelfde Stripe-testomgeving en site-URL aan zolang er testreserveringen openstaan.
2. Kopieer `.env.example` naar `.env.local` en vul de testconfiguratie in. Zet `NEXT_PUBLIC_SITE_URL` op exact de origin die je in de browser gebruikt. Gebruik een test-API-sleutel, `CHECKOUT_STATUS_SECRET`, `TICKET_TOKEN_SECRET` en `STRIPE_TEST_CHECKOUT_ENABLED=true`. Start de Stripe CLI en zet het getoonde ondertekeningsgeheim in `STRIPE_WEBHOOK_SECRET`, gevolgd door een herstart van Next.js.
3. Zet in de ontwikkelomgeving de verkoop voor slug `nanegenmaanden` aan en gebruik voor de eerste proef een capaciteit van één plaats in een schone testdatabase. Voer een aankoop uit vanuit `/tickets` met fictieve namen en Stripe-testbetaalgegevens. Herhaal met twee gelijktijdige aanvragen, een dubbele webhook, uitgestelde betaling en een verlopen sessie. De live API-sleutel wordt in deze fase geweigerd.

```sh
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to localhost:3000/api/webhooks/stripe
```

In de testcheckout verifieert de server de handtekening, haalt de actuele Stripe-sessie op en controleert orderreferentie, hoeveelheid, valuta en bedrag. Betaalbevestiging, ticketuitgifte en de eerste mailtaak worden in één databasetransactie vastgelegd. De betaalstatuspagina en PDF-download gebruiken dezelfde ondertekende browsercookie, geldig voor 48 uur. Een e-mailbijlage blijft onafhankelijk van die cookie bruikbaar. [Stripe-webhooks](https://docs.stripe.com/webhooks) · [Stripe iDEAL/Wero](https://docs.stripe.com/payments/ideal)

**Afstemming.** Vercel roept in productie via `vercel.json` elke tien minuten `GET /api/checkout/reconcile` aan en elke vijf minuten `GET /api/tickets/email`. Beide routes vereisen de header `Authorization: Bearer <CRON_SECRET>`. De eerste taak werkt bekende sessies bij, zoekt ontbrekende Stripe-koppelingen op en vult oudere betaalde bestellingen aan met tickets en een mailtaak. De tweede verwerkt wachtende ticketmails. Als een Stripe-aanmaakpoging een onzekere uitkomst heeft en afstemming geen sessie vindt, blijft de plaats gereserveerd. Onderzoek dan de bestelling en de bijbehorende Stripe-aanvraag met idempotentiesleutel `nanegenmaanden-checkout-<order-UUID>`. Rond een bekende, definitief mislukte of verlopen sessie af via de webhook of afstemming.

### Tickets en PDF

Genereer de voor ticketuitgifte vereiste waarde van `TICKET_TOKEN_SECRET` lokaal en bewaar die in `.env.local` of de beveiligde omgevingsconfiguratie.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

De QR-code heeft één onvoorspelbaar token per ticket. De database bewaart een hash voor latere scannervalidatie. De PDF bevat één A4-pagina per bezoeker, met naam, ticketnummer, QR-code en evenementgegevens. De serverfonts zijn DejaVu Sans en GNU Unifont, met hun licenties naast de bestanden.

### Resend

Stel `RESEND_API_KEY` en `EMAIL_FROM` in. Gebruik voor tests het door Resend ondersteunde afzenderadres `onboarding@resend.dev` en gebruik het e-mailadres van het Resend-account als koper. Gebruik verder fictieve ordergegevens. Bij een bevestigde testbetaling probeert de server de mail direct te verzenden. Roep voor openstaande mailtaken `GET /api/tickets/email` aan met `Authorization: Bearer <CRON_SECRET>`. Per aanroep worden maximaal drie klaargezette taken verwerkt. Dit endpoint kan later periodiek worden aangeroepen.

Een tijdelijke fout houdt de mailtaak beschikbaar voor een retry met dezelfde versleutelde berichtinhoud en dezelfde Resend-idempotentiesleutel. Automatische retries stoppen na maximaal zes pogingen of binnen 23 uur na de eerste poging, zodat ze binnen de 24 uur van Resend blijven. Beheerders kunnen een nieuwe verzending aanvragen op de detailpagina van een betaalde bestelling met geldige tickets. De aanvraag wordt aan het account gekoppeld en gebruikt de bestaande tickets. Voor productie moet het team een afzenderdomein beheren, de DNS-records bij Resend verifiëren, `EMAIL_FROM` instellen en een werkend antwoordadres opgeven. [Resend-testbeperkingen](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) · [Resend-idempotentie](https://resend.com/docs/dashboard/emails/idempotency-keys)

### Beheeraccounts

1. Stel `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` en `NEXT_PUBLIC_SITE_URL` in. Schakel publieke registratie uit in Supabase Auth en stel de Auth Site URL in op dezelfde origin als de website. Voor uitnodigingen aan alle teamleden kan een eigen SMTP-configuratie nodig zijn.
2. Gebruik in de Supabase-mailtemplate **Invite user** een activeringslink zoals hieronder. Schakel kliktracking voor deze uitnodigingen uit. Via het URL-fragment gaat het eenmalige token bij het openen van de pagina niet mee in het HTTP-adres.
3. Nodig de zes teamleden afzonderlijk uit vanuit het Supabase Dashboard. Geef hun Auth-ID vóór activatie elk een actieve rij in `public.admin_users` met de rol `admin`. Voor een al door de organisator ingericht wachtwoordaccount kun je direct `/admin/login` gebruiken.
4. Laat elk teamlid zelf het wachtwoord instellen. Test vervolgens `/admin/login`, de bestellingen en bezoekers, CSV-download en afmelden. Met `active = false` trek je de beheertoegang en bestaande beheersessies direct in.

```html
<a href="{{ .SiteURL }}/admin/activate#token_hash={{ .TokenHash }}">Activeer je beheeraccount</a>
```

```sql
insert into public.admin_users (user_id, full_name, role, active)
values ('VERVANG_DOOR_AUTH_USER_UUID', 'Naam teamlid', 'admin', true);
```

Een beheersessie duurt maximaal één uur. Het systeem verifieert de Supabase-identiteit en de actieve beheersessie op elke beschermde aanvraag. Zoektermen staan tijdelijk in een HttpOnly-cookie in plaats van in de URL. CSV-bestanden volgen het ingestelde filter en behandelen potentieel uitvoerbare spreadsheetcellen als tekst. Het dashboard telt alleen betaalde orders mee voor omzet. In lijn met het huidige voorraadbeleid komen terugbetaalde plaatsen voorlopig niet opnieuw in verkoop. [Supabase-mailtemplates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

### Scanner en check-in

- Een teamlid met rol `admin` of `check_in` kan via `/admin/scanner` een ticket scannen of opzoeken op bezoekersnaam of ticketnummer. Ingelogde teamleden met de rol `check_in` gaan rechtstreeks naar de scanner. Beheerders hebben daarnaast toegang tot het volledige bezoekersoverzicht en correcties.
- Open de scanner op een telefoon via een geldige HTTPS-verbinding. Kies **Start camera** en geef cameratoegang. De scanner vraagt bij voorkeur om de achtercamera en controleert één QR-code per scanronde. Kies **Volgende scan** voor het volgende ticket. Bij verbindingsverlies is validatie geblokkeerd totdat de server weer bereikbaar is. [MDN over cameratoegang](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- Bij een foutieve check-in kiest een beheerder op `/admin/tickets` **Corrigeren**, vult een reden in, vinkt de bevestiging aan en kiest **Bevestig correctie**. De database bewaart de eerdere check-intijd en uitvoerder in het auditlog. Een verouderd formulier kan een nieuwere check-in niet ongedaan maken.
- Test vóór de première met een betaalde testorder op iPhone en Android. Controleer camera toestaan en weigeren, een geldige en dubbele scan, twee telefoons op dezelfde code, een QR-code van buiten het evenement, handmatig opzoeken, correctie, en verlies en herstel van de verbinding.

### Productieomschakeling

1. Maak een leeg productieproject in Supabase en pas alle negen migraties toe. Voer in dat project `update public.events set stripe_live = true where slug = 'nanegenmaanden' and not sales_enabled;` uit vóór de eerste bestelling. Richt de beheerders opnieuw in. Controleer of de voorraad 56 is en de prijs 800 cent.
2. Gebruik in Vercel Production de URL en sleutels van dit project. Stel `NEXT_PUBLIC_SITE_URL` in op de definitieve HTTPS-origin. Gebruik aparte willekeurige geheimen voor `CHECKOUT_STATUS_SECRET`, `CRON_SECRET` en `TICKET_TOKEN_SECRET`. Bewaar de ticketsleutel voor alle uitgegeven tickets.
3. Configureer `EVENT_ORGANIZER`, `EVENT_CONTACT_EMAIL` en `EVENT_RETENTION_NOTICE` met de bevestigde publieksgegevens en controleer de voorwaarden en privacyverklaring. Gebruik voor `EMAIL_FROM` een geverifieerd Resend-domein en vul `RESEND_API_KEY` in.
4. Laat `STRIPE_TEST_CHECKOUT_ENABLED=false`. Gebruik de live Stripe-sleutel en registreer de vier hierboven genoemde gebeurtenissen voor `/api/webhooks/stripe` op de definitieve HTTPS-origin. Bewaar het geheim van die bestemming als `STRIPE_WEBHOOK_SECRET`. Zet `STRIPE_LIVE_CHECKOUT_ENABLED=true` en bouw opnieuw. Controleer de gesloten verkoop vóór het openen.
5. Controleer in Vercel of de twee geplande taken voor afstemming en mail succesvol draaien. Open de verkoop pas na de productiecontrole met `update public.events set sales_enabled = true where slug = 'nanegenmaanden' and stripe_live;`. Pauzeer zo nodig met `sales_enabled = false` zodat bestaande betalingen verwerkt blijven worden.

### Ticketbeheer en persoonlijke tests

Open onder Bestellingen het bestelnummer en kies bij de juiste bezoeker **Ticket annuleren**. Een actieve beheerder geeft een reden en bevestigt de annulering. Alleen een betaald, geldig ticket zonder lopende mailtaak komt in aanmerking. De QR-code vervalt direct. De plaats komt vrij en de betaling en oorspronkelijke orderregels blijven bewaard. Regel eventuele terugbetaling en communicatie afzonderlijk. Een herverzending bevat alleen de overgebleven tickets.

Stel `SANDBOX_ADMIN_ID` in op de Supabase-UUID van de aangewezen beheerder en `STRIPE_SANDBOX_SECRET_KEY` op een afzonderlijke Stripe-testsleutel. Het beheeroverzicht toont die persoon een link naar `/admin/sandbox`. Gebruik daar alleen Stripe-testgegevens. Bij terugkeer controleert de server de betaalstatus en stuurt een ongeldig testticket naar het bevestigde beheerdersadres. De mailtaak controleert de eerste vijf recente, onverzonden tests gedurende het eerste uur ook op de achtergrond. De bestaande live-webhook blijft gescheiden van deze stroom.

### Vercel

Na expliciet akkoord koppelt de beheerder de GitHub-repository, kiest een toegestaan abonnement en configureert gescheiden waarden voor preview en productie. Gebruik de Next.js-build en dezelfde Node.js-versiereeks als de geteste omgeving. Controleer de HTTPS-webhookbestemming, afzender, afstemmingstaken en scanner op de productie-URL. De verkoop blijft gesloten totdat de productiechecklist is doorlopen en livebetalingen apart zijn goedgekeurd. Vercel Hobby is beperkt tot persoonlijk of niet-commercieel gebruik. Bevestig geschiktheid voor dit betaalde evenement vóór de deployment. [Vercel-omgevingsvariabelen](https://vercel.com/docs/environment-variables) · [Vercel Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage)

## Projectdocumentatie

- [PROJECT.md](PROJECT.md) bevat producteisen, vormgeving, routes, gegevensmodel en beveiligingskeuzes.
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) bevat fasen, testmatrix, risico's, externe afhankelijkheden en de productiechecklist.

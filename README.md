# NaNegenMaanden

Website voor de première van een Nederlandse studentendocumentaire over postnatale depressie. De première vindt plaats op woensdag 6 januari 2027, van 18.30 tot 20.30 uur (Europe/Amsterdam), bij LAB111 in zaal LAB2 in Amsterdam. De verkoop omvat maximaal 56 tickets van € 8,00.

Lokale map `ticket-website` · GitHub-repository `FejsalA/NaNegenMaanden`.

**Status** · Fase 3 afgerond. De Nederlandstalige premièrepagina en het testformulier zijn beschikbaar. De ticketverkoop is gesloten. De filmposter heeft een tijdelijke aanduiding en de privacyverklaring en ticketvoorwaarden zijn concepten.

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

De build genereert Next.js-typen. Start een geslaagde productiebuild lokaal met `npm start`. Gebruik op Windows `npm.cmd` als PowerShell het uitvoeren van `npm.ps1` blokkeert. De vier controles zijn in fase 3 uitgevoerd, met Node.js 22.15.0 en npm 10.9.2. Voor `npm test` is Node.js 22 of nieuwer nodig. De functionele testmatrix staat in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Geplande omgevingsvariabelen

De huidige publieke pagina's hebben geen dienstcredentials nodig. Bij de integratiefases komt er een `.env.example` met placeholders. `.gitignore` sluit momenteel alle `.env*`-bestanden uit. Voeg bij die wijziging alleen voor het template een uitzondering toe. Bewaar echte lokale waarden uitsluitend in `.env.local` en stel waarden voor preview en productie afzonderlijk in.

| Variabele | Gepland gebruik |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase-project-URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publieke sleutel voor de beperkte Supabase-rol. De integratiefase bepaalt de uiteindelijke variabelenaam op basis van het gekozen sleuteltype, met voorkeur voor de huidige publishable key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Geprivilegieerde servertoegang. Kies bij inrichting het passende server-only sleuteltype en documenteer de werkelijke naam. |
| `STRIPE_SECRET_KEY` | Server-only API-sleutel per Stripe-omgeving, in ontwikkeling uitsluitend testmodus. |
| `STRIPE_WEBHOOK_SECRET` | Server-only handtekeninggeheim per webhookbestemming. De lokale Stripe CLI heeft een eigen geheim. |
| `RESEND_API_KEY` | Server-only sleutel voor transactiemails. |
| `EMAIL_FROM` | Testafzender of afzender op het geverifieerde productiedomein. |
| `NEXT_PUBLIC_SITE_URL` | Vaste publieke basis-URL van de omgeving voor redirects en downloadlinks. |
| `TICKET_TOKEN_ENCRYPTION_KEY` | Server-only sleutel voor het beveiligen van terug te lezen QR-tokens. |

Geef geheimen nooit een `NEXT_PUBLIC_`-prefix. Beperk servergeheimen tot servermodules en houd ze uit Git, logs en clientcode. Leg extra configuratie pas vast wanneer de toepassing die nodig heeft. [Supabase API-sleutels](https://supabase.com/docs/guides/getting-started/api-keys)

## Geplande service-inrichting

### Supabase en migraties

Maak eerst een apart ontwikkelproject. Gebruik later een gescheiden productieproject. Zodra migraties in `supabase/migrations/` staan, verbind de Supabase CLI met het bedoelde project en controleer de projectreferentie vóór toepassing. De geplande workflow is `supabase link --project-ref <project-ref>`, `supabase db push --dry-run` en daarna `supabase db push` op de gecontroleerde omgeving. Start de evenementvoorraad op 56 met de verkoop uit. Controleer RLS en de uitvoerrechten van transactiefuncties met anonieme en geautoriseerde rollen. [Supabase-migraties](https://supabase.com/docs/guides/deployment/database-migrations)

### Stripe Checkout en webhooks

Gebruik tijdens ontwikkeling uitsluitend Stripe-testmodus. Controleer beschikbare betaalmethoden in het Dashboard en test iDEAL/Wero specifiek. Zodra de webhookroute bestaat, stuurt de Stripe CLI lokale testevents door met `stripe listen --forward-to localhost:3000/api/webhooks/stripe`. Gebruik het door de CLI gemelde geheim in `.env.local`. Configureer in productie een eigen HTTPS-bestemming op `/api/webhooks/stripe` met bijbehorend geheim. Abonneer de bestemming op Checkout-voltooiing, asynchroon succes en mislukken, sessieverloop en de events die nodig zijn voor de gekozen restitutieroute. Controleer de route met echte testsessies. [Stripe-webhooks](https://docs.stripe.com/webhooks) · [Stripe iDEAL/Wero](https://docs.stripe.com/payments/ideal)

### Resend

Gebruik voor tests het door Resend ondersteunde testadres `onboarding@resend.dev` en het e-mailadres van het Resend-account. Test met fictieve orders. Het team heeft nog geen eigen domein of zakelijke mailbox. Voor productie moet het team een afzenderdomein beheren, de vereiste DNS-records bij Resend verifiëren, `EMAIL_FROM` instellen en een werkend antwoordadres opgeven. Controleer bezorging en herverzending vóór het openen van de verkoop. [Resend-testbeperkingen](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)

### Beheeraccounts

Schakel publieke registratie uit en nodig zes teamleden individueel uit via Supabase Auth zodra beheer is geïmplementeerd. Koppel elk gebruikers-ID aan een actieve rij in `admin_users` met de afgesproken rol. Test de login, toegangsweigering en intrekking. Gebruik individuele accounts voor herleidbare check-ins en correcties.

### Vercel

Na expliciet akkoord koppelt de beheerder de GitHub-repository, kiest een toegestaan abonnement en configureert gescheiden waarden voor preview en productie. Gebruik de Next.js-build en dezelfde Node.js-versiereeks als de geteste omgeving. Controleer de HTTPS-webhookbestemming, afzender, afstemmingstaken en scanner op de productie-URL. De verkoop blijft gesloten totdat de productiechecklist is doorlopen en livebetalingen apart zijn goedgekeurd. Vercel Hobby is beperkt tot persoonlijk of niet-commercieel gebruik. Bevestig geschiktheid voor dit betaalde evenement vóór de deployment. [Vercel-omgevingsvariabelen](https://vercel.com/docs/environment-variables) · [Vercel Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage)

## Projectdocumentatie

- [PROJECT.md](PROJECT.md) bevat producteisen, vormgeving, routes, gegevensmodel en beveiligingskeuzes.
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) bevat fasen, testmatrix, risico's, externe afhankelijkheden en de productiechecklist.

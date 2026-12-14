# Arquitectura i estructura de fitxers

Aquest document descriu l'organització actual del codi, el contracte dels motors de mapa i les comprovacions automàtiques. Per al dia a dia de desenvolupament, consulta [`DEV.md`](DEV.md); les regles de contribució per a persones i agents viuen a `AGENTS.md`, un enllaç a la documentació privada del projecte (`local-doc/`), on també hi ha les auditories i els plans datats.

## 1. Visió general

TerritoriADF és una SPA amb dos workspaces:

- **`front/`**: React 19 + TypeScript + Vite + Tailwind CSS 4. El mapa té dos adaptadors intercanviables: **MapLibre GL JS 6** (per defecte) i **Leaflet 1.9 + React Leaflet 5** (fallback).
- **`back/`**: Fastify 5 + TypeScript + Drizzle ORM + SQLite. Gestiona autenticació, hidrants, incidències, OSM, Telegram, tracking MQTT i backups.
- **`docs/`**: guies d'ús, desplegament, OSM, MQTT, PWA, el llibre d'estil ([`STYLEGUIDE.md`](STYLEGUIDE.md)) i aquesta referència d'arquitectura.

## 2. Estructura del repositori

```text
territoriadf/
├── front/
│   ├── public/                     # imatges, icones i GeoJSON públics
│   ├── src/
│   │   ├── map/                    # capa de mapa intercanviable
│   │   │   ├── MapSurface.tsx      # Suspense + error boundary
│   │   │   ├── core/               # contracte i lògica neutral
│   │   │   │   ├── types.ts        # MapEngineProps, specs, MapFocus
│   │   │   │   ├── capabilities.ts # què pot fer cada motor
│   │   │   │   ├── builders.ts     # specs de marcadors, polígons i línies (pur)
│   │   │   │   ├── engineSelection.ts
│   │   │   │   ├── geometry.ts
│   │   │   │   └── zoom.ts
│   │   │   ├── engines/
│   │   │   │   ├── leaflet/        # adaptador Leaflet
│   │   │   │   └── maplibre/       # adaptador MapLibre
│   │   │   ├── shared/             # capes, estils, icones, rutes, vista
│   │   │   └── ui/                 # LayersPanel, MapAttribution i MapErrorBoundary
│   │   ├── components/             # només el shell: no carreguen dades
│   │   │   ├── layout/             # MapPanel, Panel, BottomSheet, TabBar
│   │   │   ├── lists/              # llistes i exportació a PDF
│   │   │   ├── panel/              # PanelTabs, LazyTabs i tabs/
│   │   │   └── shared/             # UI compartida (accessos, avisos, selector)
│   │   ├── contexts/               # AuthContext, AdfContext, AppConfigContext
│   │   ├── features/               # una carpeta per domini: adfs, hidrants, incidencies,
│   │   │                           # map-view, osm, telegram, tracking i users, amb
│   │   │                           # api.ts, consultes, mutations i components
│   │   ├── hooks/                  # geolocalització, polling i comportament del mapa
│   │   ├── shared/                 # api/ (client i crides transversals), query/, hooks/, ui/, errors/
│   │   ├── styles/                 # Tailwind i estils compartits
│   │   └── utils/                  # funcions pures amb nom propi (fronteres, temps, PDF, offline...)
│   ├── index.html
│   └── vite.config.ts
├── packages/
│   └── contracts/                  # contractes compartits back/front (Zod): permisos, incidències, estats OSM i conversions
│       └── src/
├── back/
│   ├── src/
│   │   ├── app.ts                  # buildApp(): plugins, guards i rutes (no escolta cap port)
│   │   ├── server.ts               # bootstrap: listen, MQTT i aturada ordenada
│   │   ├── plugins/                # auth (sessió), originGuard (origen de les mutacions), authorize, errors, openapi
│   │   ├── routes/                 # endpoints; cada mòdul registra les seves rutes amb Zod + preHandler
│   │   ├── services/               # OSM, Telegram, MQTT, hidrants...
│   │   ├── db/                     # esquema Drizzle, createDatabase(), repositoris i migracions
│   │   ├── scripts/                # seed, importació, migracions, utilitats
│   │   ├── utils/
│   │   └── permissions.ts          # re-exporta la matriu de permisos del paquet de contractes
│   └── data/                       # SQLite local (no versionada)
├── docs/
├── scripts/                        # desplegament, backups, Nginx, MQTT
├── .github/workflows/ci.yml
├── docker-compose.yml
└── package.json                    # workspaces packages/contracts + front + back
```

L'accés a dades dels serveis i les rutes passa sempre pels repositoris de `back/src/db/repositories/` (un per entitat: ADFs, hidrants, incidències, usuaris, identitats MQTT, tokens d'accés, Telegram i jobs); cap ruta ni servei no importa `db` ni l'esquema. Els scripts de `back/src/scripts/` en són l'excepció deliberada.

Els jobs (`jobs`, migracions `0024` i `0025`) són feines llargues que no viuen dins d'una petició. El push d'OSM n'és l'únic ús: els `POST` responen `202` amb el `jobId`, un worker del procés llegeix la cua i desa el progrés a la fila, i en arrencar els jobs `running` sense senyal de vida tornen a `queued` i es reprenen (ADR 0020, `local-doc/decisions/0020-push-d-osm-com-a-job.md`). El senyal és `heartbeat_at`, que el worker refresca cada 30 s: amb dos processos sobre la mateixa BD, el que arrenca no es queda el push d'un worker viu. Els acabats es guarden 30 dies i els esborra el passi diari de retenció del monitoratge; els actius no es toquen.

Un mòdul gran es parteix i el fitxer de l'entrada només ajunta les peces, perquè els cridadors i els tests continuen veient un sol objecte o una sola funció:

- `monitoringRepository.ts` → `repositories/monitoring/` (per domini) i `hidrantsRepository.ts` → `repositories/hidrants/` (consultes, escriptures bàsiques i estat de sincronització).
- `services/osmPushSync.ts` → `services/osmPush/` (`items`: crear, actualitzar i esborrar un hidrant; `notify`: l'avís de conflictes). El push s'encua des de les rutes i el fa `services/syncJobs.ts` (worker del procés), amb la feina i el progrés a la taula `jobs` (`db/jobsTable.ts` i `db/repositories/jobsRepository.ts`).
- `routes/monitoring.ts`, `routes/osm.ts` i `routes/telegram.ts` → un directori germà amb els `register*Routes()` de cada grup de rutes i un `shared.ts` només per al que fan servir dos mòduls o més (guards i, al monitoratge, les respostes). Un esquema d'una sola ruta viu al mòdul que la declara.

`back/eslint.config.mjs` imposa 300 línies de codi per fitxer i no té cap excepció (V6-05 i V4-19): qui arribi al sostre parteix el fitxer, com aquests.

La connexió s'obre amb `createDatabase(path)` (`back/src/db/database.ts`), que retorna `{ sqlite, db, inTransaction, close }`; la del procés viu a `back/src/db/index.ts` i `buildApp({ database })` la decideix per a l'aplicació que construeix (ADR 0016). `runMigrations(handle)` (`back/src/db/migrate.ts`) és l'únic lloc del procediment de migració: el fan servir `npm run db:migrate -w back` i el setup de la suite.

Els tests del front viuen al costat del codi que proven (`*.test.ts` / `*.test.tsx`), no en una carpeta `tests/` separada.

### 2.1 Model de dades: tags d'hidrant

La taula `hidrants` (`back/src/db/schema.ts`) separa tres tipus de dades:

- `osm_tags`: el que es publica a OSM. El pull i el push el mantenen sincronitzat i és l'única font de la posició publicada.
- `service_tags`: informació de servei que **no** va a OSM (observacions, accés, claus). És compartida: qualsevol sessió iniciada, de qualsevol ADF, la llegeix quan consulta els hidrants d'una ADF; les respostes anònimes no la inclouen. Decisió i motius: ADR 0005, `local-doc/decisions/0005-tags-de-servei-dels-hidrants.md`.
- `private_tags`: **reservat** per a dades que només ha de veure l'ADF propietària. L'API no l'escriu i no en retorna contingut: la columna es manté a `'{}'`. Fer-la servir requereix un ADR que reemplaci el 0005.

`sync_status` és `NOT NULL DEFAULT 'SYNCED'`: les consultes amb `NOT IN` i `!=` descarten les files `NULL` en silenci, i un hidrant sense estat desapareixeria del mapa, del panell OSM i del push alhora.

Totes les taules de l'aplicació són `STRICT` (migració `0019_strict_tables`): SQLite rebutja un valor del tipus equivocat en lloc de convertir-lo, així que un `"null"` de text no pot acabar en una columna d'enter. Com que no es pot alterar una taula a `STRICT`, la migració les reconstrueix (CREATE + còpia + DROP + RENAME) amb les claus foranes desactivades pel migrador, i deixa un `PRAGMA foreign_key_check` abans i després; `database.test.ts` comprova que totes ho són, que no hi ha òrfens i que un valor del tipus equivocat falla.

Les columnes d'enumeració (`sync_status`, `role`, `estat`, `prioritat`, `origin`…), les coordenades i els comptadors tenen una clau `CHECK` a la BD (migració `0020_check_constraints`, ampliada per la `0024_useful_marten_broadcloak` amb el `kind` i el `status` de `jobs`). L'`enum` de Drizzle només és un tipus de TypeScript i no arriba al DDL: sense la restricció, la BD acceptava qualsevol text i una fila amb un estat inventat desapareixia en silenci de les consultes que filtren per estat. Les llistes s'agafen de les constants de `@territoriadf/contracts` per no tenir-les duplicades; les coordenades queden dins de ±90/±180, els codis HTTP de `monitoring_events` dins de 100–599 (o `0`, que marca un error del navegador sense resposta HTTP al darrere) i els comptadors no poden ser negatius. Les regles físiques de cada taula (índexs, únics, claus primàries compostes i `CHECK`) viuen a `back/src/db/constraints.ts`, no a `schema.ts`, perquè el sostre de `max-lines` d'aquell fitxer no ha de créixer; `schema.ts` en fa una crida per taula. Com que una taula existent no pot rebre una restricció, la migració la reconstrueix igual que la `0019` i les taules noves tornen a ser `STRICT`. Compte: `drizzle-kit generate` no escriu `STRICT` als `CREATE TABLE` de reconstrucció (ni un `foreign_keys` que funcioni dins de la transacció), així que cada migració d'aquest tipus s'acaba d'escriure a mà; `docs/DEV.md` ho recorda i `database.test.ts` ho vigila. `npm run db:check -w back` compta les files que incomplirien una regla abans de migrar (una fila dolenta faria fallar la còpia a mitges). Les regles són una llista única al script, amb les llistes del contracte: les de la `0020` i les de `jobs`. Si la taula encara no existeix, la regla es dona per bona com a pendent de migrar. `database.test.ts` prova que un valor fora de llista, una coordenada fora de rang, un rol desconegut, un comptador negatiu i un job amb `kind` o `status` inventats es rebutgen.

### 2.2 Columnes JSON

Les columnes que guarden JSON (`adfs.osm_relations`, `bbox`, `center` i `boundary_geojson`; `hidrants.osm_tags`, `service_tags`, `private_tags`, `sync_error` i `remote_osm_tags`; `incidencia_events.dades`) es declaren a `back/src/db/schema.ts` amb `text(..., { mode: "json" }).$type<...>()`. Drizzle fa `JSON.stringify` en escriure i `JSON.parse` en llegir, i el tipus és el del contracte compartit (`string[]`, `AdfBbox`, `HidrantOsmTags`, `IncidenciaEventDades`...). El tipus SQL continua sent `TEXT`: la migració `0013_json_columns` només normalitza les dades existents.

La deserialització no valida la forma. Per això `back/src/utils/jsonColumns.ts` valida cada valor amb l'esquema Zod del contracte en llegir-lo i, si no encaixa, registra l'error i el descarta en lloc de retornar dades vàlides buides. `npm run db:check -w back` comprova totes aquestes columnes (JSON vàlid, forma `object`/`array` i `sync_error` amb un `kind` de la unió) i és la porta prèvia i posterior a la migració.

`sync_error` és una unió discriminada per `kind`: `conflict` (detall del 409 o del pull), `review` (`issues` de la validació prèvia) o `error` (`message`). El backend l'escriu i el frontend el consumeix amb el mateix tipus, sense `JSON.parse` ni `as`.

### 2.3 Icones de la interfície

Hi ha **dos tipus d'icones** i no es poden barrejar:

- **Icones de domini**: el vocabulari visual de l'aplicació (tipus d'incidència, prioritat, precisió, visibilitat, plataformes d'OwnTracks, estat del grup de Telegram). Viuen amb el seu significat a `front/src/utils/incidenciaConstants.ts` i companyia (`icon` de cada opció) i es pinten tal qual al formulari, a la llista i al detall (`displayCategoria()`). Són emojis a propòsit: el bomber els reconeix d'un cop d'ull i han de ser **els mateixos a totes les vistes**. No es converteixen en SVG monocroms ni es canvien en un sol lloc.
- **Icones d'acció**: les que fan alguna cosa (editar, esborrar, compartir, refrescar, capes, zoom, pantalla completa, descarregar). Totes viuen a `front/src/shared/ui/Glyphs.tsx` (24×24, traç, `currentColor`) i es fan servir només a través de `ActionGlyph` als botons (18 px, traç 2,2), `TabGlyph` a la barra de pestanyes (23 px) i `Glyph` als controls de mapa (20 px). Mai un emoji en un botó, mai un `<svg>` escrit a mà dins d'un component.

Els botons que només porten icona fan servir `iconButtonClass` (`front/src/styles/uiStyles.ts`: quadrat de 32 px, blanc, vora forta i `shadow-control`), el mateix tractament per a totes les accions de fila. Com que al mòbil no hi ha `hover`, aquests botons han de dur sempre `aria-label` i `title`; quan l'espai ho permet, és millor icona + text visible.

La resta del sistema visual (paleta, escala de text, ràdios, elevació, capes i variants de botó) és a [`STYLEGUIDE.md`](STYLEGUIDE.md).

### 2.4 Observabilitat

- **ID de petició.** `buildApp()` (`back/src/app.ts`) adopta la capçalera `x-request-id` que envia el client si encaixa amb `^[A-Za-z0-9._-]{8,64}$` i, si no, en genera un UUID. El mateix ID retorna a la resposta (totes, no només les d'error), surt com a `reqId` a cada línia de log de la petició i és el `requestId` del cos de les respostes ≥ 400. El client (`front/src/shared/api/client.ts`) n'envia un a cada crida, el conserva a `ApiError.requestId` i en mostra la forma curta (`ref. 8f3c1a2b`) al missatge d'error.
- **Redacció.** `back/src/utils/logger.ts` configura pino amb `redact` (`censor: "[REDACTED]"`) sobre les capçaleres de sessió (`cookie`, `authorization`, `proxy-authorization`, `x-api-key`, `x-telegram-bot-api-secret-token`, `set-cookie`) i els camps de secret plans, niats un nivell i niats dos (`password`, `token`, `token_enc`, `bot_token`, `webhook_secret`, `secret`, `access_url`, `mqtt_password*`). El serializer de Fastify no registra capçaleres; la redacció cobreix els registres manuals (`{ req }`, `{ body }`) i els objectes d'error. El secret del webhook de Telegram viatja al camí (`/api/telegram/webhook/:secret`), on `redact` no arriba: `serializeRequest()` sobreescriu el serializer de peticions de Fastify i escriu el camí passat per `maskSecretUrl()`, i `app.ts` aplica el mateix emmascarament al camp `operation`.
- **Salut.** `/healthz` (liveness) i `/readyz` (BD oberta, migracions aplicades i `foreign_keys`), a `back/src/routes/health.ts`. Els checks opcionals (MQTT connectat i `TRUST_PROXY` actiu) s'informen a `checks` però no fan fallar la preparació: un broker caigut o una IP de proxy mal configurada no han d'aturar un desplegament, però el panell i la checklist els han de poder veure.
- **Model de dades del monitoratge.** Les taules són a `back/src/db/schema.ts` —`monitoring_issues`, `monitoring_events`, `access_events`, `request_stats`, `map_engine_daily`, `user_activity_daily` i `monitoring_meta`— i l'únic accés és `back/src/db/repositories/monitoringRepository.ts`, que només ajunta els mòduls de `repositories/monitoring/` (`issues`, `events`, `access`, `stats`, `engines`, `activity`, `meta` i `retention`) (ADR 0018, `local-doc/decisions/0018-monitoratge-dins-del-backend.md`). Els errors s'agrupen per `code` + mètode + plantilla de ruta (+ `top_frame` normalitzat sense `:línia:columna` si el codi és `INTERNAL_ERROR`, que un desplegament mou les línies i no ha de crear un error nou), amb un sol event complet per fingerprint cada 5 min; cada fila porta `origin` (`server` o `client`, els del navegador), i aquests últims no compten per a les regles del backend. Els accessos porten qui ha entrat, quan i amb quin resultat, mai la contrasenya. Retenció (ADR 0019, `local-doc/decisions/0019-dades-personals-del-monitoratge.md`): ocurrències 30 dies, accessos 90 dies amb la IP sencera i el `user_agent` només 30 (després la IP es trunca a `/24` o `/64`), resums 400 dies i activitat per usuari 400 dies, que s'esborra amb l'usuari; els errors agrupats no s'esborren mai. En esborrar un usuari marxen les seves files d'`access_events` i d'`user_activity_daily` i `monitoring_events.user_id` queda a `NULL`. El `message` d'un `INTERNAL_ERROR` no es desa i la resta passa per `utils/privacy.ts` (correus, IPs, JWT i claus). El `p95` surt de quatre comptadors acumulats a `request_stats` (`ms_le_50/100/300/1000`), no d'un exportador de percentils.
- **Captura dels errors ≥ 500.** `plugins/errors.ts` crida `recordError()` de `back/src/services/monitoring.ts` a les **tres** branques que poden acabar en ≥ 500 —`AppError` (on un `InternalServerError` abans no es logava), `error.statusCode` i la genèrica—, en una sola crida dins d'un `try` que no pot fer fallar la resposta. El fingerprint agrupa, l'event complet es desa cada 5 min i el Telegram avisa per fingerprint nou o reaparició (sense aparèixer 30 min), amb el cooldown de 30 min a `monitoring_issues.last_alert_at`; l'avís surt després d'escriure a la BD i no s'espera. El context de l'ocurrència porta els paràmetres de ruta i les **claus** de la query (mai els valors ni el cos), i censura els paràmetres que semblen secret (`secret`, `token`, `password`, `code`), com fa `maskSecretUrl` amb el log. Els 4xx no s'hi apunten. També s'hi apunten, sense passar per cap resposta HTTP, els fallos de Telegram: `TELEGRAM_SEND_FAILED` quan una notificació no surt i `TELEGRAM_BOT_LEFT` quan el bot marxa del grup (`services/telegramIssues.ts`, un fingerprint per ADF). L'altre origen és el navegador: `routes/clientErrors.ts` desa a la mateixa taula amb `origin: "client"` (tipus + camí de la SPA + primer marc), tradueix la pila amb els source maps del build (`services/sourceMaps.ts`; el `.map` surt amb `sourcemap: "hidden"`, **sense `sourcesContent`** —un plugin del build l'esborra i el codi font no es publica—, i només es demana del nostre host sota `/assets/`; cada marc es reescriu en el seu estil, V8 o Gecko, i el primer marc —que `topFrameOf` reconeix en les dues formes— dona el fingerprint) i **no** envia Telegram per fingerprint: qui avisa és la regla `client_errors`. Els tres tipus surten de `front/src/shared/errors/`: `installClientErrorReporting()` enganxa `error` i `unhandledrejection` abans de muntar React, i `AppErrorBoundary`, l'error boundary d'arrel de `main.tsx`, envia els errors de render com a `boundary` des de `componentDidCatch` (el que peta en un gestor d'esdeveniments no hi passa i el recull `window.onerror`). `MapErrorBoundary` no envia res per si sol: qui rep l'error és `useMapEngine`, que el passa a `reportClientError("boundary", …)` amb el prefix `Motor de mapa:` i la pila original, i després canvia a Leaflet. El reporter ja agrupa per tipus, missatge i primer marc de la pila, així que la caiguda no duplica files encara que es repeteixi. `recordClientError()` no pot fer fallar la resposta, i la simbolització no es fa dins de la petició: la feina va a una cua en procés (`services/clientErrorQueue.ts`, una alhora i 20 pendents com a molt) i el 204 surt abans de traduir la pila; amb la cua plena, l'error es desa amb la pila crua. `process.on("unhandledRejection")` i `"uncaughtException"` de `back/src/server.ts` només es registren al log, i el segon segueix aturant el procés.
- **Accessos.** `routes/auth.ts` i `routes/access.ts` criden `recordAccess()` de `back/src/services/accessLog.ts` al login (`ok`/`fail`/`blocked`), al logout (només si hi havia sessió), al canvi de contrasenya i a l'enllaç d'accés: `username` tal com s'escriu, IP sencera, `user_agent` truncat a 200 caràcters i `request_id`; mai la contrasenya, el hash ni el JWT, i el registre no pot fer fallar la resposta.
- **Peticions.** `plugins/metrics.ts` suma cada petició a un buffer en memòria (`day`, mètode, plantilla de ruta i usuari del dia) i l'aboca a `request_stats` i `user_activity_daily` cada 60 s i a l'aturada, amb un `flushStats()` **síncron** (`onConflictDoUpdate`, mai una escriptura per petició). Fora del recompte: `/healthz`, `/readyz` i el SSE de seguiment; els 404 de rutes inexistents van a `<unmatched>`. Cada petició hi deixa també els quatre buckets acumulats de latència i una entrada a la finestra en memòria de 30 min (`services/requestWindow.ts`), que és l'única font de la taxa de 5xx i del p95 dels últims minuts: `request_stats` és diari i no ho pot respondre. El mateix `tick` de 60 s desa `last_tick_at`, avalua les alertes, mira el digest i fa la retenció (events 30 dies, accessos 90 amb minimització de la IP als 30, resums i ús dels motors 400) un cop al dia a partir de les 04:15 locals; la retenció viu a `services/monitoringRetention.ts`, no al plugin.
- **API.** Cinc rutes `/api/monitoring/*` (`overview`, `issues`, `issues/:id/events`, `PATCH issues/:id`, `access`) darrere del permís `view_monitoring`, amb els contractes de resposta a `packages/contracts/src/monitoring.ts` i `Cache-Control: no-store`. L'`overview` retorna `counters.p95_ms` (dels buckets de les rutes de lectura) i `monitor` (últim tick, digest i retenció, si les alertes estan configurades, el silenci de desplegament, l'estat de la sèrie del host (`ok`, `stale` o `missing`) i si les IPs del registre són reals (`proxy_trusted`). La taxa d'errors es calcula amb els errors de les mateixes peticions d'API (`api_errors` / `api_requests`): queden fora les rutes que no existeixen (`<unmatched>`) i el sostre del buffer (`<other>`), tant del numerador com del denominador. Els totals continuen sortint com a `requests`, `errors` i `unmatched`. El `PATCH` d'un error el resol, l'ignora o el reobre: un `resolved` que torna es reobre sol i queda comptat a `reopen_count`, mentre que un `ignored` es queda ignorat i el panell i el digest diuen quantes ocurrències ha rebut des de llavors (`dismissed_count`); la decisió és a l'ADR 0026.
- **Panell d'Ajustos.** `front/src/features/monitoring/MonitoringPanel.tsx` afegeix tres seccions plegables —`MonitoringErrors`, `MonitoringAccess` i `MonitoringSummary`— dins de `ConfigTab`, amb la porta `view_monitoring` llegida de `useAuth()` (el backend respon 403 igualment). Les consultes són de TanStack Query (`useMonitoring.ts`, claus `monitoring.*`) i només es disparen quan la secció s'obre; canviar l'estat d'un error invalida tot el prefix `monitoring`. El client global té `staleTime` de 30 s i `refetchOnWindowFocus` desactivat: en obrir es reutilitza la caché si té menys de 30 s i, mentre la secció és oberta, cada consulta es torna a demanar cada 60 s (`refetchInterval` amb `enabled: open`, sense pollar amb la pestanya amagada); tancar i reobrir, canviar el període o un filtre, o resoldre un error també tornen a demanar dades (i el buffer de peticions només s'aboca a la BD cada 60 s).
- **Alertes.** `services/monitoring/` té una funció pura `evaluate(snapshot, states)` (`rules.ts`, amb les regles a `rulesCore.ts` i `rulesHost.ts`) amb les set regles de conducta —transició (no estat), llindar + duració, histèresi, cooldown de 30 min per clau, agrupació, recuperació només per als P1 —amb l'excepció de `host_oom`, que és un esdeveniment i es desactiva en silenci quan surt de la finestra— i silenci de desplegament— sobre disset senyals: taxa de 5xx (> 20 ‰ en 5 min amb > 50 peticions), p95 de lectura (> 300 ms en 3 ticks), OSM en `ERROR` sense moure's 24 h, logins fallits per IP (≥ 10 en 15 min), bloquejos del fre (≥ 5 en 1 h), 401 massiu (> 100 en 5 min sense cap login correcte), MQTT desconnectat (> 15 min entre 07:00 i 21:00), tick del buffer (> 10 min respecte del tick anterior, sense comptar l'arrencada del procés) allau d'errors nous (≥ 5 en 5 min, un sol missatge) i errors al navegador (≥ 1 fingerprint nou en 5 min durant dos ticks, P2; no compten a l'allau del backend). Amb la sèrie de capacitat del host muntada (`MONITOR_STATE_DIR`), cinc més a `services/hostSeries.ts`: OOM kill (P1), PSI de memòria full > 10 % i load1 > 1,5 per nucli, tots dos només amb la finestra de 30 min completa (sis mostres), swap > 50 % amb si/so actius i el disc del **pitjor muntatge** que s'omple en menys de 30 dies (projecció amb el pitjor valor de cada dia complet de `fs_max_used_pct` d'aquell mateix muntatge —el dia d'avui queda fora del pendent perquè encara creix—, calculada amb el cru dels vuit dies i no amb el plegat setmanal); si no hi ha sèrie o l'última mostra té més de 15 min (sèrie aturada), `host` és `null` i les regles no s'avaluen, perquè un cron parat no alerta amb dades d'ahir; si el pitjor muntatge ha canviat, la regla del disc no es projecta. Dues més vigilen la mateixa sèrie i són les úniques que parlen quan no n'hi ha: `host_series_stale` (última mostra de fa més de 6 h, P2) i `host_series_missing` (cap mostra en 24 h, P2), perquè un cron aturat o un muntatge que falta no passi desapercebut. Els P2 només sonen entre 08:00 i 22:00 locals i, fora d'hores, s'ajornen al primer tick de la finestra; els P1 sonen sempre. L'estat (actiu, des de quan, últim enviament) viu a `monitoring_meta.alerts_state` i sobreviu un reinici, i `silenced_until` dona el silenci dels desplegaments. Si falten `TELEGRAM_BOT_TOKEN` o `TELEGRAM_CHAT_ID` no s'envia res, l'arrencada ho registra i el panell ho ensenya. La foto (`snapshot.ts`), la persistència i l'enviament (`alerts.ts`), el digest (`digest.ts`), la salut (`health.ts`) i els formats (`text.ts`) són mòduls a part, i `services/monitoringAlerts.ts` només reexporta el que fan servir la resta del codi i els tests.
- **Digest.** A les 09:30 locals, un cop per dia (`last_digest_on`), amb `disable_notification`: ahir (peticions, 5xx, taxa, p95 de lectura —el mateix del panell—, lentes; si no hi ha cap fila de `request_stats`, diu «sense dades» en lloc de zeros), top 3 rutes, accessos de 24 h, errors nous/resolts/oberts, backlog d'OSM, MQTT, mida de la BD i creixement, i l'últim tick. Els dilluns porta a més el resum setmanal dins del mateix missatge. `Notifier.notifyAdmins(text, { silent })` i `sendTelegramMessage(text, { silent })` són el que fa possible que només les alertes sonin.
- **Encara no hi ha**: alertes d'uptime, Sentry/GlitchTip ni replicació de SQLite (Litestream). El backup sí que és en calent: `sqlite3 .backup` sobre la BD en marxa, sense aturar el contenidor, i la BD comprimida s'envia a Telegram si cap als 50 MB del bot (ADR 0011, `local-doc/decisions/0011-backups-i-rpo.md`).

### 2.5 Auditoria de les accions

`audit_log` és l'historial de qui ha canviat què (ADR 0022 i ADR 0032, `local-doc/decisions/`): una fila per mutació amb `at`, `actor_id` (id de sessió), `actor_name` (el nom en el moment de l'acció, perquè l'usuari es pot renombrar o esborrar), `effective_actor_id` (permisos simulats amb «veure com»), `action`, `entity`, `entity_id`, `adf_id`, un `summary` d'una línia sense cossos ni tokens i `details`, els canvis «abans → després» (`{ field, from, to }`, com a màxim 20 camps de 200 caràcters). L'escriu un sol servei, `back/src/services/audit.ts`, cridat des de les rutes de mutació després de desar el canvi —hidrants, incidències, usuaris, ADFs i bots de Telegram—; els repositoris no hi escriuen perquè no saben qui és l'actor. `actor_id` i `adf_id` no tenen clau forana a posta: esborrar l'usuari o l'ADF no ha de fer desaparèixer el rastre, i la lectura es filtra per ADF a la consulta (`back/src/db/repositories/auditRepository.ts`). La retenció és de 5 anys per a les files d'hidrant i de 400 dies per a la resta (ADR 0032: un historial de manteniment ha de respondre qui va canviar un hidrant molt després, però les accions sobre usuaris són dades personals i es queden on eren), i la fa el passi diari del monitoratge amb dos talls (`purgeBefore` amb `exceptEntity` i `purgeEntityBefore`). Si l'escriptura falla, la mutació no es desfà: queda un error al log. `GET /api/hidrants/:id/history?adf=ID` (`back/src/routes/hidrants.ts`) retorna les files `entity: "hidrant"` d'aquell id dins l'ADF, amb `requireAuth` i `requireAdfScope` i sense comprovar que el hidrant existeixi: l'historial ha de sobreviure a l'esborrament, i l'abast el posa `adf_id` a la consulta. La fitxa del hidrant (`front/src/features/hidrants/HidrantHistory.tsx`) el pinta plegat i només el demana en obrir-lo. Els canvis del push d'OSM no hi surten: els fa un servei sense actor i el seu efecte ja queda a `hidrants`.

### 2.6 Ports dels serveis: notificacions i rellotge

Els serveis no importen l'adaptador de Telegram ni llegeixen el rellotge del sistema directament. Reben unes dependències (`ServiceDeps`, a `back/src/services/deps.ts`) amb la implementació de producció per defecte, i els ports són a `back/src/ports.ts`:

- `Notifier`: `notifyAdmins(text)` (bot global d'administració) i `notifyAdf(adfId, text)` (grup de Telegram de l'ADF). La implementació no llança mai: quan s'envia, l'escriptura ja s'ha desat.
- `Clock`: `nowIso()`, l'única font d'«ara» dels serveis de mutació.

D'aquí surten dues regles:

- **Una notificació s'envia després d'escriure a la BD, mai dins d'una transacció.** Els repositoris tanquen la seva transacció abans de tornar, i és llavors quan el servei crida `deps.notifier` (sense esperar-lo). Així no s'avisa d'un canvi que potser no s'ha desat.
- **Els serveis no reben `req`/`res` ni retornen codis d'estat**: les rutes tradueixen la petició, decideixen l'estat HTTP i passen només dades de domini (p. ex. `clientBaseUrl`).

Una ruta no injecta res: fa servir el `defaultDeps`. Els tests, en canvi, passen un `Notifier` i un `Clock` falsos (`back/tests/incidenciesNotifications.test.ts` i `back/tests/monitoring.test.ts`). `buildApp()` rep la BD (`{ database }`, ADR 0016) i els ports de servei (`{ services }`); el que no s'hi passi fa servir el `defaultDeps` de mòdul (vegeu [`TESTING.md`](TESTING.md)).

## 3. Motors de mapa

### 3.1 Selecció del motor

`front/src/map/core/engineSelection.ts` decideix el motor amb aquest ordre:

1. `?engine=leaflet` o `?engine=maplibre` a la URL.
2. Fallback de la sessió, activat si MapLibre ha tingut un error fatal.
3. Preferència desada a `localStorage` (`Configuració → Motor de mapa`).
4. Detecció de WebGL2.
5. Leaflet si no hi ha WebGL2.

`?engine=maplibre` també guanya un fallback de sessió anterior, però **no** pot saltar-se la manca de WebGL2: en aquest cas el motor continua sent Leaflet. La selecció feta a Configuració neteja el fallback i es desa per a les properes visites.

`resolveEngineDecision()` retorna la mateixa decisió amb el **motiu** (`url`, `session_fallback`, `preference`, `webgl2`, `no-webgl2`; els tres primers i l'últim són els que arriben al comptador), i el front només envia a `POST /api/map-engine` els casos en què el motor és **Leaflet** (`map/core/engineUsage.ts`, amb `sendBeacon` o `fetch` amb `keepalive`); els èxits de MapLibre no es compten perquè unes dades falses o perdudes no puguin amagar caigudes. Un error fatal del motor hi afegeix `failure` des de `useMapEngine` si venia de MapLibre (una caiguda de Leaflet no té cap motor on caure i no compta com a fallback), i el mateix error viatja sempre a `POST /api/client-errors` amb la pila (`map/core/engineError.ts`): el comptador diu quants casos hi ha i l'error del navegador diu la causa. El backend ho suma en memòria (`services/engineUsage.ts`) i ho aboca a `map_engine_daily` per dia i motiu al tick de 60 s, en tancar l'aplicació i abans de llegir l'overview (així el resum no ensenya dades pendents i, amb `NODE_ENV=test`, el camí sencer és provable), sense IP, usuari ni cap identificador de sessió; el resum del panell ho ensenya a «Motors de mapa» com a **ràtio per cada 100 usuaris actius** del mateix període (`counters.active_users`), no com a percentatge de càrregues. La ruta no té fre per IP a propòsit: darrere del Nginx i sense `TRUST_PROXY` tots els navegadors comparteixen la IP del proxy, i un fre baix perdria les mostres; el disc no pateix perquè la petició només incrementa un comptador amb claus acotades. És la dada que V4-20 demanava per decidir el futur de Leaflet; les càrregues que no envien l'avís (bloquejador, xarxa) no hi surten.

El motor triat també decideix què es baixa i quan. `front/src/main.tsx` resol el motor abans de crear l'arrel de React i comença l'`import()` del chunk corresponent: la descàrrega de `maplibre-gl` no espera que `MapPanel` es munti. A `front/vite.config.ts`, `advancedChunks` separa `react`, `maplibre-gl` i `leaflet` en aquest ordre (el primer grup que encaixa guanya), de manera que l'entry no importa res de Leaflet i `dist/index.html` no en fa `modulepreload`. Leaflet continua generant-se com a chunk lazy: és el fallback sense WebGL2 i el motor alternatiu.

### 3.2 Contracte neutral

`front/src/map/core/types.ts` defineix `MapEngineProps` i les especificacions que rep qualsevol motor:

- vista inicial (`ViewState`) i focus (`MapFocus`);
- ràsters base i superposicions (`MapRasterSpec`, incloent-hi WMS);
- polígons, línies i marcadors, amb un nom (`label`) per a cada marcador: Leaflet el posa a l'`alt` i MapLibre a l'`aria-label` (amb `role="img"`). A Leaflet un marcador interactiu també és al `Tab`; a MapLibre no, i el camí de teclat comú és la llista del panell;
- callbacks de clic, context menu, long press i canvi de vista;
- senyal d'error fatal per fer el fallback.

`MapPanel` és el propietari de l'estat (ADF, capes, selecció, vista i dades). En canviar d'ADF es tanca el que hi hagi obert al panell (hidrant, incidència o creació): pertany a l'ADF anterior.

El contingut de la pestanya activa es munta **una sola vegada**: `Panel` mira l'amplada (`useMediaQuery` amb el tall `tb`, 56rem) i el posa al panell lateral o al full inferior, no als dos. Amb tots dos contenidors al DOM, cada pestanya es muntava dues vegades i les dues còpies feien les seves consultes (per exemple, dues vegades per segon el seguiment d'un job d'OSM). Els adaptadors no guarden estat de negoci: només pinten les especificacions i retornen esdeveniments. No es fan servir `CustomEvents` ni `querySelector` per comunicar-se amb el mapa.

`engines/registry.ts` registra cada adaptador amb `lazy()`; `MapSurface` l'embolcalla amb `MapErrorBoundary` i mostra un estat de càrrega mentrestant.

### 3.3 Adaptadors

| Carpeta             | Motor                                       | Capacitats                      |
| ------------------- | ------------------------------------------- | ------------------------------- |
| `engines/maplibre/` | MapLibre GL JS 6 + `@vis.gl/react-maplibre` | WebGL2, pitch i terreny 3D      |
| `engines/leaflet/`  | Leaflet 1.9 + React Leaflet 5               | Mapa 2D; sense pitch ni terreny |

Els dos adaptadors implementen les mateixes peces: `Rasters`, `Shapes`, `Markers` i `MapEngine`; la gestió d'esdeveniments viu dins de `MapEngine` (a Leaflet, a més, a `Events.ts`). Cada motor té els seus ajustos CSS a `leaflet.css` o `maplibre.css`, dins de la seva carpeta; `styles/index.css` només conté estils comuns. La UI no importa mai `leaflet`, `react-leaflet`, `maplibre-gl` ni `@vis.gl/react-maplibre`; ho impedeix `no-restricted-imports` a `front/eslint.config.mjs`.

### 3.4 Zoom, ràsters i capes

- La convenció pública del zoom és la de Leaflet (`món = 256·2^z`). L'adaptador MapLibre resta 1 al zoom neutral abans de passar-lo al motor i hi suma 1 en reportar-ne canvis (`core/zoom.ts`).
- Els ràsters usen `tileSize: 256`. Els serveis IGN amb `{-y}` es declaren amb `scheme: "tms"`.
- Els mapes base i les superposicions són compartits a `map/shared/basemaps.ts` i `map/shared/overlays.ts`.
- Els WMS es construeixen amb `bbox={bbox-epsg-3857}` a MapLibre i amb `WMSTileLayer` a Leaflet.

### 3.5 3D, atribució i controls

- El terreny i el hillshade només existeixen a MapLibre (`capabilities.terrain`). Fan servir les tessel·les Terrain-RGB de 5 m de l'ICGC (encoding Mapbox, 512 px, minzoom 6, maxzoom 14; només cobreixen Catalunya) a través de `/tiles/icgc-terrain/`, que el Nginx del host cacheja a `tiles_cache`. El toggle s'amaga a Leaflet. El control «x2» duplica l'exageració del terreny (1,3 → 2,6) i es desa a `localStorage`.
- Sense 3D, MapLibre fixa `maxPitch = 0` i el pitch es reinicia; el drag horitzontal continua permetent la rotació.
- El mode 3D pinta cel i fosca amb el `sky` de MapLibre (`MapEngine.tsx`), amb l'horitzó del mateix color que el fons del mapa perquè la transició no es noti. En 2D no és visible perquè el pitch és 0.
- L'atribució de MapLibre es pinta en un overlay propi (`ui/MapAttribution`): mostra OSM o IGN, les superposicions i el terreny en una sola línia si hi caben, i les separa en línies abans de topar amb el zoom. Amb terreny, la segona línia és `© ICGC, MDT 5 m (CC BY 4.0)`.
- Les capes vectorials de l'ADF es reordenen per sobre dels ràsters i del hillshade després de cada canvi de mapa base o de relleu; així el mask exterior no queda tapat.
- `MapUIOverlays` agrupa capes, mesura de rumb, GPS i pantalla completa en una columna dreta alineada amb la part superior del logo; el botó de pantalla completa actua sobre `document.documentElement` (l'arrel) i l'app-shell ocupa el 100 % del contenidor, no una `100vh` fixa. El panell de capes és desplegable, es tanca amb `Escape` o amb un clic fora i només mostra «Relleu 3D» si el motor el suporta. Viu en un portal a `document.body`, que amb l'arrel sempre queda dins de l'element a pantalla completa: amb un contenidor intern (`#app-shell`) els portals a `body` quedaven fora i no es pintaven.
- `MapScale` calcula una distància rodona (1, 2 o 5 × 10ⁿ) a partir del centre i el zoom i la mostra just a sobre del zoom; funciona igual amb els dos motors.
- **Mesura de distància i rumb.** El botó de la columna dreta (`features/map-view/BearingButton`, icona de regla) obre un panell petit (`MeasurePanel`) enganxat a la seva esquerra, fora del flux de controls perquè no mogui la resta. El primer clic marca l'inici i el segon el final; els clics següents mouen el final. També val clicar un marcador d'hidrant o d'incidència: amb la mesura activa no obre la fitxa, marca el punt. Cada extrem té un botó de GPS al panell que l'encén si cal i fa que aquell extrem segueixi la posició; la mesura no governa el GPS en cap altre moment i tancar-la no l'apaga. Al títol hi ha la paperera (esborra els dos punts) i la creu (tanca la mesura). Al mapa només es pinten la línia recta discontínua i els dos extrems (blau l'inici, vermell el final); les xifres, «812 m · 47°», surten només al panell, que és l'única font de text. El rumb és l'inicial (0° = nord, 90° = est) sobre el nord geogràfic i surt de `map/core/bearing.ts`, així que es recalculen soles. Un clic que arriba alhora del marcador i del mapa (MapLibre els propaga tots dos) es compta una sola vegada: es descarta la marca que cau a menys de 25 m de l'anterior dins de 300 ms. Tot passa pel contracte neutral (una polilínia i dos marcadors), així que els dos motors el pinten igual i no hi ha cap degradació.
- A mòbil, el zoom i l'atribució queden sobre la barra del bottomsheet. El desplaçament és `--sheet-bar-h` (`calc(16px + 2.75rem)` d'`index.css`: el handle fix més `min-h-11`), la mateixa alçada que fa servir el full tancat; com que la barra és en rem, creix amb «Mida de text» i els controls no queden mai a sota del panell. Quan el panell s'obre, no es desplacen: queden a sota i el bottomsheet els tapa.

### 3.6 Afegir una funcionalitat de mapa

1. Defineix la dada al contracte de `core/types.ts`.
2. Implementa-la als dos adaptadors o degrada-la explícitament amb `EngineCapabilities`.
3. Reutilitza les especificacions i els estils de `map/shared/` abans de duplicar lògica.
4. Afegeix un test a `core/` si la lògica és pura (geometria, zoom, selecció de motor).
5. Comprova el resultat amb els dos motors: `?engine=maplibre` i `?engine=leaflet`.

## 4. Tests i comprovacions

### 4.1 Tests inclosos

Els tests viuen al costat del codi que proven i es descobreixen sols: `npm test -w front` en diu quants n'hi ha i quins passen. Aquí no se'n fixa el nombre, que canvia amb cada funcionalitat.

| Fitxer                                                       | Què cobreix                                                                                                                                                                                                                                                |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `front/src/map/core/zoom.test.ts`                            | Conversió del zoom neutral a MapLibre, reversibilitat i casos de diversos nivells.                                                                                                                                                                         |
| `front/src/map/core/geometry.test.ts`                        | `bboxToBounds`, distància entre coordenades, retallada a un radi màxim i vista per defecte d'una ADF.                                                                                                                                                      |
| `front/src/map/core/engineSelection.test.ts`                 | MapLibre per defecte amb WebGL2, fallback sense WebGL2, overrides explícits i prioritat de `?engine=` sobre el fallback de sessió.                                                                                                                         |
| `front/src/map/core/engineError.test.ts`                     | Error fatal del motor per a la canonada del navegador: prefix `Motor de mapa:`, nom i pila originals conservats, i valors que no són `Error`.                                                                                                              |
| `front/src/features/map-view/useMapEngine.test.tsx`          | Un error fatal canvia a Leaflet, compta el cas `failure` i l'envia a `/api/client-errors` com a `boundary` amb la pila.                                                                                                                                    |
| `front/src/map/core/engineUsage.test.ts`                     | Només s'envien els casos de Leaflet (sense WebGL2, fallback, error fatal o preferència) i mai els èxits de MapLibre; cada motiu es compta una sola vegada per càrrega.                                                                                     |
| `front/src/map/core/builders.test.ts`                        | Marcadors d'hidrant/incidència/tracking, arrossegament d'hidrant retallat al radi, incidència arrossegable sense límit, màscara o frontera segons capa tècnica i línies de ruta.                                                                           |
| `front/src/shared/api/client.test.ts`                        | Client d'API: query serialitzada, cos JSON amb credencials, `ApiError` amb estat i codi, resposta 204 i propagació de l'`AbortSignal`.                                                                                                                     |
| `front/src/shared/api/clientViewAs.test.ts`                  | «Veure com» al client: lector injectable i de `localStorage`, i capçaleres només a les rutes de dades.                                                                                                                                                     |
| `front/src/features/incidencies/useIncidencies.test.tsx`     | Cursa en canviar d'ADF: la resposta de l'ADF anterior no trepitja la de l'ADF activa.                                                                                                                                                                      |
| `front/src/features/hidrants/hidrantDisplay.test.ts`         | Imatges d'hidrant: UUID de Panoramax i llista d'hosts permesos, amb rebuig de path traversal i `javascript:`.                                                                                                                                              |
| `front/src/features/osm/OsmSyncPanel.test.tsx`               | Selecció múltiple de pendents entre seccions, accions per lots i confirmació de descartar.                                                                                                                                                                 |
| `front/src/features/users/UsuarisTab.test.tsx`               | Portes de rol: admin, coordinador (només la seva ADF), voluntari sense gestió i vista pública (sense formulari d'entrada, amb el selector per tornar).                                                                                                     |
| `front/src/features/telegram/TelegramConfigPanel.test.tsx`   | Sense sessió la secció de Telegram no surt a Ajustos, ni tan sols amb un avís per iniciar sessió.                                                                                                                                                          |
| `front/src/features/telegram/telegramIntro.test.tsx`         | Text de la secció de Telegram: assistent per a qui configura, i lectura amb el nom del grup en negreta i entre cometes (o l'avís de no connectat) per a la resta de l'ADF.                                                                                 |
| `front/src/features/telegram/useTelegramSetup.test.tsx`      | Refresc de l'estat: el voluntari fa una sola crida, l'admin el refresca mentre el panell és obert.                                                                                                                                                         |
| `front/src/features/hidrants/HidrantEditForm.test.tsx`       | Edició d'hidrant i esborrat: camps → `updateHidrant` amb l'ADF del context, i confirmació prèvia a `deleteHidrant`.                                                                                                                                        |
| `front/src/features/hidrants/HidrantHistory.test.tsx`        | Historial de la fitxa: sense sessió no es pinta, la consulta no surt fins que la secció s'obre, i les files mostren l'usuari, l'acció i els canvis «abans → després» (o l'avís d'error).                                                                   |
| `front/src/features/incidencies/NovaIncidenciaForm.test.tsx` | Alta d'incidència: cos enviat (títol, tipus, prioritat, posició i ADF), visibilitat forçada del voluntari i error que no tanca el formulari.                                                                                                               |
| `front/src/components/layout/MapPanel.test.tsx`              | Composició en canviar d'ADF: es tanca el node obert i el `MapCanvas` rep les especificacions de la nova ADF.                                                                                                                                               |
| `front/src/components/shared/CreationSelector.test.tsx`      | Selector de creació: cada targeta obri el seu formulari i Cancel·lar tanca sense cridar-ne cap.                                                                                                                                                            |
| `front/src/components/panel/tabs/ManualDialog.test.tsx`      | Diàleg del manual: seccions filtrades pel rol, quadres de gestió, enllaços interns, tancament pel fons i amb `Escape`, i focus atrapat que torna a qui el tenia.                                                                                           |
| `front/src/features/monitoring/MonitoringPanel.test.tsx`     | Panell de monitoratge: porta `view_monitoring`, «Veure» amb la referència de la petició, «Resoldre», accessos, resum i l'avís de sèrie del host aturada.                                                                                                   |
| `front/src/features/monitoring/format.test.ts`               | Formats del monitoratge: temps relatiu, mil·lisegons, taxa en ‰ amb coma decimal i amplada de la barra proporcional.                                                                                                                                       |
| `front/src/features/hidrants/NewNodeForm.test.tsx`           | Alta d'hidrant des del mapa: posició del clic, camps i ADF al cos de la petició, «he revisat l'estat» amb la data d'avui, Telegram caigut que no invalida el node creat, error que no tanca el formulari i sense ADF que no crida l'API.                   |
| `front/src/features/adfs/AdfDraftForm.test.tsx`              | Alta i edició d'ADF: número limitat a tres xifres, número fix a l'edició, botó bloquejat mentre es desa i cancel·lació que no envia.                                                                                                                       |
| `front/src/features/incidencies/IncidenciaEditForm.test.tsx` | Edició d'incidència: títol, tipus, estat, prioritat, precisió, visibilitat només de coordinador o admin (llegida pels altres), canvi d'ubicació per arrossegament, res enviat sense canvis i error que no tanca.                                           |
| `front/src/features/incidencies/Timeline.test.tsx`           | Cronologia: ordre del més nou al més antic, «Anònim» sense usuari i el text de cada tipus d'esdeveniment (inclòs el canvi de títol), amb el tipus desconegut tal qual.                                                                                     |
| `front/src/features/tracking/SeguimentTab.test.tsx`          | Seguiment: admin amb totes les ADFs, coordinador només amb la seva, passos si OwnTracks no està activat, estat disponible/activat i centrat del mapa des de la llista d'usuaris.                                                                           |
| `front/src/features/tracking/useTrackingShare.test.tsx`      | Compartició de l'ADF activa: només el coordinador de l'ADF o l'admin amb permís, i la casella torna enrere si l'API falla.                                                                                                                                 |
| `front/src/features/tracking/useTrackingShares.test.tsx`     | Compartició de totes les ADFs: només admin amb permís, valor optimista per ADF i descart si la petició falla.                                                                                                                                              |
| `front/src/features/tracking/usePositions.test.tsx`          | Feed de posicions: stream SSE, payload trencat que no esborra res, caiguda a polling quan el stream es tanca i tancament en desmuntar.                                                                                                                     |
| `front/src/features/osm/useOsmActions.test.tsx`              | Accions d'OSM: missatges deduïts de la resposta, confirmacions de descartar i purgar, i aplicar la versió d'OSM.                                                                                                                                           |
| `front/src/features/adfs/useAdfDraft.test.tsx`               | Alta i edició d'ADF: validacions de nom, relacions i número, recàlcul de límits només si canvien les relacions i esborrat amb confirmació.                                                                                                                 |
| `front/src/features/users/useUserManagement.test.tsx`        | Gestió d'usuaris: `username` amb GI, enllaç d'accés, contrasenya que no coincideix, fila que ja no hi és i esborrat amb confirmació.                                                                                                                       |
| `front/src/hooks/useListFilters.test.tsx`                    | Filtres de les llistes: estat, «sense dades», cerca per carrer i barri, les incidències tancades fora de la llista fins que es trien al desplegable, i el resum que surt als informes.                                                                     |
| `front/src/map/shared/longPress.test.ts`                     | Pulsació llarga al mapa: retard, tolerància de 10 px, pinch, desmuntar i supressió del `contextmenu` posterior.                                                                                                                                            |
| `front/src/utils/boundary.test.ts`                           | Límit de l'ADF: punt dins i fora de polígon i multipolígon, i una frontera trencada que no bloqueja res.                                                                                                                                                   |
| `front/src/map/core/bearing.test.ts`                         | Rumb inicial als quatre punts cardinals, rang 0–360, format de la distància (metres i quilòmetres amb coma) i etiqueta amb els 360° mostrats com a 0°.                                                                                                     |
| `front/src/features/map-view/useMapBearing.test.tsx`         | Mesura de rumb: el primer clic és l'inici i el segon el final, tancar el mode ho esborra sense tocar el GPS, l'inici i el final «GPS» encenen el seguiment i segueixen la posició, netejar torna al primer pas i el mateix gest no es compta dues vegades. |
| `front/src/features/map-view/useMapMarkers.test.tsx`         | Amb la mesura de rumb activa, el clic sobre un hidrant i sobre una incidència marca el punt de la mesura en lloc de seleccionar el node.                                                                                                                   |
| `front/src/map/engines/leaflet/Events.test.tsx`              | Costura de Leaflet: clic, menú contextual, pulsació llarga i supressió del menú després d'una pulsació.                                                                                                                                                    |
| `front/src/map/engines/maplibre/Terrain.test.tsx`            | Relleu de MapLibre: fonts DEM, hillshade sota les dades, exageració, desactivació i reintent quan l'estil encara no és a punt.                                                                                                                             |
| `front/src/map/engines/maplibre/Markers.test.tsx`            | Marcadors de MapLibre: icona imatge o HTML, desplaçament de l'àncora, popup que s'obre i es tanca, marcador decoratiu, arrossegament, cercle i anell de selecció.                                                                                          |
| `front/src/map/engines/maplibre/MapEngine.test.tsx`          | Adaptador MapLibre: zoom inicial, pitch segons relleu, focus de límits i de punt, informe de la vista, clic sobre marcador que no compta, menú contextual, pulsació llarga, ordre de capes i error fatal de WebGL.                                         |
| `front/src/map/engines/leaflet/MapEngine.test.tsx`           | Adaptador Leaflet: capes muntades, reajustament de mida, informe de la vista, focus de límits, de punt i amb el full obert.                                                                                                                                |
| `front/src/map/engines/maplibre/Rasters.test.tsx`            | Mapes base de MapLibre: fonts XYZ amb límits i opacitat, i URL de WMS amb versió, format, transparència, `bbox` i `time`.                                                                                                                                  |
| `front/src/map/engines/maplibre/Shapes.test.tsx`             | Límits i rutes de MapLibre: ompliment i vora quan toca, `dashArray` de text a números, línia amb extrems rodons i etiqueta al punt del mig.                                                                                                                |
| `front/src/map/engines/leaflet/Markers.test.tsx`             | Marcadors i icones de Leaflet: imatge i HTML amb l'àncora del popup, cercle de precisió, anell de selecció, clic només si és interactiu, arrossegament i `zIndexOffset`.                                                                                   |
| `front/src/map/engines/leaflet/Rasters.test.tsx`             | Mapes base de Leaflet: valors per defecte d'XYZ, esquena TMS, límits, mida i atribució, i WMS amb el temps només si n'hi ha.                                                                                                                               |
| `front/src/map/engines/leaflet/Shapes.test.tsx`              | Límits i rutes de Leaflet: `Feature` amb estil invisible per defecte, estil del nucli i inversió de [lon, lat] a [lat, lon] amb l'etiqueta fixa.                                                                                                           |
| `front/src/map/shared/offlineMap.test.ts`                    | Mapa sense cobertura: pla de tessel·les per mapa base i relleu, inversió TMS, límit de 3.000, service worker, descàrrega amb aturada i marca de mapa desat.                                                                                                |
| `front/src/features/users/UserDraftForm.test.tsx`            | Alta i edició d'usuari: prefix de l'ADF i del GI, número limitat a tres xifres, canvi de rol, botó bloquejat mentre es desa i cancel·lació que no envia.                                                                                                   |
| `front/src/features/users/PasswordChangeForm.test.tsx`       | Canvi de la contrasenya pròpia: tres camps, longitud mínima del backend, ull que mostra el text, enviament i bloqueig mentre es desa.                                                                                                                      |
| `front/src/components/layout/BottomSheet.test.tsx`           | Full inferior del mòbil: tres ancoratges, obertura amb un toc a la pestanya o al mànec, un gest de 3 px que compta com a toc, mode node que es tanca en baixar-lo i `ref.close()`.                                                                         |

La cobertura del front (`npm run test:coverage -w front`) es mesura sobre `src/**` gràcies a `coverage.include` a `front/vitest.config.ts`: sense això, el percentatge només comptava els mòduls que algun test havia carregat. Hi ha un llindar global i, a més, llindars per carpeta: el global diu **quant** es cobreix i els de carpeta diuen **on** és el forat. `src/features/**` (pantalles i formularis que escriuen dades) té un objectiu propi del 57 % (52 % de funcions); `src/map/core/**`, `src/shared/**` i `src/components/**` van alts perquè són el nucli estable i el shell, i `src/map/engines/**` també té terra propi: el mapa natiu es dobla i es prova el que decideix l'adaptador (càmera, capes, esdeveniments i errors), no el pintat WebGL. Tots són un ratchet: cada canvi que aporti tests els ha de pujar, i no poden baixar sense justificar-ho. El percentatge exacte és el que dona la comanda, no aquesta pàgina. Si `test:coverage` falla amb `Cannot find package '@vitest/coverage-v8'`, el lock ha deixat el proveïdor anidat fora de `node_modules/`: la causa i la reparació són a la nota d'instal·lació de [`DEV.md`](DEV.md) §2.

El backend té la seva pròpia suite (`npm test -w back`, detalls a [`TESTING.md`](TESTING.md)). Les comprovacions que no necessiten xarxa es fan amb `npm run telegram:selftest -w back` (vinculació de Telegram) i `npm run monitoring:selftest -w back` (transició, duració, histèresi, finestra dels P2, silenci i agrupació del motor d'alertes).

### 4.2 Comandes

```bash
npm test -w front          # Vitest, tots els tests del front
npm run test:coverage -w front  # els mateixos tests amb cobertura (el que corre al CI)
npm run typecheck          # contracts + front + back
npm run lint               # front + back
npm run build              # build de front + back
```

Per executar només un fitxer:

```bash
npm test -w front -- src/map/core/engineSelection.test.ts
```

### 4.3 CI

`.github/workflows/ci.yml` s'executa en `push` a `main`/`develop`, en qualsevol `pull_request` i, un cop al dia, en un `schedule` sobre `main` (05:00 UTC) on només corre `audit`: una CVE publicada entre dos commits no té cap push que la dispari. Tots amb Node 26. Són sis jobs independents: el workflow té `permissions: contents: read` (els PR de Dependabot no reben secrets) i `concurrency` cancel·la l'execució anterior del mateix PR.

| Job        | Què fa                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `checks`   | `format:check`, `lint`, `typecheck`, `docs:check`, `knip` i tests de `packages/contracts`: el primer senyal                       |
| `backend`  | `db:migrate`, `db:check` i cobertura del back                                                                                     |
| `frontend` | cobertura del front                                                                                                               |
| `docker`   | `docker compose build` amb els dos Dockerfile; abans copia `back/.env.example` a `back/.env`, que Compose exigeix per al servei   |
| `e2e`      | Playwright: suite ràpida (tres projectes) i build de producció amb service worker; Chromium cachejat i informe només en fallada   |
| `audit`    | `npm audit --omit=dev --audit-level=high`: bloquejant per a les dependències de producció amb vulnerabilitats `high` o `critical` |

`audit` és **bloquejant**: `npm audit --omit=dev --audit-level=high` només mira les dependències de producció (les que entren a la imatge) i, dins d'aquestes, una vulnerabilitat `high` o `critical` atura el PR; les `low` i `moderate` es veuen al log sense bloquejar. Les dependències de desenvolupament queden fora de l'abast del job a propòsit: no es despleguen i les vigila Dependabot. Si falla, el PR arregla la versió dins del mateix canvi (`npm install <paquet>@<versió-arreglada>` a l'arrel i el `package-lock.json` regenerat); si encara no hi ha versió arreglada, l'excepció es documenta al PR i qualsevol canvi que relaxi la comprovació es revisa com qualsevol altre, no s'amaga amb `continue-on-error`.

`npm ci` es fa quatre vegades (`checks`, `backend`, `frontend` i `e2e`), no una per comprovació: les suites miren estats diferents i els tests del back, del front i del navegador van separats perquè una fallada no amagui les altres. `docker` i `audit` no instal·len res: el primer deixa que els Dockerfile facin el seu `npm ci --ignore-scripts`, i el segon només llegeix el lockfile. També **no hi ha cap job `build`**: els Dockerfile compilen contractes, back i front (`tsc` i `vite build`), així que el job `docker` ja és el build del codi, fet exactament com al servidor.

L'`e2e` instal·la el Chromium de la versió del lockfile amb `npx playwright install --with-deps chromium` i en cau la descàrrega amb una clau que inclou el `package-lock.json`. Fa la suite ràpida i la de producció; el `globalTimeout` és de 3 minuts per a la primera i 5 per a la segona, dins del límit de 20 minuts del job. Si falla, puja durant 7 dies `playwright-report/`, `playwright-report-production/` i `test-results/` amb trace, captures i vídeo. El nom del job (`Navegador (Playwright)`) és el check que s'ha de marcar obligatori a `main`; si es canvia, la protecció de branca deixa de casar.

`format:check` és el mateix Prettier que aplica lint-staged al commit; les dades geogràfiques de `front/public/municipis/` queden fora per `.prettierignore` perquè són informació minificada. `knip` (`knip.jsonc`) és l'única comprovació de codi mort: fitxers, dependències, exports i tipus sense ús; les entrades i les excepcions justificades viuen al mateix fitxer. Les dependències les vigila `.github/dependabot.yml` (setmanal, pedaços agrupats, majors de TypeScript ignorades).

`docs:check` (`scripts/docs-check.mjs`) comprova que els enllaços relatius, les imatges i els camins de fitxer citats a `README.md` i `docs/**` existeixen, i que cada `npm run` citat és un script real. Els camins de `local-doc/` queden fora: és un altre repositori, privat, que no viatja amb el codi. També queden fora els camins generats, llistats a `GENERATED_PATHS` al mateix script: la documentació cita a propòsit artefactes que es creen en local (`front/dist/sw.js`, `mosquitto/config/mosquitto.conf`) i que no existeixen en un clon net com el del CI. La llista és tancada: un camí nou que no existeixi segueix sent un error.

El pipeline no desplega; l'única cosa que publica és l'informe de Playwright quan falla l'`e2e`.

## 5. Convencions de manteniment

- Mantén el contracte neutral: la UI no ha de conèixer API de tercers del mapa.
- Dins de `front/src`, els imports creuats es fan amb l'àlies `@/...` (`tsconfig.json` i `vite.config.ts`); ESLint prohibeix els imports amb `../`. Les fronteres entre `components`, `hooks`, `contexts`, `shared`, `map` i `utils` també estan imposades a `front/eslint.config.mjs`. `max-lines` (320 al front, 300 al back, sense línies buides ni comentaris) impedeix que un fitxer torni a créixer sense partir-se; al back hi ha una llista curta d'excepcions amb sostre, que només poden minvar (vegeu [`DEV.md`](DEV.md) §11).
- Les crides a l'API d'un domini viuen a `features/<domini>/api.ts`. `shared/api/` queda per al que travessa dominis: el client, la identitat (`auth.ts`), les notificacions (hidrants i OSM) i les lectures del catàleg d'ADFs que fa `AdfContext`, perquè `contexts/` no pot dependre de features.
- `front/vite.config.ts` separa les llibreries dels motors de mapa (`maplibre-gl` i `leaflet` + `react-leaflet`) en chunks propis amb `advancedChunks`. No baixa els bytes inicials —la llibreria de MapLibre és un bundle precompilat de ~1,1 MB que no es pot retallar— però sí que fa que el nostre adaptador (`MapEngine-*.js`, 5–27 kB) tingui un hash independent: una versió nova de l'app no invalida la caché immutable del motor. El motor segueix carregant-se amb `lazy()` en muntar el mapa.
- Els estats de càrrega són la flama de `shared/ui/FlameSpinner.tsx` (detalls i mides a [`STYLEGUIDE.md`](STYLEGUIDE.md)), no text. La capa `map/` no pot importar `shared/`; per això `MapSurface` exigeix `loadingFallback` i és `features/map-view/MapCanvas.tsx` qui li passa el spinner.
- Les pestanyes del panell que no són la per defecte es declaren amb `lazy()` a `front/src/components/panel/LazyTabs.tsx`, cadascuna amb la seva frontera `Suspense`: al bundle inicial només hi ha `MapaTab`. El service worker les precacheja igualment (`vite.config.ts`), així que segueixen funcionant sense xarxa. Un cop el mapa és a la pantalla, `prefetchLazyTabs()` els baixa en segon pla quan el navegador és ociós, en sèrie, perquè seleccionar una pestanya no esperi la xarxa. Després, `prefetchTabData()` (`components/panel/prefetchTabData.ts`) demana amb React Query les mateixes consultes que farà cada pestanya en obrir-se —estat d'OwnTracks, llista d'usuaris i pendents d'OSM, segons el rol i l'ADF—, així que el temps d'espera de les dades també queda absorbit pel temps ociós. La precàrrega va lligada a un `AbortSignal` del panell: en desmuntar-lo, tancar la sessió o canviar d'ADF s'anul·la la que encara no ha començat, i una consulta que falla es registra amb `logError()` (només en desenvolupament) en lloc d'amagar-se. Una pestanya nova hi va per defecte; només se'n deixa una de fora si la mesura del build ho justifica.
- `packages/contracts` es publica amb l'`exports` `./*` sobre `dist`: un mòdul nou de `src` queda disponible a `front` i `back` sense editar cap llista, i `typecheck` i el build validen les importacions.
- Si una funcionalitat no es pot implementar a Leaflet, amaga-la o degrada-la amb `EngineCapabilities`; no deixis controls morts.
- Els textos d'interfície i la documentació són en català; els identificadors de codi, en anglès.
- Estrictesa de tipus: `front` compila amb `strict`, `noUncheckedIndexedAccess` i `exactOptionalPropertyTypes`; `back` hi afegeix `verbatimModuleSyntax` (els tipus només entren amb `import type`). Un índex pot ser `undefined` i `{ a: undefined }` no és el mateix que `{}`: es resol comprovant el valor, no amb `!` ni `as`. Una prop opcional que el client pot passar com a `undefined` es declara `camp?: T | undefined`.
- Abans de tancar un canvi: `typecheck`, `lint`, tests del front i build han de passar.
- Els canvis de desplegament o de variables d'entorn van a [`DEV.md`](DEV.md); la documentació interna de producció (`local-doc/ops/deploy.md`, `local-doc/ops/migration.md`) viu al repositori privat de documentació, no aquí.

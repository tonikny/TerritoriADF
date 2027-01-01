# Tests del backend

Aquesta pàgina descriu les suites de tests (backend amb Vitest i navegador amb
Playwright), com executar-les i què cal millorar al codi perquè siguin més
fàcils de provar. L'estat de les troballes
d'auditoria que l'afecten es segueix a `local-doc/audits/AUDITv9.md` (repositori privat
de documentació).

## Execució

```bash
npm test -w back           # una passada (Vitest)
npm run test:coverage -w back # tests + llindar de cobertura
npm run test:watch -w back
npm run typecheck -w back  # inclou src/ i tests/ (tsconfig.test.json)
npm run lint -w back
```

Requisits:

- **Node 26.15.0** (`.nvmrc`; `engines` i `engine-strict` fan fallar `npm install`
  amb una altra versió). Amb nvm: `nvm use`.
- **No cal `back/.env`** ni la BD de desenvolupament. La suite fixa les seves
  pròpies variables (`tests/env.ts`) i cada fitxer de test fa servir una BD
  SQLite temporal **pròpia** a `os.tmpdir()`, que es crea, es migra i s'esborra
  amb el fitxer. `config.ts` no llegeix `.env` quan `NODE_ENV=test`.

La suite és a `back/tests/` i **no** s'inclou al build (`tsconfig.json` només
compila `src/`). El `typecheck` sí que la revisa gràcies a
`tsconfig.test.json`.

## Com està muntada

| Peça          | Fitxer                      | Funció                                                                                                                             |
| ------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Entorn        | `tests/env.ts`              | Variables dummy (sense `DB_PATH`: el fixa cada fitxer de test).                                                                    |
| BD per fitxer | `tests/setupDb.ts`          | Crea un directori temporal amb BD i adjunts, fixa `DB_PATH` abans d'importar `src/` i l'esborra al `afterAll`.                     |
| Seguretat     | `tests/helpers/db.ts`       | La suite falla si `DB_PATH` no apunta a una BD `territoriadf-vitest-*`.                                                            |
| Dades         | `tests/helpers/db.ts`       | Dues ADFs (278/279), admin, coordinador i voluntari; `resetWorld()` deixa el món de partida en una transacció i buida els adjunts. |
| Connexió      | `src/db/database.ts`        | `createDatabase(path)` → `{ sqlite, db, inTransaction, close }`.                                                                   |
| Migracions    | `src/db/migrate.ts`         | `runMigrations(handle)`: l'únic lloc del procediment (l'script i els tests).                                                       |
| Sessió        | `tests/helpers/app.ts`      | `buildApp(deps)`, `app.inject()`, login i cookie.                                                                                  |
| Config        | `vitest.config.ts`          | Un procés per fitxer i fitxers en paral·lel; cada fitxer té la seva BD.                                                            |
| Fixtures      | `tests/fixtures/*.json`     | Respostes d'Overpass amb la forma real (nodes, versions i tags).                                                                   |
| Telegram      | `tests/helpers/telegram.ts` | Stub de `fetch`, `createTelegramBot()` i `bodyOf()`: cap test surt a la xarxa.                                                     |
| MQTT          | `tests/helpers/mqtt.ts`     | Client fals (`createFakeMqttClient()`, `asMqttClient()`) per a DynSec i el servei.                                                 |
| Rutes         | `tests/helpers/routes.ts`   | `registeredRoutes()` i `registeredUrls()`: les rutes de `registerRoutes()` sense muntar l'aplicació.                               |

Cada fitxer deixa les dades de partida al `beforeEach` amb `resetWorld()` (reset i
seed en una sola transacció). Els IDs d'usuari són estables, així que les cookies
obtingudes al `beforeAll` continuen sent vàlides després de cada reset (el JWT
només porta `id` i `token_version`).

No s'obre cap port: tot passa per `app.inject()`, i `buildApp()` (F-03) munta
plugins, guards i rutes sense `listen()` i accepta la BD (`{ database }`), així
que un test pot construir l'aplicació contra una BD temporal.

## Cobertura actual

La suite completa no obre cap port ni surt a la xarxa. Aquí no se'n fixa el
nombre de fitxers ni de tests: els diu `npm test -w back`, i qualsevol xifra
escrita a mà caduca.

Cobertura (`npm run test:coverage -w back`): es mesura sobre `src/**`, exclosos
`src/scripts/**`, `src/server.ts` i `src/types.ts`. El CI aplica un llindar del
87 % de línies, 86 % de sentències, 89 % de funcions i 77 % de branques per
evitar regressions; és un ratchet per sota de la mesura real (~88 % línies), no
l'objectiu final. El percentatge exacte és el que dona la comanda, no aquesta
pàgina.

Les zones amb més cobertura són el nucli OSM (`osmSync.ts`, `osmXml.ts`,
`overpass.ts`, `osmApi.ts`, `osmConflictResolver.ts`, `osmPushSync.ts`,
`osmDataValidator.ts`), les rutes `routes/osm.ts`, `auth.ts`, `authorize.ts`,
`hidrantsService.ts`, `incidenciesService.ts` i `utils/crypto.ts` (xifrat i
format del payload). Les zones que abans eren el forat —`services/dynsec.ts`,
`services/mqtt.ts`, les rutes de Telegram, `routes/overpass.ts`, `routes/route.ts`
i `routes/tracking.ts`— ara es proven amb el broker MQTT, l'API de Telegram i
GraphHopper mockejats a la frontera. L'única part de `routes/tracking.ts` sense
xarxa és el stream SSE, que necessita un socket real.

| Fitxer                         | Què prova                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.test.ts`                 | Login correcte/incorrecte, cookie `httpOnly`, `/me`, `token_version`, usuari esborrat, logout, fre de força bruta, enllaç d'accés d'un sol ús.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `users.test.ts`                | Matriu d'abast: admin / coordinador de la pròpia ADF / un altre coordinador / voluntari; alta, edició, esborrat, mai a un mateix, mai administradors, i en esborrar un usuari les traces del monitoratge marxen amb ell.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `hidrants.test.ts`             | 401/403/404, ADF 278 contra 279, `service_tags` només amb sessió i llegibles entre ADFs (ADR 0005), `PENDING_CREATE`, `PENDING_DELETE`, `MISSING_IN_OSM`, `SYNCED + edició → PENDING_UPDATE`, tornar a l'original → `SYNCED`, observacions de servei sense canvi d'estat, clamp de 20 m, límit territorial.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `viewAs.test.ts`               | Mode «veure com» (ADR 0008): l'admin degradat veu exactament el que veu aquell rol, la visibilitat d'incidències canvia amb la vista (amb i sense ADF), la vista pública equival a una petició anònima i no pot mutar (ADR 0030), les capçaleres s'ignoren fora d'una sessió d'admin i l'ADF de la vista limita l'abast de les mutacions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `incidencies.test.ts`          | Matriu de visibilitat (`PUBLICA` / `TOTES_ADFS` / `ADF_PRIVADA`), tancades, detall 404 per a alienes, creació amb visibilitat forçada per rol, permisos dels esdeveniments.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `agenda.test.ts`               | Agenda: 401 i 400, visibilitat `ADF_PRIVADA` / `TOTES_ADFS` / `FEDERACIO`, filtre per tipus, permisos de voluntari i coordinador, rebuig de rang invertit, edició i esborrat només de l'ADF creadora o l'admin (404 privat, 403 compartit), auditoria amb canvis i rearmat del recordatori en canviar l'inici. Agenda de federació: visibilitat a totes les ADFs de la federació i no fora, alta i gestió pel rol `federacio` (també amb rol propi de voluntari), rebuig de coordinadors d'altres ADFs, ADF sense federació (400), canvi de visibilitat amb `federation_id` (només coordinació de l'ADF creadora o admin per sortir de `FEDERACIO`) i 404 entre federacions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `agendaAttendance.test.ts`     | Assistència als esdeveniments (`PATCH /api/agenda/:id/assistencia`): 401 i 400, un voluntari s'hi afegeix i se'n treu amb auditoria `agenda.join`/`agenda.leave` i alta idempotent, assistents resolts a la llista, 404 en un privat d'una altra ADF, alta en un compartit `TOTES_ADFS` d'una altra ADF i en un `FEDERACIO` de la mateixa federació, admin i esborrat en cascada.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `agendaReminders.test.ts`      | Recordatoris de l'agenda: enviament únic al grup de l'ADF, finestra abans de començar, 09:00 de Madrid per a tot el dia (també un dia abans), difusió `TOTES_ADFS` a tots els grups configurats, difusió `FEDERACIO` només als grups de les ADFs de la federació, privades només a la seva ADF i escapament HTML del missatge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `agendaSummary.test.ts`        | Comptadors de la pestanya Activitat (`GET /api/agenda/resum`): 401 i 400 (sense ADF o rang invertit), esdeveniments del rang amb la visibilitat de `GET /api/agenda`, tasques només pendents de l'ADF, admin i rol de federació en una altra ADF (només compartits i cap tasca).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `agendaTasks.test.ts`          | Tasques de l'agenda: 401 i 400, lectura només de l'ADF pròpia (403 a una aliena), creació només amb `manage_agenda` (201 i auditoria `agenda.task.create`), data límit invàlida 400, assignació a diversos membres de la mateixa ADF (400 `AGENDA_TASK_ASSIGNEE_INVALID` si algú és d'una altra o no existeix), autoassignació i sortida amb `PATCH …/assignat` (auditoria `agenda.task.join`/`agenda.task.leave` i 403 a una ADF aliena), qualsevol membre amb `view_agenda` marca feta o pendent amb `feta_at` (auditoria `agenda.task.toggle`), 404 `AGENDA_TASK_NOT_FOUND` per a una tasca aliena, edició i esborrat amb auditoria de canvis i admin global.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `attachmentStore.test.ts`      | Magatzem de fitxers dels adjunts: camí al costat de la BD temporal, escriptura atòmica amb permisos `0600`/`0700`, lectura, esborrat, estadístiques, reconciliació d'orfes i temporals, esborrat amb el comunicat/l'ADF/la federació i total de dades amb la BD.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `federations.test.ts`          | Federacions: CRUD només admin, alta amb ADFs, una federació per ADF, conflictes entre federacions, rol de federació additiu i compatible amb el rol propi (un voluntari amb el rol gestiona els mateixos comunicats i agenda de federació que un coordinador), alta/baixa de membres i neteja en treure una ADF, comunicats amb lectura per membres de la federació i escriptura només del rol o l'admin, comunicats destinats a una ADF (filtre per ADF, validació i neteja en treure l'ADF), comunicats marcats com a llegits i comptador de nous a `/api/federation`, adjunt del comunicat (alta, descàrrega, substitució, esborrat, tipus i destinatari), avís de Telegram als grups de les ADFs de la federació (només al destinatari si el comunicat és d'una ADF, amb enllaç al comunicat, adjunt i avís en editar), «veure com» amb federació (un admin amb rol de federació el conserva i pot crear-ne com a coordinador o voluntari; sense rol només veu la seva ADF i no en pot crear), aïllament entre federacions, lectura federada d'agenda amb `TOTES_ADFS` i `FEDERACIO` (mutacions d'agenda aliena 403), treure la visibilitat `FEDERACIO` (només coordinació de l'ADF creadora o admin), incidències sense privades alienes i auditoria de `federacio` i `comunicat`. |
| `adfs.test.ts`                 | CRUD d'ADFs, 403 de coordinador, 409 amb dades associades, `/api/config`, `/healthz`, `/readyz` (amb el check opcional de `TRUST_PROXY`), 404/405.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `openapi.test.ts`              | El document de `/api/openapi.json`: `cookieAuth` global, `security: []` a les rutes públiques, coincidència de cada ruta registrada amb el seu guard de sessió (`requireAuth`) i `openApiDocsEnabled()` amb `NODE_ENV` i `OPENAPI_ENABLED`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apiDocs.test.ts`              | Cada ruta que registra `registerRoutes()` surt a `docs/DEV.md` o `docs/OSM_SYNC.md`: la taula de l'API és manual i un endpoint nou sense documentar fa fallar el test. Comprova el camí, no el mètode.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `database.test.ts`             | `createDatabase()` aplica els pragmas de cada connexió, dues instàncies són BD independents, `runMigrations()` deixa l'esquema i es pot repetir, totes les taules queden en `STRICT` sense òrfens (`foreign_key_check` buit, `integrity_check` ok) un valor del tipus equivocat falla, les `CHECK` de la `0020` i les de federacions i tasques rebutgen un estat fora de llista, una coordenada fora de rang, un rol desconegut, una entitat d'auditoria desconeguda, un tipus o una visibilitat d'agenda fora de llista, una fi anterior a l'inici, un comunicat buit, un esdeveniment `FEDERACIO` sense federació o una federació en un esdeveniment que no ho és, una tasca amb `feta` fora de 0/1 o una data no vàlida i un comptador negatiu (i accepten els valors vàlids), esborrar una federació deixa `adfs.federation_id` a null, esborrar una federació esborra els seus esdeveniments d'agenda i esborrar una ADF esborra els comunicats destinats només a ella, esborrar un comunicat esborra les seves lectures i el seu adjunt, esborrar un usuari, una tasca o un esdeveniment esborra les seves assignacions (`agenda_task_assignees`) i assistències (`agenda_event_attendees`), i `inTransaction()` desfà si la funció llança.                                       |
| `repositories.test.ts`         | Els repositoris llegeixen i escriuen a la BD injectada amb `setDatabase()`, no a la del fitxer de test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `appDeps.test.ts`              | `buildApp({ database })`: login i `/api/auth/me` contra una BD temporal, amb la BD del fitxer intacta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `monitoringApi.test.ts`        | Les cinc rutes del monitoratge: 401 sense sessió i 403 amb un coordinador, resum amb comptadors/sèrie de 7 i 30 dies/top rutes i usuaris, llista d'errors amb filtre i comptador d'oberts, ocurrències amb `requestId`, 404, `PATCH` que resol i reobre, 400 de paràmetres i filtres d'accessos per resultat, usuari i data, l'estat del monitor (`proxy_trusted`), la taxa d'errors sobre peticions d'API (`api_errors` / `api_requests`, amb les mateixes files al numerador i al denominador) i `storage` amb el nombre i la mida dels fitxers d'adjunts i el total de dades.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `requestStats.test.ts`         | Buffer de mètriques: res a la BD fins al `flushStats()`, comptador acumulat, `<unmatched>` pels 404, 5xx com a `errors` i llargues com a `slow_count`, activitat només amb usuari, flush repetit sense duplicar, exclusions de `/healthz`, `/readyz` i el SSE, frontera del dia a `Europe/Madrid` (23:59 → 00:01) retenció (caducat fora, recent dins, un cop al dia i no abans de les 04:15) i buckets de latència acumulats amb el p95 al bucket esperat.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `monitoringAlerts.test.ts`     | Motor d'alertes (funció pura `evaluate()`): transició, llindar amb duració, histèresi, P2 ajornat fora de la finestra 08:00–22:00, silenci de desplegament, agrupació de cinc errors nous, cooldown que sobreviu un reinici (`alerts_state` a `monitoring_meta`), cap avís sense bot, digest un cop per dia i mut (amb els ignorats que han rebut ocurrències comptats a part), resum setmanal dels dilluns, p95 per buckets i les cinc regles del host (OOM P1 sense recuperació, PSI i load només amb la finestra de sis mostres —un sol pic no avisa—, swap amb si/so i disc del muntatge que anomena l'avís) amb `host: null` sense sèrie i amb una sèrie aturada (més de 15 min) que no avisa amb les dades d'ahir, i les dues regles de la sèrie: aturada (> 6 h) i absent (> 24 h), que no sonen dues vegades seguides ni amb la sèrie al dia.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `hostSeries.test.ts`           | Lector de la sèrie de capacitat del host: finestra de 30 min (sis mostres), delta d'OOM, màxim de PSI i load, swap només amb si/so, línia a mitges descartada, canvi de dia amb els dos fitxers i projecció del muntatge més ple (`fs_max_used_pct`) amb el cru dels set dies complets (el d'avui queda fora del pendent), sense mirar el plegat diari (i sense set dies complets, amb un forat, amb el disc pla o amb el pitjor muntatge canviat), i l'estat de la sèrie (`ok`/`stale`/`missing`) segons l'edat de l'última mostra.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `auditLog.test.ts`             | Auditoria de les accions (ADR 0022): crear un hidrant deixa actor, nom, entitat, id i ADF; l'edició deixa els canvis `abans → després`; el resum no porta el comentari del cos; una petició rebutjada (401) no hi deixa cap fila; «veure com» desa l'actor real i l'efectiu; les files sobreviuen a l'esborrament de l'usuari; ADFs i rols queden auditats; la lectura filtra per entitat i ADF, i la retenció general no toca els hidrants (400 dies per a la resta, 5 anys per als hidrants).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `hidrantRevision.test.ts`      | Càlcul de canvis del hidrant (funció pura): cap canvi si les fotos són iguals, `estat` i `sync_status`, posició amb cinc decimals, camps del formulari i observacions esborrades, i una creació amb l'origen a `null`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `hidrantHistory.test.ts`       | Historial de revisions d'un hidrant (ADR 0032) per la canonada real: una edició desa l'usuari (`actor_name`), la data i el canvi d'estat `Operatiu → Fora de servei` amb la transició de `sync_status`; la creació deixa el canvi des de `null`; 401 sense sessió i llista buida des d'una altra ADF; el registre sobreviu a l'esborrament del hidrant.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `accessLog.test.ts`            | `access_events` per la canonada real: login ok (amb el `requestId` de la resposta), fallit d'un usuari inexistent i d'un que existeix, bloqueig del fre (1 `blocked` + 5 `fail`), truncament del `user_agent` a 200, logout amb i sense sessió, canvi de contrasenya i enllaç d'accés; cap event conté la contrasenya ni el hash.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `monitoring.test.ts`           | Captura dels errors ≥ 500 per la canonada real (`buildApp({ services })` amb `Notifier` i `Clock` falsos i dues rutes només de test): 500 genèric i `InternalServerError` del domini apuntats amb el `requestId` de la resposta, fingerprint estable amb un `id` variable, un event complet cada 5 min, cap apuntament d'un 4xx, i avís de Telegram únic, cooldown de 30 min i reaparició (amb «Torna des de» i «primera vegada»), més el missatge que es desa (cap per a `INTERNAL_ERROR` i redactat per a la resta).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `mapEngine.test.ts`            | `POST /api/map-engine`: 204 sense cos i res a la BD fins a l'abocament, suma per dia i motiu (i no duplica la combinació), **40 avisos de la mateixa IP es compten tots** (sense fre, perquè darrere del proxy tots comparteixen adreça), **abocament en tancar l'aplicació**, 400 d'un motiu desconegut o absent, 403 d'un altre origen i el resum del monitoratge amb `leaflet`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `clientErrors.test.ts`         | `POST /api/client-errors`: 204 **sense esperar** la traducció de la pila (encara que el mapa no arribi), desat a `monitoring_issues` amb origen `client` i `requestId`, validació de cos i límits, sanejament de ruta i pila, i fre de 20/min per IP amb 429 i `Retry-After`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `privacy.test.ts`              | Funcions pures de l'ADR 0019: `truncateIp` (`/24` a IPv4, `/64` a IPv6, sense retallar dues vegades, `[ip]` si no s'entén) i `redactText` (correus, IPv4, JWT, `Bearer` i `password=`/`token=`, amb el retall al final).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `clientErrorQueue.test.ts`     | Cua de la simbolització: una feina alhora, ordre de sortida, sostre de 20 pendents (la que s'executa no hi compta) i una feina que falla no atura les altres.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `clientErrorIssues.test.ts`    | Desar un error del navegador: obre la fila amb origen `client` i un event complet, agrupa la repetició sense event cada cop, ruta desconeguda, marcs de Gecko amb fingerprint propi, i no compta per a les regles ni el digest del backend.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `sourceMaps.test.ts`           | URLs acceptades (`allowedHosts`), marcs de V8 i Gecko, traducció de la pila (inclòs sense `sourcesContent`), cau per mapa, marcs de Gecko reescrits i pila original conservada si el mapa falla.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `monitoringRepository.test.ts` | Errors agrupats (obertura, agrupació, events, `markIssueAlerted`, estats, reobertura només de `resolved` i `dismissed_count` dels ignorats), accessos amb filtre, resum de peticions (buckets, per ruta/mètode/dia, activitat per usuari), `monitoring_meta`, retenció, minimització de la IP i de l'agent al cap de 30 dies (idempotent) i supressió d'un usuari (accessos i activitat fora, errors sense amo).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `osmPush.test.ts`              | `PENDING_CREATE → SYNCED`, esborrat a OSM, 409 → `CONFLICT`, actualització correcta, tags invàlids → `ERROR`, warnings → `REVIEW`, sense token, changeset buit. L'API d'OSM és un mock.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `osmValidator.test.ts`         | Validador de tags i `osmDiff` (funcions pures).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `authorize.test.ts`            | Guard d'abast ADF sol: ADF pròpia, ADF aliena (403), valor no numèric (400), ADF absent amb i sense `required: true`, admin global i petició sense sessió.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `osmRoutes.test.ts`            | `status`, `pending`, `discard-selected`, `missing/purge` i `push-selected`: 400/403, abast ADF, restauració de dades remotes i pujada selectiva; matriu d'OSM: admin amb IDs de dues ADFs i coordinador 403 a les quatre rutes per ID. El push respon `202` i el test espera el job a la BD.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `syncJobs.test.ts`             | Jobs del push (V4-03): `202` amb job i resultat desat, job `failed` amb el motiu, `Idempotency-Key` invàlida (400) i repetida (mateix job, un sol push, i `409` si la repetició porta altres `ids` o és d'un altre usuari), `409` mentre n'hi ha un de viu, represa d'un job `running` amb `resumeSyncJobs()`, retenció de 30 dies al passi diari (els actius es queden), i `GET` del job, del job actiu (`null`) i 404; coordinador 403.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `osmSync.test.ts`              | Pull des d'Overpass amb **fixtures**: importació, actualització de SYNCED, PENDING_CREATE intacte, CONFLICT per timestamp, restauració de MISSING, detecció de desapareguts, deduplicació per relacions, fallades parcials/totals.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `osmConflicts.test.ts`         | Conflictes, exportació `.osc`, resolució post-JOSM, reviews, diff i `pull-hydrant` (Overpass mockejat).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `osmConflictResolver.test.ts`  | `tryAutoResolve` (sense osm_id, posició canviada, merge net, merge publicat, rebuig), `getConflicts`, `generateOscFile` i `resolveAfterJOSM`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `osmApi.test.ts`               | Client HTTP d'OSM amb `fetch` stub: changeset, create/update/delete/get de nodes i parseig del 409.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `osmXml.test.ts`               | Constructors XML: changeset, create/update/delete de node i `.osc`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `crypto.test.ts`               | `encrypt`/`decrypt`: anada i tornada, IV diferent a cada xifrat, text buit i no ASCII, clau diferent, payload manipulat i format invàlid.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `dynsec.test.ts`               | Comandaments DynSec: correlació per nom de comandament, JSON malformat, timeout, connexió, `ensureRole` idempotent/substitució/fallback i `ensureClient`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `mqttService.test.ts`          | Identitat plana, connexió i subscripció, posicions OwnTracks (vives, antigues, malformades), cicle de vida i alta/baixa d'usuaris MQTT.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `telegramService.test.ts`      | Client de Telegram: `getMe`, `setWebhook`, `deleteWebhook`, `sendMessage`, bot global i `sendToAdf` (sense bot, token indesxifrable, errors empassats, el fallo apuntat al monitoratge, l'avís al bot d'administració amb fre per ADF i la resolució en tornar a enviar).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `telegramThrottle.test.ts`     | Fre anti-spam: 15 per usuari, 60 per IP només amb `TRUST_PROXY`, finestra de 5 minuts i aïllament entre IPs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `telegramRoutes.test.ts`       | Configuració per ADF: abast, permisos, estats `TOKEN_INVALID`/`GRUP_PENDENT`, lectura per qualsevol membre (sense dades del bot, amb `invite_link` si Telegram el dona), registre del bot, enllaç `startgroup`, prova, desvinculació i el 400 de Fastify per cos buit o `__proto__`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `telegramWebhook.test.ts`      | Webhook públic: secret de capçalera, extracció del codi, vinculació de grup, codi usat/caducat/desconegut, xat privat i `my_chat_member` (torna a `GRUP_PENDENT` i deixa l'error al monitoratge).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `sendToTelegram.test.ts`       | Permís calculat del cos, abast ADF, comentari lliure prohibit, límit de mida, fre anti-spam (429 + `Retry-After`) i errors d'enviament.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `overpassRoute.test.ts`        | Proxy d'Overpass: sessió, `Content-Type`, consulta absent/curta/no JSON, normalització, 429/502/500.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `routing.test.ts`              | GraphHopper: coordenades vàlides, 503 sense clau, URL/punts, 502 amb error o resposta no JSON i 500 si la crida falla.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `tracking.test.ts`             | Estat, visibilitat per rol i ADF compartida, activació amb credencials xifrades, `.otrc`, auto-curat de la identitat plana i token indesxifrable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `overpass.test.ts`             | Client d'Overpass: POST, User-Agent, cos de la consulta i resposta d'error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `observability.test.ts`        | ID de petició: mateix valor a la capçalera `x-request-id` i al cos de l'error, capçalera també en respostes correctes, ID del client respectat i ID invàlid descartat; `redact` de pino (cookies, `authorization`, `set-cookie`, `x-telegram-bot-api-secret-token` i secrets plans i niats) sense tocar camps normals; i `maskSecretUrl`/`serializeRequest`, que treuen el secret del webhook de Telegram del camí de la URL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

La matriu de casos que proposava F-08 queda coberta:

- rol × ruta → 200/401/403: sí (auth, users, hidrants, adfs, incidències).
- usuari de l'ADF 278 no pot editar dades de la 279: sí.
- `PENDING_CREATE → SYNCED`: sí (push amb API mockejada).
- `SYNCED` + edició → `PENDING_UPDATE`; tornar a l'original → `SYNCED`: sí.
- validador de tags: sí.
- conflicte 409: sí.
- `token_version` invalida la cookie: sí.
- throttle de login: sí.
- rutes OSM `pending`/`discard`/`purge`/`push-selected`: sí.
- pull d'OSM amb fixtures (importació, conflicte, MISSING, fallades parcials): sí.

### Troballes de la revisió

La revisió amb ulls nous va detectar tres punts del codi (no de la suite). El
primer ja està corregit: `GET /api/osm/status` compta tota la base sense `?adf=`,
`?adf=ID` la limita, i el test afirma els números i no només la forma de la
resposta. Queden dos punts, que són decisions de producte/API:

- `POST /api/osm/discard-selected` compta com a `discarded` els hidrants sense
  `remote_osm_tags`, però no els canvia l'estat (no tenen versió remota a què
  tornar). El recompte pot ser enganyós en aquest cas límit.
- `GET /api/osm/diff/:id` respon 400 (no 404) quan l'hidrant no existeix, com la
  resta de rutes OSM; és coherent amb el codi actual però no amb la semàntica
  HTTP.

### Què no es prova encara

- **Overpass real**: el pull es prova amb fixtures i el client HTTP amb `fetch`
  stub; no es fa cap consulta real durant la suite.
- **MQTT/DynSec** real: el servei i DynSec es proven amb el mòdul `mqtt`
  mockejat; el broker de debò no s'aixeca. L'stream SSE de
  `/api/tracking/stream` tampoc no es prova: necessita un socket real.
- L'API real de **Telegram**: el client i les rutes es proven amb `fetch` i el
  servei mockejats, però no hi ha cap crida de debò.
- **GraphHopper** real: el proxy es prova amb `fetch` stub.
- Migració de la BD antiga (`hidrants.db`).
- Concurrència real (dues escriptures simultànies, `SQLITE_BUSY`).

## Problemes del codi actual per tenir bons tests

Aquests són els punts que han obligat a fer volta o que limiten la suite. Cap és
un bloqueig absolut, però tots encareixen escriure i mantenir tests.

### 1. La BD era un singleton creat a l'import — resolt (ADR 0016)

Abans, `src/db/index.ts` obria SQLite i calculava el camí en carregar-se el
mòdul: tots els fitxers de test compartien una BD i calia `fileParallelism: false`
amb `maxWorkers: 1`.

**Què hi ha ara:**

- `createDatabase(path)` (`src/db/database.ts`) obre una BD i retorna
  `{ path, sqlite, db, inTransaction, close }`. No té efectes en importar-se.
- La connexió del procés viu a `src/db/index.ts` (`getDatabase()`,
  `setDatabase()`), i `db`/`sqlite` són _bindings_ vius: els repositoris la
  llegeixen sense cap canvi.
- `buildApp({ database })` construeix l'aplicació contra la BD que rep.
- `tests/setupDb.ts` dona a **cada fitxer** una BD temporal migrada, i
  `afterAll` la tanca i l'esborra. Vitest ja dona un procés per fitxer, així que
  `fileParallelism: true` no comparteix res i la suite baixa de ~25 s a ~9 s.
- Ja no cal el pany de fitxer del setup global anterior (retirat): el nom de
  cada BD porta el PID i un UUID.

**Límit conegut:** la injecció és de procés, no de petició. `better-sqlite3` és
síncrona i l'aplicació obre un sol fitxer, així que un test que injecta una BD
ha de restaurar la del fitxer (`setDatabase(original)`) abans d'acabar. Dues
aplicacions amb BD diferents alhora dins del mateix procés no són un cas
suportat.

### 2. `config.ts` llegeix `.env` i fa `process.exit(1)` en importar-se

Qualsevol test que importi una ruta arrossega `config.ts`. Si faltava una
variable, el worker de Vitest hauria mort amb `process.exit(1)` en lloc de
mostrar un error de test.

**Mitigació feta:** amb `NODE_ENV=test` no es llegeix `back/.env` i les
variables es fixen a `tests/env.ts`. **Millora:** separar `loadConfig(env)` (pur,
retorna `Result`) de l'arrencada; que només `server.ts` decideixi sortir amb
codi 1.

### 3. Efectes de xarxa dins de serveis que es poden importar

`osmPushSync` crida `fetch` a OSM, i `mqtt.ts` crea un client en arrencar el
servei. Els tests han de **mockejar mòduls sencers** (`vi.mock("../src/services/osmApi.js")`),
la qual cosa acobla el test a la ruta interna d'import.

**Fet:** les notificacions i el temps entren pels ports de `back/src/ports.ts`
(`Notifier` i `Clock`), amb la implementació de producció a
`back/src/services/deps.ts`. `incidenciesService` i el pull/push d'OSM reben
`ServiceDeps` com a últim paràmetre, així que un test injecta un `Notifier` i un
`Clock` falsos i comprova els missatges sense xarxa ni `vi.mock`
(`tests/incidenciesNotifications.test.ts`). La notificació s'envia després del
commit del repositori, mai dins de la transacció.

**Fet també per a la captura d'errors:** `buildApp({ services })` rep el
`Notifier` i el `Clock` i els passa a `registerErrorHandler()`, així que
`tests/monitoring.test.ts` comprova el missatge de Telegram sense xarxa.

**Millora pendent:** `OsmGateway`, `MqttGateway` i un `fetch` injectable; que
`buildApp()` construeixi el contenidor de dependències complet en lloc del
`defaultDeps` de mòdul.

### 4. La lògica de negoci viu barrejada amb HTTP, SQL i notificacions

`osmPushSync.ts` fa des del changeset fins a Telegram; `users.ts` barreja bcrypt,
SQL, MQTT i tokens d'accés; `incidenciesService.ts` crea la incidència i envia
notificacions dins la mateixa funció. Els tests acaben sent d'integració (bo per
a la xarxa de seguretat, dolent per localitzar errors).

**Millora:** serveis de domini amb funcions pures per a la màquina d'estats
(`nextHydrantStatus(...)`, `planPush(...)`) i handlers que només tradueixen HTTP.
El push llarg hauria de ser un job (F-09), cosa que faria els tests molt més
naturals.

### 5. Temps, aleatorietat i cost de bcrypt no injectats

`new Date()`, `randomUUID()`, `Date.now()` del throttle i el cost 10 de bcrypt
estan incrustats. Per provar la caducitat d'una cookie o la finestra de 15 minuts
caldria esperar o tocar mòduls.

**Mitigació feta:** els usuaris de test es creen amb un hash de cost 4 (el login
compara contra el hash desat, així que el test és ràpid), i els serveis de mutació
llegeixen l'«ara» del port `Clock` (`back/src/ports.ts`). **Millora pendent:**
generador d'IDs injectat i el throttle com a classe amb `now` injectable.

### 6. Estat global de mòdul

`loginThrottle` té un `Map` i un `setInterval` a nivell de mòdul;
`health.ts` cacheja el journal de migracions; `mqttService` és un singleton.
Aquest estat sobreviu entre tests del mateix worker (per això el test del
throttle usa un username propi) i impedeix paral·lelitzar.

**Millora:** estat dins de l'aplicació (`app.decorate`) o classes amb `dispose()`
i `reset()`; res a nivell de mòdul.

### 7. L'abast ADF és opcional per defecte; ho declara la ruta

El guard `requireAdfScope` no pot saber sol si una ruta necessita ADF: n'hi ha
que la dedueixen de la sessió o de l'usuari objectiu (`POST /api/incidencies`
cau a `user.adf_id`). Per això l'ADF és opcional per defecte, i les rutes que no
funcionen sense ho declaren amb `{ required: true }`.

**Fet:** un `adf_id` no numèric ja no passa en silenci —abans `Number("abc")`
dona `NaN` i el guard feia `return`; ara és 400 `ADF_NOT_IDENTIFIED`— i les
quatre escriptures d'hidrants declaren `required: true`, així que el 400 el dona
el `preHandler` i no el handler. El guard es prova sol a
`back/tests/authorize.test.ts` i la matriu d'OSM a `back/tests/osmRoutes.test.ts`
(admin amb IDs de dues ADFs → 200; coordinador → 403 a les quatre rutes per ID).

**Decisió:** OSM continua sent només de l'admin, i per això les rutes d'OSM per
ID no duen guard de dades; si algun dia la matriu canvia, es revisa tot de nou
(ADR 0013).

### 8. Errors amb codi estable

`AppError` ja porta `code` a més de `statusCode` i missatge, i totes les
respostes ≥ 400 surten amb la forma `{ error, code, requestId }`
(`back/src/errors.ts` i `back/src/plugins/errors.ts`). Els codis del domini es
queden en català: `HIDRANT_NOT_FOUND`, `INCIDENCIA_NOT_FOUND`, `ADF_FORBIDDEN`.

Els tests afirmen el `code` i no el text: `back/tests/errors.test.ts` fixa el
contracte (`VALIDATION_ERROR`, `SESSION_EXPIRED`, `HIDRANT_NOT_FOUND`,
`INCIDENCIA_NOT_FOUND`, `ADF_FORBIDDEN`, 404/405…) i la resta de suites també
comproven el codi als casos de permisos i de domini. El missatge només es
comprova on el text és el tema de la prova: el motiu que retorna Telegram i
l'avís accionable d'un token indesxifrable.

### 9. Accés a dades centralitzat als repositoris

Totes les taules passen per `src/db/repositories/` (`adfs`, `hidrants`,
`incidencies`, `users`, `mqttUsers`, `accessTokens` i `telegram`): rutes, serveis
i plugins no importen `db` ni l'esquema. Els scripts de `src/scripts/` en són
l'excepció deliberada: són eines d'operació que treballen sobre la BD crua.

**Fet (ADR 0016):** la connexió s'obre amb `createDatabase(path)` i la del
procés viu a `src/db/index.ts`; els repositoris la llegeixen d'allà, així que
`setDatabase(handle)` els apunta a una BD temporal. Ho prova
`tests/repositories.test.ts`, i `tests/appDeps.test.ts` fa el mateix amb
`buildApp({ database })`.

### 10. `buildApp()` no accepta dependències — parcialment resolt (ADR 0016)

**Fet:** `buildApp({ database })` rep la BD i la fa servir per a tota
l'aplicació, que és el que necessiten els tests per fitxer i el futur `seed`
dels E2E. `buildApp({ services })` rep també els ports de servei (`Notifier` i
`Clock`), i els tests del monitoratge hi passen una versió falsa.

**Pendent:** `config` i `logger` segueixen sent globals (la suite posa el
degràvia a `silent` per env), i no es pot desactivar OpenAPI. La resta de ports
(`OsmGateway`, `MqttGateway`, `fetch`) encara no s'injecten.
`buildApp({ config, logger, deps })` amb valors per defecte continua sent la
millora; l'aplicació de producció no ha de canviar.

### 11. Les migracions no eren una funció reutilitzable — resolt

**Fet:** `runMigrations(handle, folder?)` viu a `back/src/db/migrate.ts` i és
l'únic lloc del procediment (FK off, migrador, FK on, `foreign_key_check`). El
fan servir `scripts/migrate.ts` i `tests/setupDb.ts`; ja no hi ha dues còpies.

## Com millorar-ho, per ordre

1. **Fet (ADR 0016): `createDatabase(path)` + `buildApp({ database })`**, amb una
   BD per fitxer i fitxers en paral·lel; i `buildApp({ services })` ja injecta el
   `Notifier` i el `Clock`. En queda la resta de ports (OSM, MQTT i `fetch`).
2. **Ports per a OSM, Telegram, MQTT i rellotge** (2–3 dies). Elimina els
   `vi.mock` de mòduls i fa els tests llegibles.
3. **Fet (V4-03, ADR 0020): push d'OSM com a job** amb `Idempotency-Key` i
   represa. La màquina d'estats es prova com a funció pura, el handler només
   encua i `syncJobs.test.ts` prova la cua, el progrés i la represa.
4. **Codis d'error propis** per als casos que avui comparteixen codi genèric
   (`BAD_REQUEST`, `FORBIDDEN`): quan el client hagi de distingir-los, el codi
   és el lloc on fer-ho, no el text.
5. **Fet (V9-02): llindars de cobertura pujats** a 87 % de línies, 86 % de
   sentències, 89 % de funcions i 77 % de branques al back, i a 67/67/61/63 al
   front amb terra per carpeta (`utils/**` inclòs). Cada àrea nova que es
   cobreixi ha de pujar el ratchet; no cal exigir 100 %. `test:coverage` i el
   proveïdor v8 ja estan configurats i el CI els executa.
6. **Més fixtures d'Overpass** (mig dia): nodes sense tags, respostes grans o
   malformades; el circuit bàsic (importació, conflicte, MISSING, fallades
   parcials) ja està cobert.

Mentrestant, la suite actual és una xarxa de seguretat real per als canvis de
permisos, abast ADF, autenticació i màquina d'estats d'OSM: són precisament les
zones on l'auditoria deia que no n'hi havia cap.

## Tests de navegador (Playwright)

Els tests de navegador viuen a `e2e/` i **no** formen part de `npm test`: es
llancen a part perquè necessiten dos servidors, un navegador i una BD pròpia.

### Servidor MCP de Playwright (opcional)

El projecte porta un servidor MCP de Playwright a `.agents/mcp.json` perquè un
agent pugui navegar i inspeccionar l'aplicació mentre es treballa. No forma part
dels tests ni del CI.

Requisits:

- **Servidors oberts**: el MCP no arrenca l'aplicació. Cal tenir el backend
  (`127.0.0.1:3105`) i el front (`127.0.0.1:3103`) de les proves E2E en marxa
  mentre es fa servir. Playwright els arrenca per a la seva execució i els atura
  en acabar, així que per a una sessió de MCP cal engegar-los a part amb
  `npm run e2e:mcp`, que aplica l'entorn de `e2e/servers.ts` i recrea la BD de
  `.e2e/`. S'atura amb Ctrl+C. Sense aquests servidors, el navegador del MCP
  només pot obrir pàgines externes o `about:blank`.
- **Sessió**: el MCP arrenca amb `.e2e/auth/admin.json`, que crea el projecte
  `setup` (`npx playwright test --project=setup`). Si el fitxer no existeix, el
  navegador obre l'aplicació sense sessió.
- **Compte**: `admin` (contrasenya `ProvaE2E123`; vegeu `e2e/fixtures/accounts.ts`).
  És el compte amb més permisos: veu el panell d'administració i pot usar «veure
  com».

Configuració (el fitxer és la font de veritat):

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": [
        "-y",
        "@playwright/mcp@latest",
        "--headless",
        "--browser=chrome",
        "--viewport-size=1440x900",
        "--grant-permissions=geolocation",
        "--ignore-roots",
        "--isolated",
        "--storage-state=.e2e/auth/admin.json",
        "--output-dir=.e2e/mcp-output"
      ],
      "env": {}
    }
  }
}
```

El CLI busca el fitxer a `.agents/mcp.json`: primer a l'arrel del projecte,
després als directoris pare i finalment al directori d'usuari (home); guanya
l'últim que troba.

| Opció                 | Per què                                                                           |
| --------------------- | --------------------------------------------------------------------------------- |
| `--headless`          | Mateix navegador que les proves E2E: sense finestra i sense interrompre l'usuari. |
| `--browser=chrome`    | Usa el Chrome instal·lat a la màquina, no el Chromium del cache de Playwright.    |
| `--viewport-size`     | `1440x900`, el mateix viewport que `playwright.config.ts`.                        |
| `--grant-permissions` | Concedeix `geolocation`; el mapa la demana per centrar-se.                        |
| `--ignore-roots`      | Permet obrir qualsevol camí, no només els del projecte.                           |
| `--isolated`          | Sessió neta a cada arrencada; la sessió d'admin ve del fitxer d'estat.            |
| `--storage-state`     | Carrega la sessió de `.e2e/auth/admin.json`.                                      |
| `--output-dir`        | Desa captures i snapshots a `.e2e/mcp-output` (ignorat per git).                  |

El MCP s'atura sol després de 1 hora sense ús (`--idle-timeout` per defecte).

Comandes de la suite (no del MCP):

```bash
npx playwright install chromium   # una vegada per màquina
npm run test:e2e                  # tota la suite (tres projectes)
npm run test:e2e:ui               # mode interactiu

npx playwright test --project=chromium-maplibre   # només el motor per defecte
npx playwright test --project=mobile-chrome       # només el bottomsheet mòbil
```

Playwright arrenca els seus servidors, sense tocar el `npm run dev` que pugui
haver obert:

| Peça     | Valor                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend  | `127.0.0.1:3105`, `NODE_ENV=test` i variables dummy (no llegeix `back/.env`)                                                                            |
| Frontend | `127.0.0.1:3103` amb `vite --mode e2e` i el proxy `/api` cap al backend (`VITE_API_PROXY_TARGET`)                                                       |
| BD       | `.e2e/territoriadf.db`, recreada a cada execució per `back/src/scripts/seedE2E.ts`                                                                      |
| Sessió   | Un `storageState` per compte a `.e2e/auth/`; el login es fa per API abans dels recorreguts                                                              |
| Telegram | Servidor local a `127.0.0.1:3106` (`e2e/telegramStub.ts`); el backend hi apunta amb `TELEGRAM_API_URL` i en rep l'enllaç d'invitació                    |
| OSM      | Servidor local a `127.0.0.1:3108` (`e2e/osmStub.ts`); el backend hi apunta amb `OSM_API_URL` i un token fals. Cada node triga 2 s (`OSM_STUB_DELAY_MS`) |
| Xarxa    | Tessel·les, Overpass i GraphHopper interceptats; mai OSM, Telegram ni MQTT reals                                                                        |

El seed s'atura si `DB_PATH` no conté `.e2e/` o si `NODE_ENV=production`, i crea
dues ADFs (278 i 279), un admin, un coordinador (`278/001`), un voluntari
(`278/GI/001`), un coordinador de l'ADF veïna (`279/001`), un hidrant per ADF i un bot de Telegram connectat a l'ADF 278. La contrasenya és `ProvaE2E123` i es pot
canviar amb `E2E_PASSWORD` (els tests i el seed la llegeixen de la mateixa
variable). La ruta `/api/e2e/boom/<projecte>`, que provoca un 500, només existeix amb
`E2E_ROUTES=1` i fora de producció; la fixa `playwright.config.ts`.

| Fitxer                     | Recorregut                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e/smoke.spec.ts`        | Login → mapa → canvi d'ADF → logout → login                                                                                                                                                                                                                                                                                                                                                                                                 |
| `e2e/hidrants.spec.ts`     | Editar un hidrant, recarregar i comprovar-ho a l'API                                                                                                                                                                                                                                                                                                                                                                                        |
| `e2e/incidencies.spec.ts`  | Crear una incidència amb el menú del mapa i veure-la a Informes; moure'n el marcador pel mapa (amb el límit de l'ADF), canviar el títol i veure els dos canvis a la cronologia (amb els dos motors)                                                                                                                                                                                                                                         |
| `e2e/puntsInteres.spec.ts` | Crear un punt d'interès amb el menú del mapa, amagar-lo i ensenyar-ne els títols a la capa, cercar-lo a Informes, editar-ne títol i icona, esborrar-lo; obrir un enllaç `?punt=` mentre la llista està retinguda carregant i arrossegar-ne el marcador en edició (amb els dos motors)                                                                                                                                                       |
| `e2e/federations.spec.ts`  | Comunicats i adjunts: alta amb imatge, miniatura a la publicació, substitució en editar, X per treure l'adjunt, estat actualitzat en tornar a la llista sense recarregar, adjunt PDF amb la miniatura pintada al `canvas`, fitxer d'adjunt present al disc en pujar-lo i esborrat en treure'l o en esborrar la federació, enllaç directe a un comunicat, cerca que retalla la llista i destinataris plegats amb el ràtio de lectura per ADF |
| `e2e/permissions.spec.ts`  | Coordinador sense panell i 403; admin amb «veure com» i 403                                                                                                                                                                                                                                                                                                                                                                                 |
| `e2e/offline.spec.ts`      | Tallar la xarxa i continuar llegint el que ja s'ha carregat; en tornar la xarxa l'avís desapareix, i un navegador que diu «offline» amb el servidor viu no mostra l'avís                                                                                                                                                                                                                                                                    |
| `e2e/monitoring.spec.ts`   | 500 provocat i error de JavaScript real → panell → Veure/Resoldre/Reobrir/Ignorar; i un cas de Leaflet → «Motors de mapa» del resum                                                                                                                                                                                                                                                                                                         |
| `e2e/mobile.spec.ts`       | Bottomsheet: obrir, tancar amb el mapa, veure un node profund, seguir el push d'OSM dins del full i `axe` amb el full obert (pestanya ADF i fitxa d'hidrant)                                                                                                                                                                                                                                                                                |
| `e2e/telegram.spec.ts`     | Fitxa de Telegram amb el backend i el servidor de Telegram locals: el voluntari veu l'enllaç d'invitació i l'admin el veu per compartir-lo                                                                                                                                                                                                                                                                                                  |
| `e2e/osmPush.spec.ts`      | Push d'OSM amb un job: progrés i barra visibles, accions desactivades mentre dura i represa del seguiment en recarregar (amb els dos motors)                                                                                                                                                                                                                                                                                                |
| `e2e/a11y.spec.ts`         | `axe` (WCAG 2.1 A i AA) sobre el mapa amb l'ADF, la fitxa d'un hidrant, el formulari d'incidència, Seguiment, Usuaris, les llistes d'Informes, els Ajustos, el panell de monitoratge, l'Ajuda i el diàleg del manual (als dos motors)                                                                                                                                                                                                       |

El segon recorregut de monitoratge dispara un error de JavaScript real dins
d'un `setTimeout`, amb una ruta única per execució i projecte, i recorre la cadena sencera:
`POST /api/client-errors` (204 amb `x-request-id`), desat a `monitoring_issues`
amb origen `client`, ocurrència amb la pila i el `requestId`, i el panell amb
l'etiqueta «Navegador», la referència i la pila. Com que el `throw` viu en un
`page.evaluate`, el marc no és del bundle i el test de dev no passa pels source
maps; la traducció amb mapes es cobreix a `sourceMaps.test.ts`, i el desat de
la pila a `clientErrorIssues.test.ts`. Provar-la de punta a punta demanaria un
component de test dins del bundle i queda fora d'abast.

El tercer recorregut de monitoratge envia tres casos de Leaflet a
`POST /api/map-engine` des de l'origen de l'app, comprova els 204, llegeix
`leaflet` de l'overview i obre el resum per veure el bloc «Motors de mapa» amb
el total incrementat. A l'entorn de test el tick de 60 s està aturat, així que
el camí és provable perquè l'overview aboca el buffer pendent abans de llegir i
el tancament de l'aplicació també l'aboca (`plugins/metrics.ts`); la prova no
pot fixar el total exacte (altres proves i càrregues de pàgina també hi sumen) i
compara amb `>=`.

Els specs no fixen el motor: el reben del projecte (`metadata.engine`) i fan
servir `mapLocator`. El panell també és una fixture: `aside` a escriptori i
`[data-bottom-sheet]` a mòbil.

| Projecte            | Què prova                                                                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chromium`          | Leaflet a 1440×900; tots els recorreguts, amb arrencada ràpida i estable al CI                                                                       |
| `chromium-maplibre` | Els recorreguts crítics amb el motor per defecte (WebGL2): sessió/mapa/ADF, alta d'incidència, monitoratge, permisos, accessibilitat i el push d'OSM |
| `mobile-chrome`     | Pixel 7 amb `hasTouch` i `isMobile`: pestanyes, bottomsheet, node profund, push d'OSM i sessió                                                       |

Si en el projecte MapLibre el navegador no té WebGL2, `resolveEngine` cau a
Leaflet i l'asserció del canvas falla: el test no pot donar per bo el motor de
recanvi. El CI té un job `e2e` separat, amb `trace`, captura i vídeo només en
fallada i un `globalTimeout` de 3 minuts. El check es diu `Navegador
(Playwright)` i és el que s'ha de marcar obligatori a `main`.

### Accessibilitat (`axe` i lint)

`e2e/a11y.spec.ts` passa `@axe-core/playwright` sobre les pantalles que
l'usuari fa servir de debò: el mapa amb la pestanya ADF, la fitxa d'un hidrant,
el formulari d'una incidència (fins al toast de desar), Seguiment, Usuaris, les llistes d'Informes (amb
les dues seccions obertes), els Ajustos, el panell de monitoratge (amb Errors,
Accessos i Resum oberts), l'Ajuda i el diàleg del manual. Només s'apliquen les regles
WCAG 2.1 A i AA; qualsevol `violation` fa fallar el test amb la regla,
l'impacte i el selector. Corre als dos projectes d'escriptori. El bottomsheet,
que a escriptori no existeix, es mira al projecte de mòbil
(`e2e/mobile.spec.ts`): el full obert amb la pestanya ADF i amb la fitxa d'un
hidrant. L'escaneig viu a `e2e/fixtures/a11y.ts` i el fan servir les dues
suites.

Els errors de camp es proven als formularis que els tenen: `PasswordChangeForm`
(contrasenya curta i les dues noves diferents), `UserDraftForm` (número de tres
xifres), `NovaIncidenciaForm` (títol buit) i `AdfDraftForm` (nom buit). A `e2e/a11y.spec.ts` hi ha
l'enviament buit del formulari d'ADF i el canvi de contrasenya amb les dues
noves diferents, en un navegador de debò: miren `aria-invalid`, el
`aria-describedby` (amb el text d'ajut davant de l'error) i que el focus ha
anat al camp. El test mira `aria-invalid`, el
`aria-describedby` que apunta al missatge i que el focus ha anat al camp.

Els avisos que canvien sols també es proven: el toast de desar una incidència
ha d'arribar amb `role="alert"`, i el progrés del push d'OSM porta el text amb
`role="status"` i la barra amb `role="progressbar"`. Els errors escrits a la
pantalla (formularis i avisos de sincronització) porten `role="alert"`.

El que `axe` no veu no es dona per fet. L'ordre de tabulació, el focus que torna
a qui el tenia en tancar un diàleg (`front/src/hooks/useFocusTrap.ts`) i el
contrast sobre l'ortofoto es revisen a mà amb teclat abans de tancar un canvi de
UI. El lint també ho mira: `front/eslint.config.mjs` activa
`eslint-plugin-jsx-a11y` (recommended) per a tot el que es pot detectar al JSX.

### Build de producció i service worker

El service worker només existeix a `dist/`, així que aquestes proves van amb un
config a part: construeixen el front i el serveixen amb `vite preview`.

```bash
npm run test:e2e:prod
```

| Peça     | Valor                                                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | `vite build` servit a `127.0.0.1:3107` amb `vite preview` i el proxy `/api`                                                                  |
| Backend  | El mateix de la suite ràpida (`127.0.0.1:3105`, BD `.e2e/`, tercers interceptats)                                                            |
| Proves   | Precache > 10 entrades; recàrrega offline amb l'app shell i les dades de l'ADF; logout que esborra les cachés `api-*` i conserva el precache |

El test de logout observa les crides reals a `caches.delete`: després del
tancament, l'app pot recrear `api-*` amb respostes anònimes, però les de la
sessió s'han d'haver esborrat. No es prova el banner d'actualització (caldria
publicar un segon build durant la prova) ni cap dispositiu físic.

Els tests i `playwright.config.ts` també passen pel compilador (`npm run
typecheck:e2e`, inclòs a `npm run typecheck`) i per ESLint (`npm run lint`).

**Què no cobreix, a propòsit:** l'actualització del service worker amb un segon
build, un telèfon físic (l'emulació no prova el sol, els guants ni el teclat
real) i qualsevol escriptura a OSM, Telegram o MQTT. La lògica pura i els
formularis es continuen provant amb Vitest; Playwright només creua capes. Les
decisions són a l'ADR 0023, l'ADR 0028 i l'ADR 0029 (repositori privat de documentació).

## Convencions per afegir tests

- Fitxer a `back/tests/<àrea>.test.ts`; helpers a `back/tests/helpers/`.
- `resetWorld()` al `beforeEach` (reset i seed en una sola transacció).
- Login al `beforeAll` amb els IDs estables; no repetir logins a cada test.
- Cap crida de xarxa, cap `sleep` i cap dependència de l'ordre dels fitxers.
- Afirma estat HTTP **i** l'estat a la BD quan el test tracta una transició.
- Si una funcionalitat necessita un servei extern, mockeja'l a la frontera del
  mòdul i comprova que se l'ha cridat (o no) amb els arguments esperats.

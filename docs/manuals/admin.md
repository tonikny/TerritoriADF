# Manual de l'administrador

Aquest manual és tot el que necessites per fer servir TerritoriADF com a administrador. Inclou el treball de camp, la gestió d'una ADF i, a més, la gestió de totes les ADFs, la publicació a OpenStreetMap i el monitoratge. No cal que llegeixis cap altre manual.

**Què pots fer**

- Tot el del treball de camp: veure el mapa, crear i editar hidrants, canviar estats, reportar i seguir incidències i compartir la teva posició.
- Esborrar hidrants, exportar llistes a PDF i triar la visibilitat de les incidències.
- Gestionar els usuaris de qualsevol ADF i nomenar administradors.
- Configurar el bot de Telegram de cada ADF.
- Decidir si cada ADF comparteix el seguiment amb les altres.
- Crear, editar, recalcular límits i esborrar ADFs.
- Sincronitzar amb OpenStreetMap (baixar i pujar canvis, resoldre conflictes).
- Veure el monitoratge (errors, accessos, resum del servei).
- Fer servir «Veure com» per comprovar què veu cada rol.

---

## 1. El primer dia

1. Rebràs un **enllaç d'accés** i el teu **nom d'usuari**.
2. Obre l'enllaç al navegador. És d'un sol ús i caduca.
3. Tria una **contrasenya** (mínim el que demani la pantalla) i desa-la.
4. Instal·la l'app al mòbil (vegeu la secció 23).
5. Entra a la pestanya **ADF** i tria la teva ADF a la llista desplegable.
6. Baixa el mapa: **ADF → Mapa offline → Descarregar mapa**.

---

## 2. Entrar i sortir

1. Obre l'adreça de la instància al navegador (o l'app instal·lada).
2. Ves a la pestanya **Usuaris**.
3. Escriu l'**usuari** i la **contrasenya** i prem **Inicia sessió**.

L'usuari té aquesta forma: **número d'ADF + barra + tres xifres**, per exemple `278/001`, o `278/GI/001` si és del Grup d'Intervenció. L'administrador pot tenir un nom propi si es va crear així.

Per sortir, prem **Tanca sessió** a la mateixa pestanya. Fes-ho sempre en un equip compartit.

Sense sessió iniciada el mapa es veu, però no pots editar res ni veure dades privades.

---

## 3. El panell i les pestanyes

- **Ordinador:** el mapa ocupa l'esquerra i el panell la dreta. Els botons de les pestanyes són a dalt del panell.
- **Mòbil:** el panell és una fulla a baix. Toca la barra per obrir-la i veuràs les pestanyes a baix de tot.

Pestanyes: **ADF**, **Seguiment**, **Informes**, **Usuaris**, **Ajustos**, **Ajuda**.

Quan obres un hidrant o una incidència, el contingut del panell canvia per la seva fitxa. El botó **Tancar** (X) de dalt la tanca.

---

## 4. El mapa

- **Zoom:** botons `+` i `−`, o els dits (pinça) al mòbil.
- **Moure't:** arrossega el mapa.
- **Capes** (icona de capes, a dalt a la dreta): mapa base (OpenStreetMap, OpenTopoMap, Raster IGN, Ortoimagen IGN), superposicions tècniques (risc d'incendi, perill, probabilitat d'ignició, biomassa), i què es veu (hidrants, incidències, posicions). Amb el motor MapLibre també hi ha **Relleu 3D** i el seu botó **x2**.
- **Botó de posició** (icona de fletxa): activa o desactiva el seguiment de la teva posició al mapa.
- **Pantalla completa:** amplia el mapa a tota la pantalla.
- **Escala i zoom** es mostren a baix a l'esquerra.

---

## 5. Colors dels hidrants (llegenda)

| Icona          | Vol dir                                  |
| -------------- | ---------------------------------------- |
| Verd           | Operatiu i revisat aquest any            |
| Verd apagat    | Operatiu, però no revisat aquest any     |
| Vermell        | Fora de servei i revisat aquest any      |
| Vermell apagat | Fora de servei, sense revisió aquest any |
| Negre          | No hi ha data de revisió coneguda        |

A la pestanya **Ajuda** tens la llegenda en un acordió i pots obrir els manuals de l'administrador, dels coordinadors, dels voluntaris i del públic sense sortir de l'app.

---

## 6. Consultar un hidrant

1. Toca la icona d'un hidrant al mapa.
2. S'obre la seva fitxa amb estat, data de revisió, tipus, posició, acoblaments, pressió, diàmetres, carrer i número, barri i observacions.
3. Si el hidrant té fotos, surten a la fitxa.

A baix de la fitxa:

- **Compartir ubicació:** copia un enllaç al porta-retalls amb el hidrant obert.
- **Mostra ruta:** dibuixa la ruta des de la teva posició. Cal el GPS activat.
- **Obrir en navegador GPS:** obre Google Maps o Apple Maps amb el punt.

---

## 7. Canviar l'estat d'un hidrant en un toc

1. Obre el hidrant al mapa.
2. Prem **✅ Operatiu (Avui)** o **❌ Fora de servei (Avui)**.

Això desa l'estat i posa la data de revisió d'avui.

---

## 8. Editar un hidrant

1. Obre el hidrant i prem **Editar** (icona del llapis).
2. Canvia el que calgui:
   - **Estat:** Operatiu / Fora de servei.
   - **Data revisió:** el dia que l'has revisat.
   - **Tipus:** Columna o Subterrani.
   - **Posició:** Calçada, Vorera o Verd.
   - **Acoblaments:** 1, 2, 3 o 4.
   - **Pressió (bar).**
   - **Diàmetres (mm):** un per cada acoblament (45, 70 o 100).
   - **Carrer**, **Núm**, **Barri/Urbanització**.
   - **Observacions:** informació de servei; no es publica a OpenStreetMap i la veu qualsevol ADF amb sessió.
3. Si el punt és mal situat, **arrossega el marcador**. Hi ha un límit de distància per seguretat.
4. Prem **Guardar**.

Si tanques amb canvis sense desar, l'app t'avisa abans de perdre'ls.

---

## 9. Crear un hidrant nou

1. Ves al punt exacte on és el hidrant.
2. Fes un **clic dret** (ordinador) o una **pulsació llarga** (mòbil) sobre el mapa.
3. Tria **Nou Hidrant**.
4. Emplena els camps de la secció 8.
5. Desa.

El punt ha de ser dins del límit de l'ADF. El hidrant nou queda **pendent de pujar a OpenStreetMap**.

---

## 10. Esborrar un hidrant

Només si el hidrant **no existeix**. Si existeix però no funciona, marca'l **Fora de servei**.

1. Obre el hidrant al mapa.
2. Prem **Editar** i després **Esborrar hidrant**.
3. Confirma.

L'esborrat queda pendent de publicar a OpenStreetMap.

---

## 11. Reportar una incidència

1. Fes **clic dret** o **pulsació llarga** al punt.
2. Tria **Incidència**.
3. Emplena **Títol**, **Tipus**, **Prioritat**, **Precisió** i **Observacions inicials**.
4. Prem **Reportar Incidència**.

### Visibilitat

- **🔒 Només la pròpia ADF:** el cas normal.
- **👥 Totes les ADFs:** per a coses que afecten més d'una ADF.
- **🌍 Pública:** qualsevol que obri el mapa sense sessió la pot veure.

Pensa-ho abans de fer una cosa pública: un cop publicada, qualsevol la pot veure.

### Fer el seguiment

1. Obre la incidència al mapa o des de **Informes → Incidències**.
2. Prem **Editar**.
3. Canvia **Estat**, **Prioritat**, **Tipus** o **Precisió**.
4. Afegeix un **Comentari** si cal.
5. **Guardar**.

Cada canvi queda a l'historial amb data i autor.

---

## 12. Buscar i exportar (Informes)

La pestanya **Informes** té dues llistes plegables: **Hidrants** i **Incidències**.

- A **Hidrants** pots escriure a **Cerca per carrer/barri...** i filtrar per estat.
- A **Incidències** pots filtrar per estat i per prioritat.
- Toca una fila per obrir l'element al mapa.
- El botó **PDF** exporta la llista filtrada amb el nom de l'ADF, el filtre, el total i les files.

---

## 13. El teu seguiment (OwnTracks)

1. Ves a **Seguiment**.
2. Instal·la **OwnTracks** (Google Play o App Store) i dona-li **localització precisa** i exempció de l'estalvi de bateria.
3. Prem **Activar** per generar les credencials.
4. Prem **Carregar configuració** o **Baixar credencials** (`.otrc`). El fitxer porta credencials: no el comparteixis.
5. Deixa OwnTracks oberta; pot funcionar en segon pla.

El navegador no pot mantenir el seguiment en segon pla. El botó de posició de l'app només et posa al mapa a tu.

A **Seguiment → Usuaris connectats** veus qui comparteix posició en aquell moment.

---

## 14. Compartir el seguiment d'una ADF

Cada ADF decideix si comparteix les seves posicions. Com a administrador pots canviar-ho a qualsevol ADF:

1. Ves a **Seguiment**.
2. A la secció **Seguiment compartit**, activa o desactiva el commutador de l'ADF.

Mentre estigui activat, les altres ADFs veuen les vostres posicions (capa **Posicions OwnTracks**) i vosaltres veieu les de les ADFs que també comparteixen.

A **ADF**, el resum mostra **Seguiment compartit: Sí / No**.

---

## 15. Gestionar ADFs

Ves a **ADF**.

### Crear una ADF

1. Prem **+ Nova**.
2. Emplena:
   - **Número d'ADF:** enter de l'1 al 999.
   - **Nom:** per exemple «ADF 278 Els Hostalets de Pierola».
   - **Relacions OSM:** les relacions d'OpenStreetMap que formen el terme, separades per comes (per exemple `R345695, R345699`).
3. Prem **Crear**.

En desar, l'app calcula els **límits territorials** a partir de les relacions i els desa. Si el càlcul falla, surt un avís i pots reintentar-lo amb **Recalcular límits**.

### Editar, recalcular i esborrar

- **Icona del llapis:** canvia el nom i les relacions OSM. Si canvies les relacions, els límits es recalculen sols.
- **Recalcular límits:** torna a baixar les fronteres d'OSM. Fes-ho si algú ha millorat les relacions.
- **Icona de la paperera:** esborra l'ADF. **Demana confirmació i no es pot desfer.** Comprova abans quins usuaris i hidrants hi ha.

### Qui veu què

- Tothom veu la llista d'ADFs i pot canviar d'ADF activa.
- Les **relacions OSM** del resum només les veuen els administradors.
- El **seguiment compartit** el veuen coordinadors i administradors.

---

## 16. Usuaris de qualsevol ADF

A **Usuaris → Gestió d'usuaris** veus tots els usuaris agrupats per ADF, amb els que no tenen ADF al grup «Sense ADF».

- Pots fer el mateix que un coordinador (alta, rol, enllaç d'accés, esborrar, contrasenya) **a qualsevol ADF**.
- Els rols que pots assignar són els tres: **admin, coordinador, voluntari**.
- En crear un usuari, la finestra mostra el grup d'ADF on l'estàs creant.

Compte: nomenar un administrador dona accés total, inclosa la publicació a OSM i el monitoratge. Fes-ho només quan calgui.

### Donar d'alta un usuari

1. Obre el grup de l'ADF.
2. Prem **Nou**.
3. Emplena **Número**, **Grup d'Intervenció (GI)** i **Rol**.
4. Prem **Crear**.

Es genera **un enllaç d'accés** d'un sol ús que caduca. Copia'l i envia'l: és l'única vegada que el veuràs. La persona hi tria la contrasenya.

### Enllaç nou, edició i esborrat

- **Icona de la clau:** genera un enllaç nou i invalida l'anterior.
- **Icona del llapis:** canvia número, GI o rol. A la teva pròpia fila surt **Canviar contrasenya**.
- **Icona de la paperera:** esborra l'usuari, el seu registre d'accessos i la seva activitat al monitoratge. No es pot desfer.

### «Veure com»

A la targeta de dalt de **Usuaris** tens el selector **Veure com**. Serveix per comprovar què veuria un coordinador o un voluntari, sense canviar el teu usuari.

- Escull un rol i l'app amaga el que aquell rol no pot fer.
- Torna a **Administrador** per recuperar els teus permisos.
- Els canvis que facis mentre «veus com» queden registrats amb qui ets de debò i amb el rol simulat (queda a l'auditoria).

---

## 17. Telegram de cada ADF

Ves a **Ajustos → Notificacions de Telegram**. L'assistent té quatre passos.

1. **Crea el grup de l'ADF a Telegram** i afegeix-hi la gent. Has de ser administrador del grup per afegir-hi el bot.
2. **Crea el bot:** a Telegram, **@BotFather** → **/newbot**. Et dona un **token**.
3. **Enganxa el token** a l'app i prem **Validar bot**. Es guarda xifrat.
4. **Vincula el grup:** prem **Vincular grup de Telegram** i tria el grup. El codi és d'un sol ús i caduca als 15 minuts.

Si treuen el bot del grup, el pas 4 torna a aparèixer per tornar-lo a vincular.

---

## 18. OpenStreetMap

Els hidrants viuen a OpenStreetMap. L'app els baixa i hi publica els canvis. Obre **ADF** i, a baix, la secció **Sincronització amb OSM**.

### Baixar canvis d'OSM

1. Prem el botó **OSM** de la capçalera.
2. L'app consulta OSM i compara amb les dades locals:
   - Els hidrants sincronitzats s'actualitzen si OSM és més nou.
   - Els canvis locals pendents **no es toquen**; si OSM també ha canviat, passen a **conflicte**.
   - Els hidrants que ja no són a OSM es marquen **MISSING_IN_OSM**; no s'esborren.

Fes-ho abans de publicar, per treballar amb les dades més recents.

### Revisar els pendents

El panell agrupa els hidrants per estat:

| Estat            | Vol dir                                         |
| ---------------- | ----------------------------------------------- |
| `PENDING_CREATE` | Hidrant nou local, per crear a OSM              |
| `PENDING_UPDATE` | Hidrant editat localment, per actualitzar a OSM |
| `PENDING_DELETE` | Hidrant marcat per esborrar                     |
| `CONFLICT`       | OSM i l'app han canviat el mateix hidrant       |
| `ERROR`          | Una operació anterior va fallar                 |
| `REVIEW`         | Les dades tenen avisos de validació             |
| `MISSING_IN_OSM` | Ja no és a OSM; es conserva fins que l'esborris |

Pots seleccionar hidrants individuals o tots els d'una secció. Cada hidrant té les accions que toquen segons l'estat: **Pujar a OSM**, **Confirmar esborrat a OSM**, **Aplicar versió d'OSM**, **Revertir als valors d'OSM**, **Esborrar de la BD**, **Reintentar pujada** o **Pujar (ignorar avisos)**.

- **Revertir als valors d'OSM** llença el canvi local i torna a l'estat d'OSM.
- **Esborrar de la BD** treu de la base de dades un hidrant que encara no s'havia publicat.

### Publicar

1. Selecciona els hidrants amb la casella.
2. A la barra que apareix, prem **Pujar (N)**. Per llençar els canvis, prem **Descartar (N)**.
3. L'app valida i puja els canvis en un sol conjunt de canvis (changeset).
4. Els hidrants publicats queden **SYNCED**.

Si la validació troba problemes, els hidrants queden en **REVIEW**: revisa les dades, corregeix i torna a provar.

### Conflictes

Un conflicte vol dir que algú ha canviat el mateix hidrant a OSM després de la teva edició. Tria entre quedar-te la versió d'OSM (**Aplicar versió d'OSM**) o llençar el canvi local (**Revertir als valors d'OSM**). Decideix quina informació és la bona.

---

## 19. Monitoratge

Ves a **Ajustos**. A baix hi ha les tres seccions de monitoratge, que només veu l'administrador: **Errors**, **Accessos** i **Resum**.

### Errors

Els errors del servidor i del navegador, agrupats per tipus. Cada grup diu quantes vegades ha passat, quan va ser l'última i quina petició el va provocar.

- **Veure:** mostra el detall i la referència de la petició (`ref. …`), útil per buscar al registre del servidor.
- **Resoldre:** el marca com a resolt. Si torna a passar, es reobre sol.
- **Ignorar:** el deixa fora de la llista i del resum; si passa, el panell diu quantes vegades ha passat des de llavors.

No esborris errors ni els resolguis sense mirar-los: són el senyal de què va malament.

### Accessos

Qui ha entrat, quan i amb quin resultat (correcte, fallit o bloquejat). Mai surt la contrasenya. Serveix per detectar intents d'entrada estranys. Les dades es guarden un temps limitat i després s'esborren o s'anonimitzen soles.

### Resum

El pols del servei: peticions, errors, latència, usuaris actius, estat d'OSM, MQTT, mida de la base de dades, motor de mapa més usat i l'últim registre automàtic. Si alguna cosa surt en vermell, mira primer la secció d'errors.

Les alertes greus arriben també per Telegram al bot d'administració.

---

## 20. Què passa amb els canvis i OpenStreetMap

- Quan crees, edites o esborres un hidrant, el canvi queda a l'app marcada com a pendent.
- L'administrador revisa els pendents i els publica a OSM (secció 18).
- Si hi ha un conflicte, el resol (secció 18).

---

## 21. Avisos

Cada ADF amb Telegram connectat rep al seu grup els avisos d'incidències i de canvis d'hidrants. Els envia el servidor.

---

## 22. Límits de l'app (i on es fa la resta)

- L'app **no** serveix per administrar el servidor (contenidors, còpies de seguretat, certificats, xarxa). Això es fa des del servidor i no forma part d'aquest manual.
- No hi ha escriptura sense connexió. Al camp es llegeix; per escriure cal xarxa.
- El seguiment continu en segon pla depèn d'OwnTracks, no del navegador.
- Les dades esborrades d'usuari o d'ADF no es poden recuperar des de l'app. Les còpies de seguretat són una operació del servidor.

---

## 23. Instal·lar-ho al mòbil (recomanat)

- **Android amb Chrome:** avís «Instal·la» o menú (⋮) → **Instal·la l'aplicació**.
- **Android amb Firefox:** menú (⋮) → **Instal·la**.
- **iPhone:** **Compartir** → **Afegeix a la pantalla d'inici**.

Després, a **ADF → Mapa offline**, prem **Descarregar mapa**.

Sense connexió l'app és **només de lectura**: es veuen hidrants, incidències i el mapa ja visitat, però no es desen canvis.

---

## 24. Casos pràctics

### Una ADF nova

1. Crea l'ADF amb el número, el nom i les relacions OSM.
2. Comprova que els límits s'han calculat (superfície al resum).
3. Baixa els hidrants d'OSM (**ADF → botó OSM**).
4. Crea el primer coordinador a **Usuaris** i envia-li l'enllaç d'accés.
5. El coordinador configura el bot de Telegram i dona d'alta la resta de gent.

### Un hidrant està mal situat a OSM

1. Corregeix-lo a l'app (mou el marcador i desa).
2. Prem el botó **OSM** per comprovar que no hi ha conflicte.
3. Puja'l amb **Pujar a OSM**.

### Algú ha canviat dades a OSM que no quadren

1. Prem el botó **OSM** per portar la versió publicada.
2. Revisa el hidrant i corregeix el que calgui a l'app.
3. Torna a pujar.

### Cal saber què veu un voluntari

**Usuaris → Veure com → Voluntari**. Comprova que no li surten accions que no pot fer i torna a **Administrador**.

---

## 25. Problemes habituals de l'administrador

| Situació                                      | Solució                                                                                                                |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| «Usuari o contrasenya incorrectes»            | Comprova majúscules i el número. Si cal, genera un enllaç nou des de la seva fila.                                     |
| Els límits d'una ADF no es calculen           | Comprova que les relacions OSM existeixen i són les correctes; després **Recalcular límits**.                          |
| No puc pujar un hidrant a OSM                 | Mira l'estat: si és **REVIEW**, corregeix les dades; si és **CONFLICT**, resol la diferència primer.                   |
| Un hidrant surt com a `MISSING_IN_OSM`        | Algú l'ha esborrat a OSM. Decideix si el tornes a crear o el descartes.                                                |
| Un usuari no pot entrar i l'enllaç ha caducat | Genera un enllaç nou des de la seva fila.                                                                              |
| El panell de monitoratge no carrega           | Torna-ho a provar; si persisteix, mira la salut del servei al servidor.                                                |
| Cal esborrar una ADF                          | Comprova abans quins usuaris i hidrants hi ha. L'esborrat no es pot desfer.                                            |
| Els avisos de Telegram no arriben             | Comprova el bot a **Ajustos → Notificacions de Telegram** i que el bot és al grup. Si l'han tret, torna a vincular-lo. |
| Un voluntari no veu els hidrants              | Comprova que ha triat l'ADF correcta i que té sessió. Si l'ADF és nova, baixa'n els hidrants d'OSM.                    |

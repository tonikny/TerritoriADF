# Manual del voluntari

Aquest manual és tot el que necessites per fer servir TerritoriADF com a voluntari. No cal que en llegeixis cap altre: aquí hi ha les coses bàsiques i tot el que pots fer.

TerritoriADF és una aplicació web (també funciona com una app al mòbil) que reuneix el mapa d'hidrants de la teva ADF, les incidències del territori i el seguiment de les unitats.

**Què pots fer**

- Veure el mapa de la teva ADF amb tots els hidrants i les incidències.
- Crear hidrants nous i editar els que hi ha.
- Canviar l'estat d'un hidrant en un toc («Operatiu avui» / «Fora de servei avui»).
- Reportar incidències i seguir-les.
- Activar el teu seguiment i aparèixer al mapa de la teva ADF.
- Fer servir el mapa sense connexió, si l'has baixat abans.

---

## 1. El primer dia

1. Qui gestiona la teva ADF et donarà un **enllaç d'accés** i el teu **nom d'usuari**.
2. Obre l'enllaç al navegador. És d'un sol ús i caduca; si ja no funciona, demana'n un altre.
3. Tria una **contrasenya** (mínim el que demani la pantalla) i desa-la.
4. Instal·la l'app al mòbil (vegeu la secció 15).
5. Entra a la pestanya **ADF** i tria la teva ADF a la llista desplegable.
6. Baixa el mapa: **ADF → Mapa offline → Descarregar mapa**.

A partir d'aquí ja pots treballar.

---

## 2. Entrar i sortir

1. Obre l'adreça de la instància al navegador (o l'app instal·lada).
2. Ves a la pestanya **Usuaris**.
3. Escriu l'**usuari** i la **contrasenya** i prem **Inicia sessió**.

L'usuari té aquesta forma: **número d'ADF + barra + tres xifres**. Per exemple, un voluntari de l'ADF 278 seria `278/012`. Si ets del Grup d'Intervenció (GI), porta `GI` al mig: `278/GI/012`.

Per sortir, prem **Tanca sessió** a la mateixa pestanya. Fes-ho sempre en un telèfon o ordinador compartit: les dades de l'ADF queden a la memòria del navegador fins que tanques la sessió.

Sense sessió iniciada el mapa es veu, però no pots editar res ni veure dades privades.

Si necessites canviar la contrasenya, demana-ho a qui gestiona la teva ADF: des de la teva sessió no hi ha el formulari de canvi.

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
- **Botó de posició** (icona de fletxa): activa o desactiva el seguiment de la teva posició al mapa. Cal per calcular rutes i per compartir la posició des de la mateixa app.
- **Pantalla completa:** amplia el mapa a tota la pantalla. Es torna a prémer per sortir.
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

A la pestanya **Ajuda** tens la llegenda en un acordió i pots obrir els manuals del voluntari i del públic sense sortir de l'app.

---

## 6. Consultar un hidrant

1. Toca la icona d'un hidrant al mapa.
2. S'obre la seva fitxa al panell amb les dades: estat, data de revisió, tipus, posició, acoblaments, pressió, diàmetres, carrer i número, barri i observacions.
3. Si el hidrant té fotos, surten a la fitxa.

A baix de la fitxa tens tres botons:

- **Compartir ubicació:** copia un enllaç al porta-retalls. Qui el rebi obrirà el mapa amb aquest hidrant obert.
- **Mostra ruta:** dibuixa la ruta des de la teva posició fins al hidrant. Cal que tinguis el GPS activat; si no, surt l'avís «Cal activar el seguiment GPS per veure la ruta».
- **Obrir en navegador GPS:** obre Google Maps o Apple Maps amb el punt, per si has de conduir-hi.

---

## 7. Canviar l'estat d'un hidrant en un toc (el més habitual)

Quan arribes a un hidrant i el revises:

1. Obre'l al mapa.
2. Prem **✅ Operatiu (Avui)** o **❌ Fora de servei (Avui)**.

Això desa l'estat i posa la data de revisió d'avui. És la manera més ràpida de fer la revisió anual.

Si necessites escriure més coses (pressió, observacions, moure el punt), fes servir l'edició completa (secció 8).

---

## 8. Editar un hidrant

1. Obre el hidrant i prem **Editar** (icona del llapis) a dalt de la fitxa.
2. Canvia el que calgui. Camps que veuràs:
   - **Estat:** Operatiu / Fora de servei.
   - **Data revisió:** el dia que l'has revisat.
   - **Tipus:** Columna o Subterrani.
   - **Posició:** Calçada, Vorera o Verd.
   - **Acoblaments:** 1, 2, 3 o 4.
   - **Pressió (bar):** el número que marca el manòmetre.
   - **Diàmetres (mm):** un per cada acoblament (45, 70 o 100).
   - **Carrer**, **Núm**, **Barri/Urbanització**.
   - **Observacions:** el que has de recordar (clau, accés, porta tancada…). Aquesta informació no es publica a OpenStreetMap; la veu qualsevol ADF amb sessió.
3. Si el punt és mal situat, **arrossega el marcador** al lloc correcte. Hi ha un límit de distància per seguretat; si el mous massa, no deixa desar.
4. Prem **Guardar**.

Si tanques amb canvis sense desar, l'app t'avisa abans de perdre'ls.

---

## 9. Crear un hidrant nou

1. Ves al punt exacte on és el hidrant.
2. Fes un **clic dret** (ordinador) o una **pulsació llarga** (mòbil) sobre el mapa.
3. Tria **Nou Hidrant**.
4. Emplena els camps de la secció 8. L'estat i la data de revisió es posen en crear-lo.
5. Desa.

**Important**

- Només pots crear dins del límit de la teva ADF. Si el punt és fora, surt «Coordenades fora del límit de l'ADF».
- El hidrant nou queda com a **pendent de pujar a OpenStreetMap**. No has de fer res: més endavant es publicarà.
- No esborris ni tornis a crear un hidrant per corregir-lo: edita'l.

---

## 10. Reportar una incidència

1. Fes **clic dret** o **pulsació llarga** al punt de la incidència.
2. Tria **Incidència**.
3. Emplena:
   - **Títol:** curt i clar. Exemple: «Fum a prop de Can Gall».
   - **Tipus:** incidència genèrica, foc de vegetació, columna de fum o accident de trànsit.
   - **Prioritat:** baixa (no urgent), mitjana (cal atenció), alta (urgent, perillós).
   - **Precisió de l'ubicació:** exacta, àrea, municipi o desconeguda.
   - **Observacions inicials:** tot el que ajudi.
4. Prem **Reportar Incidència**.

La incidència surt al mapa de seguida i, si la teva ADF té Telegram, arriba un avís al grup.

**Visibilitat:** com a voluntari sempre es crea com a **🔒 Només la pròpia ADF**. Si necessites que la vegi més gent, posa't en contacte amb qui gestiona la teva ADF.

### Fer el seguiment d'una incidència

1. Obre la incidència al mapa (o des de **Informes → Incidències**).
2. Prem **Editar**.
3. Canvia **Estat** (Obert, En progrés, Resolt, Tancat), **Prioritat**, **Tipus** o **Precisió**.
4. Afegeix un **Comentari** si cal explicar què ha passat.
5. **Guardar**.

Cada canvi queda a l'historial de la incidència, amb data i autor. No s'esborra res: es va construint el relat.

El camp de visibilitat surt en gris: les teves incidències es queden a la teva ADF.

---

## 11. Buscar a les llistes (Informes)

La pestanya **Informes** té dues llistes plegables: **Hidrants** i **Incidències**.

- A **Hidrants** pots escriure a **Cerca per carrer/barri...** i filtrar per estat.
- A **Incidències** pots filtrar per estat i per prioritat.
- Toca qualsevol fila per obrir aquell hidrant o aquella incidència al mapa.

---

## 12. El teu seguiment (OwnTracks)

Serveix perquè la teva ADF et vegi al mapa mentre estàs treballant. No és obligatori.

1. Ves a **Seguiment**.
2. **Pas 1:** instal·la **OwnTracks** des de Google Play (Android) o l'App Store (iPhone).
3. Dona-li permís de **localització precisa** i **desactiva l'estalvi de bateria** per a OwnTracks, o el telèfon la aturarà.
4. **Pas 2:** prem **Activar**. L'app genera les teves credencials.
5. **Pas 3:** prem **Carregar configuració** per obrir OwnTracks ja configurada, o **Baixar credencials** per obtenir el fitxer `.otrc` i importar-lo a OwnTracks.
   - Per carregar la configuració des del navegador cal tenir activat **«Permet configuració externa»** a OwnTracks (Ajustos → Avançat).
   - El fitxer `.otrc` porta les teves credencials: no el comparteixis.
6. **Pas 4:** obre OwnTracks i deixa-la oberta. Pot funcionar en segon pla amb la pantalla bloquejada. Si la tanques («Sortir» al menú), deixes de compartir la posició.

Consells

- El navegador **no pot** mantenir el seguiment en segon pla. Per això cal OwnTracks.
- El botó de posició de l'app només et posa al mapa a tu; no et comparteix amb ningú.
- A **Seguiment → Usuaris connectats** veus qui comparteix posició en aquell moment dins de la teva ADF. Toca'n un per centrar el mapa.

Si canvies de mòbil o les credencials fallen: **Seguiment → Tornar a configurar l'app**. Si la configuració no es pot desxifrar, prem **Tornar a activar** per generar-ne de noves.

---

## 13. Què passa amb els canvis i OpenStreetMap

- Quan crees o edites un hidrant, el canvi queda a l'app marcada com a pendent.
- Els canvis es publiquen a OpenStreetMap en una revisió posterior. Si hi ha un conflicte (algú altre ha canviat el mateix hidrant a OSM), es resol en aquella revisió.
- No cal que facis res més. Si el teu canvi triga a sortir a OSM, és normal.

---

## 14. Avisos

Si la teva ADF té Telegram connectat, els avisos d'incidències i de canvis d'hidrants arriben al grup de l'ADF. No cal fer res a l'app: els envia el servidor.

---

## 15. Instal·lar-ho al mòbil (recomanat)

Al camp sovint no hi ha cobertura. Instal·lar l'app i baixar el mapa de la teva ADF et deixa consultar les dades sense xarxa.

- **Android amb Chrome:** en obrir el lloc surt un avís «Instal·la». Si no surt: menú (⋮) → **Instal·la l'aplicació**.
- **Android amb Firefox:** menú (⋮) → **Instal·la**.
- **iPhone:** botó **Compartir** → **Afegeix a la pantalla d'inici**.

Després, a **ADF → Mapa offline**, prem **Descarregar mapa**. La descàrrega pot trigar uns minuts i ocupa uns quants MB (la mateixa secció diu quants).

Sense connexió l'app és **només de lectura**: pots veure hidrants, incidències i el mapa ja visitat, però no desar canvis. El mapa surt gris a les zones que no havies visitat mai amb xarxa.

---

## 16. Problemes habituals del voluntari

| Situació                                           | Solució                                                                                               |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| «Usuari o contrasenya incorrectes»                 | Comprova majúscules i el número. Si no te'n recordes, demana un enllaç d'accés nou.                   |
| El mapa surt gris                                  | Comprova la connexió. Si ets al camp, només es veu el que havies visitat o baixat abans.              |
| «Només pots crear… a la teva ADF»                  | Has tocat fora del límit de la teva ADF o estàs veient una altra ADF. Canvia d'ADF a la pestanya ADF. |
| «Coordenades fora del límit de l'ADF»              | El punt és fora de la frontera. Mou-te cap a dins i torna-ho a provar.                                |
| La posició no es mou                               | OwnTracks ha d'estar oberta. Revisa permisos de localització i desactiva l'estalvi de bateria.        |
| Has perdut un enllaç d'accés                       | Els enllaços són d'un sol ús. Demana'n un de nou a qui gestiona la teva ADF.                          |
| Hi ha un hidrant que no existeix                   | Marca'l **Fora de servei** i escriu a Observacions què passa.                                         |
| He creat una incidència a l'ADF equivocada         | Canvia d'ADF a la pestanya ADF abans de crear. Si ja l'has creada, avisa qui gestiona la teva ADF.    |
| El mapa va lent al mòbil                           | Tanca pestanyes, desactiva el relleu 3D i baixa el mapa offline de la teva zona.                      |
| Surto del camp sense cobertura i no puc desar      | És així a propòsit: sense xarxa l'app no escriu. Apunta-ho i entra-ho en tornar.                      |
| M'he deixat la sessió oberta en un mòbil compartit | Ves a **Usuaris → Tanca sessió**. Les dades privades s'esborren de la memòria del navegador.          |

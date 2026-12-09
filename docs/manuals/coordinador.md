# Manual del coordinador

Aquest manual és tot el que necessites per fer servir TerritoriADF com a coordinador. Inclou el mapa, els hidrants, les incidències i el seguiment (el treball del dia a dia) i, a més, la gestió de la teva ADF. No cal que llegeixis cap altre manual.

**Què pots fer**

- Tot el del treball de camp: veure el mapa, crear i editar hidrants, canviar estats, reportar i seguir incidències i compartir la teva posició.
- Esborrar hidrants.
- Exportar les llistes d'hidrants i incidències a PDF.
- Triar la visibilitat de les incidències de la teva ADF.
- Gestionar els usuaris de la teva ADF (alta, canvi de rol, enllaços d'accés, esborrar).
- Configurar el bot de Telegram de la teva ADF.
- Decidir si la teva ADF comparteix el seguiment amb les altres.

---

## 1. El primer dia

1. Rebràs un **enllaç d'accés** i el teu **nom d'usuari**.
2. Obre l'enllaç al navegador. És d'un sol ús i caduca; si ja no funciona, demana'n un altre.
3. Tria una **contrasenya** (mínim el que demani la pantalla) i desa-la.
4. Instal·la l'app al mòbil (vegeu la secció 16).
5. Entra a la pestanya **ADF** i tria la teva ADF a la llista desplegable.
6. Baixa el mapa: **ADF → Mapa offline → Descarregar mapa**.

---

## 2. Entrar i sortir

1. Obre l'adreça de la instància al navegador (o l'app instal·lada).
2. Ves a la pestanya **Usuaris**.
3. Escriu l'**usuari** i la **contrasenya** i prem **Inicia sessió**.

L'usuari té aquesta forma: **número d'ADF + barra + tres xifres**. Per exemple, `278/001`. Si ets del Grup d'Intervenció (GI), porta `GI` al mig: `278/GI/001`.

Per sortir, prem **Tanca sessió** a la mateixa pestanya. Fes-ho sempre en un telèfon o ordinador compartit.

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
- **Botó de posició** (icona de fletxa): activa o desactiva el seguiment de la teva posició al mapa. Cal per calcular rutes i per compartir la posició.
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

A la pestanya **Ajuda** tens la llegenda en un acordió i pots obrir els manuals del coordinador, dels voluntaris i del públic sense sortir de l'app.

---

## 6. Consultar un hidrant

1. Toca la icona d'un hidrant al mapa.
2. S'obre la seva fitxa al panell amb les dades: estat, data de revisió, tipus, posició, acoblaments, pressió, diàmetres, carrer i número, barri i observacions.
3. Si el hidrant té fotos, surten a la fitxa.

A baix de la fitxa tens aquests botons:

- **Compartir ubicació:** copia un enllaç al porta-retalls. Qui el rebi obrirà el mapa amb aquest hidrant obert.
- **Mostra ruta:** dibuixa la ruta des de la teva posició fins al hidrant. Cal que tinguis el GPS activat.
- **Obrir en navegador GPS:** obre Google Maps o Apple Maps amb el punt, per si has de conduir-hi.

---

## 7. Canviar l'estat d'un hidrant en un toc (el més habitual)

1. Obre el hidrant al mapa.
2. Prem **✅ Operatiu (Avui)** o **❌ Fora de servei (Avui)**.

Això desa l'estat i posa la data de revisió d'avui. És la manera més ràpida de fer la revisió anual.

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

## 10. Esborrar un hidrant

Només ho has de fer si el hidrant **no existeix** (s'ha desmuntat, estava mal situat i ja hi ha el bo, etc.). Si existeix però no funciona, no l'esborris: marca'l **Fora de servei**.

1. Obre el hidrant al mapa.
2. Prem **Editar**.
3. Prem **Esborrar hidrant**.
4. Confirma.

L'esborrat queda pendent de publicar a OpenStreetMap; no has de fer res més.

---

## 11. Reportar una incidència

1. Fes **clic dret** o **pulsació llarga** al punt de la incidència.
2. Tria **Incidència**.
3. Emplena:
   - **Títol:** curt i clar. Exemple: «Fum a prop de Can Gall».
   - **Tipus:** incidència genèrica, foc de vegetació, columna de fum o accident de trànsit.
   - **Prioritat:** baixa (no urgent), mitjana (cal atenció), alta (urgent, perillós).
   - **Precisió de l'ubicació:** exacta, àrea, municipi o desconeguda.
   - **Observacions inicials:** tot el que ajudi.
4. Prem **Reportar Incidència**.

La incidència surt al mapa de seguida i, si l'ADF té Telegram, arriba un avís al grup.

### La visibilitat de les incidències

Com a coordinador de l'ADF pots triar qui veu una incidència:

- **🔒 Només la pròpia ADF:** el cas normal.
- **👥 Totes les ADFs:** per a coses que afecten més d'una ADF.
- **🌍 Pública:** per a informació que pot veure qualsevol que obri el mapa sense sessió.

Ho pots fer en crear la incidència i també després, amb **Editar**. Pensa-ho abans de fer una cosa pública: un cop publicada, qualsevol la pot veure.

### Fer el seguiment d'una incidència

1. Obre la incidència al mapa (o des de **Informes → Incidències**).
2. Prem **Editar**.
3. Canvia **Estat** (Obert, En progrés, Resolt, Tancat), **Prioritat**, **Tipus** o **Precisió**.
4. Afegeix un **Comentari** si cal explicar què ha passat.
5. **Guardar**.

Cada canvi queda a l'historial de la incidència, amb data i autor.

---

## 12. Buscar a les llistes (Informes)

La pestanya **Informes** té dues llistes plegables: **Hidrants** i **Incidències**.

- A **Hidrants** pots escriure a **Cerca per carrer/barri...** i filtrar per estat.
- A **Incidències** pots filtrar per estat i per prioritat.
- Toca qualsevol fila per obrir aquell hidrant o aquella incidència al mapa.

### Exportar llistes a PDF

1. A **Informes**, obre **Hidrants** o **Incidències** i filtra el que vulguis.
2. Prem el botó **PDF** al costat del filtre.

El PDF porta el nom de l'ADF, el filtre aplicat, el total i la llista. Serveix per imprimir la revisió anual o per portar-la al camp.

---

## 13. El teu seguiment (OwnTracks)

Serveix perquè la teva ADF et vegi al mapa mentre estàs treballant.

1. Ves a **Seguiment**.
2. **Pas 1:** instal·la **OwnTracks** des de Google Play (Android) o l'App Store (iPhone).
3. Dona-li permís de **localització precisa** i **desactiva l'estalvi de bateria** per a OwnTracks.
4. **Pas 2:** prem **Activar**. L'app genera les teves credencials.
5. **Pas 3:** prem **Carregar configuració** per obrir OwnTracks ja configurada, o **Baixar credencials** per obtenir el fitxer `.otrc` i importar-lo a OwnTracks.
   - Per carregar la configuració des del navegador cal tenir activat **«Permet configuració externa»** a OwnTracks (Ajustos → Avançat).
   - El fitxer `.otrc` porta les teves credencials: no el comparteixis.
6. **Pas 4:** obre OwnTracks i deixa-la oberta. Pot funcionar en segon pla amb la pantalla bloquejada.

Consells

- El navegador **no pot** mantenir el seguiment en segon pla. Per això cal OwnTracks.
- El botó de posició de l'app només et posa al mapa a tu; no et comparteix amb ningú.
- A **Seguiment → Usuaris connectats** veus qui comparteix posició en aquell moment dins de la teva ADF.

Si canvies de mòbil o les credencials fallen: **Seguiment → Tornar a configurar l'app**.

---

## 14. Compartir el seguiment amb les altres ADFs

Per defecte, les posicions dels teus voluntaris només les veu la teva ADF. Si l'ADF decideix compartir-les (per exemple, en un incendi gran on treballen diverses ADFs):

1. Ves a **Seguiment**.
2. A la secció **Compartir seguiment**, activa el commutador.

Mentre estigui activat, les altres ADFs veuen les vostres posicions al mapa (capa **Posicions OwnTracks**) i vosaltres veieu les de les ADFs que també comparteixen. Pots desactivar-ho quan vulguis.

A **ADF**, el resum de la teva ADF mostra **Seguiment compartit: Sí / No**.

---

## 15. Gestionar els usuaris de la teva ADF

Ves a **Usuaris**. A sota de la teva targeta surt **Gestió d'usuaris** amb la teva ADF i la gent que hi ha.

### Donar d'alta un voluntari o un coordinador

1. Obre el grup de la teva ADF (la capçalera amb el nom i el número d'usuaris).
2. Prem **Nou**.
3. Emplena:
   - **Número:** tres xifres, l'última part de l'usuari. L'app et mostra el prefix que hi posarà davant.
   - **Grup d'Intervenció (GI):** marca-ho si és del GI. Canvia el prefix de l'usuari.
   - **Rol:** voluntari o coordinador.
4. Prem **Crear**.

En crear-lo es genera **un enllaç d'accés**. Surt en un requadre a dalt:

- **Copia'l i envia'l** per WhatsApp, Telegram o en mà. És l'única vegada que el veuràs.
- **Caduca** (la data surt al requadre) i **només serveix un cop**.
- La persona hi tria la seva contrasenya. No li has d'inventar cap contrasenya ni comunicar-la.

Si l'enllaç es perd o caduca, genera'n un de nou (secció següent).

### Generar un enllaç d'accés nou

A la fila de la persona, prem la **icona de la clau**. Es genera un enllaç nou i **l'anterior deixa de funcionar**. Fes-ho servir quan algú ha oblidat la contrasenya.

### Canviar el número, el GI o el rol

1. A la fila de la persona, prem la **icona del llapis**.
2. Canvia el número, marca o desmarca GI, o canvia el rol.
3. **Guardar**.

El canvi d'usuari implica canviar el nom amb què entra. Aviseu la persona.

### Esborrar un usuari

1. A la fila, prem la **icona de la paperera**.
2. Confirma.

Esborrar un usuari esborra també el seu registre d'accessos i la seva activitat al monitoratge. No es pot desfer.

### Canviar la teva contrasenya

1. A la teva pròpia fila, prem la **icona del llapis**. En lloc de l'edició normal surt **Canviar contrasenya**.
2. Escriu la contrasenya actual, la nova i la repetició.
3. **Guardar**.

El mínim de caràcters és el que indica la pantalla.

---

## 16. Configurar el bot de Telegram de l'ADF

Serveix perquè el grup de l'ADF rebi avisos quan es crea o s'edita un hidrant i quan es reporta una incidència.

Ves a **Ajustos → Notificacions de Telegram**. Són quatre passos; l'assistent els va marcant com a fets.

1. **Crea el grup de l'ADF a Telegram.** Botó **Nou grup**, un nom (per exemple «ADF … Avisos») i afegeix-hi la gent. Has de ser administrador del grup per afegir-hi el bot.
2. **Crea el bot.** A Telegram, escriu a **@BotFather** → **/newbot**. Et demana dos noms: el nom visible i un nom d'usuari que ha d'acabar en `bot`. Et dona un **token**.
3. **Enganxa el token** a l'app i prem **Validar bot**. El token és una contrasenya: es guarda xifrat i no es comparteix amb ningú.
4. **Vincula el grup.** Prem **Vincular grup de Telegram** i, a Telegram, tria el grup del pas 1. L'enllaç té un codi d'un sol ús que caduca als 15 minuts.

Si algun dia treuen el bot del grup, el pas 4 torna a aparèixer per tornar-lo a vincular sense crear-ne un de nou.

Consell: fes una prova després de configurar-lo (crea una incidència de prova i tanca-la) per comprovar que arriba l'avís.

---

## 17. Què passa amb els canvis i OpenStreetMap

- Quan crees, edites o esborres un hidrant, el canvi queda a l'app marcada com a pendent.
- Els canvis es publiquen a OpenStreetMap en una revisió posterior. Si hi ha un conflicte (algú altre ha canviat el mateix hidrant a OSM), es resol en aquella revisió.
- No cal que facis res més.

---

## 18. Avisos

Si la teva ADF té Telegram connectat, els avisos d'incidències i de canvis d'hidrants arriben al grup de l'ADF. Els envia el servidor.

---

## 19. Instal·lar-ho al mòbil (recomanat)

Al camp sovint no hi ha cobertura. Instal·lar l'app i baixar el mapa de la teva ADF et deixa consultar les dades sense xarxa.

- **Android amb Chrome:** en obrir el lloc surt un avís «Instal·la». Si no surt: menú (⋮) → **Instal·la l'aplicació**.
- **Android amb Firefox:** menú (⋮) → **Instal·la**.
- **iPhone:** botó **Compartir** → **Afegeix a la pantalla d'inici**.

Després, a **ADF → Mapa offline**, prem **Descarregar mapa**. La descàrrega pot trigar uns minuts i ocupa uns quants MB.

Sense connexió l'app és **només de lectura**: pots veure hidrants, incidències i el mapa ja visitat, però no desar canvis. El mapa surt gris a les zones que no havies visitat mai amb xarxa.

---

## 20. Rutina recomanada

- **Cada setmana:** mira **Informes → Hidrants**, filtra «No revisat» i reparteix la revisió entre els voluntaris.
- **Cada setmana:** revisa les incidències obertes i tanca les que ja no calguin.
- **Cada mes:** comprova que el grup de Telegram rep els avisos i que la gent que ha marxat no té usuari actiu.
- **A l'inici de campanya:** recorda a tothom d'instal·lar l'app i baixar el mapa offline.

---

## 21. Problemes habituals del coordinador

| Situació                                  | Solució                                                                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| «Usuari o contrasenya incorrectes»        | Comprova majúscules i el número. Si no te'n recordes, demana un enllaç d'accés nou.                                    |
| L'enllaç d'accés ha caducat               | Genera'n un de nou amb la icona de la clau a la fila de la persona.                                                    |
| Un voluntari diu que no veu els hidrants  | Comprova que ha triat l'ADF correcta i que té sessió. Si l'ADF és nova, pot trigar a tenir hidrants.                   |
| Els avisos de Telegram no arriben         | Comprova el bot a **Ajustos → Notificacions de Telegram** i que el bot és al grup. Si l'han tret, torna a vincular-lo. |
| Un voluntari ha creat un hidrant duplicat | Esborra el dolent (icona de la paperera) i deixa el bo.                                                                |
| Cal nomenar un altre coordinador          | Edita la persona i canvia el rol.                                                                                      |
| Algú marxa de l'ADF                       | Esborra l'usuari. Si només és una baixa temporal, deixa'l i genera-li un enllaç nou.                                   |
| El mapa surt gris                         | Comprova la connexió. Al camp, només es veu el que s'havia visitat o baixat abans.                                     |
| La posició no es mou                      | OwnTracks ha d'estar oberta, amb permisos de localització i sense estalvi de bateria.                                  |

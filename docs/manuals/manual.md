# Manual d'ús

Aquest manual explica com fer servir TerritoriADF: el mapa, els hidrants, les incidències, els punts d'interès, l'agenda i el seguiment.

**Què pots fer**

- Veure el mapa d'una ADF i moure't per la zona.
- Consultar els hidrants, les incidències i els punts d'interès.
- Consultar l'agenda i les tasques de la teva ADF, apuntar-t'hi i, si et toca, gestionar-les.
- Canviar el mapa base, les capes i la mida del text.
- Instal·lar-ho com una app al mòbil.

---

## 1. Obrir el mapa {#obrir-el-mapa}

1. Obre l'adreça de la instància al navegador. Te la pot donar qualsevol persona que faci servir l'app.
2. A la pestanya **ADF**, tria l'ADF que vols consultar a la llista desplegable.
3. El mapa carrega els hidrants i les incidències públiques d'aquella ADF. Amb sessió, també carrega els punts d'interès de l'ADF i els compartits amb totes les ADFs.

No cal iniciar sessió. La pestanya **Seguiment** et demanarà un compte; no el necessites per consultar el mapa.

---

## 2. El panell i les pestanyes {#panell-pestanyes}

- **Ordinador:** el mapa ocupa l'esquerra i el panell la dreta. Els botons de les pestanyes són a dalt del panell.
- **Mòbil:** el panell és una fulla a baix. Toca la barra per obrir-la i veuràs les pestanyes a baix de tot.

Pestanyes: **ADF**, **Activitat**, **Seguiment**, **Informes** i **Sistema**. Dins **Activitat** hi tens tres apartats plegables: **Agenda**, **Tasques** i **Comunicats federació** (aquest últim si en formes part o ets qui la gestiona). Quan hi ha activitats properes, tasques pendents o comunicats no llegits, l'apartat en mostra el nombre al títol. Dins **Sistema** hi ha les seccions plegables **Usuaris**, **Ajustos** i **Ajuda**. Sense sessió, **Activitat** no surt i **Seguiment** et demanarà un compte.

Quan obres un hidrant, una incidència o un punt d'interès, el contingut del panell canvia per la seva fitxa. El botó **Tancar** (X) de dalt la tanca.

---

## 3. El mapa {#el-mapa}

- **Zoom:** botons `+` i `−`, o els dits (pinça) al mòbil.
- **Moure't:** arrossega el mapa.
- **Capes** (icona de capes, a dalt a la dreta): mapa base (OpenStreetMap, OpenTopoMap, Raster IGN, Ortoimagen IGN), superposicions tècniques (risc d'incendi, perill, probabilitat d'ignició, biomassa) i **Nodes** (hidrants, incidències i punts d'interès amb la casella **Títols** alineada a la dreta, que s'apaga mentre la capa no és activa, i posicions OwnTracks). Amb **Títols** activat, els noms surten tots quan el mapa té prou zoom i, per sota, només en passar el ratolí per sobre del marcador; tocant el títol també s'obre la fitxa del node. Si un títol és llarg i surt retallat amb punts suspensius, en prémer o mantenir premut el marcador es veu sencer. El panell recorda si el vàreu deixar obert. Amb el motor MapLibre també hi ha **Relleu 3D** i el seu botó **x2**.
- **Mesura i rumb** (icona de regla, a dalt a la dreta): toca el mapa per marcar l'inici i torna-hi per marcar el final. Al panell petit surt la distància i l'orientació en graus (0° = nord, 90° = est). El botó de GPS de cada fila posa aquell extrem a la teva posició, la paperera esborra els dos punts i la X tanca la mesura. Amb el GPS actiu, la fitxa d'un hidrant, d'una incidència i d'un punt d'interès també diu a quina distància i en quin rumb tens el punt, i la xifra es mou mentre camines. Al teclat, `Esc` tanca la mesura i `Supr` esborra els punts.
- **Pantalla completa:** amplia el mapa a tota la pantalla. Es torna a prémer per sortir.
- **Escala i zoom** es mostren a baix a l'esquerra.
- **El teu nom** surt a dalt al mig del mapa quan has iniciat sessió. El fons és clar per a un compte sense gestió, blau si coordines la teva ADF i vermell si administres l'aplicació.

---

## 4. Colors dels hidrants (llegenda) {#colors-hidrants}

| Icona          | Vol dir                                  |
| -------------- | ---------------------------------------- |
| Verd           | Operatiu i revisat aquest any            |
| Verd apagat    | Operatiu, però no revisat aquest any     |
| Vermell        | Fora de servei i revisat aquest any      |
| Vermell apagat | Fora de servei, sense revisió aquest any |
| Negre          | No hi ha data de revisió coneguda        |

A **Sistema → Ajuda** tens la llegenda en un acordió i pots obrir aquest manual sense sortir de l'app.

---

## 5. Consultar un hidrant {#consultar-hidrant}

1. Toca la icona d'un hidrant al mapa.
2. S'obre la seva fitxa amb les dades: estat, data de revisió, tipus, posició, acoblaments, pressió, diàmetres, carrer i número, barri.
3. Si el hidrant té fotos, surten a la fitxa.

A baix de la fitxa tens aquests botons:

- **Compartir ubicació:** copia un enllaç al porta-retalls. Qui el rebi obrirà el mapa amb aquest hidrant obert.
- **Obrir en navegador GPS:** obre Google Maps o Apple Maps amb el punt, per anar-hi.
- Amb sessió, també tens **Mostra ruta:** dibuixa la ruta des de la teva posició. Cal el GPS activat.

---

## 6. Consultar les incidències {#consultar-incidencies}

Al mapa surten les incidències marcades com a **públiques**. Cada incidència és un pin amb la punta al punt exacte, com els hidrants, amb un dibuix del tipus a dins:

| Dibuix dins del pin | Tipus                       |
| ------------------- | --------------------------- |
| Triangle d'avís     | Incidència genèrica         |
| Flama               | Foc de vegetació / forestal |
| Fum                 | Columna de fum              |
| Cotxe               | Accident de trànsit         |

El color del pin marca la prioritat: verd baixa, taronja mitjana, vermell alta. La punta només surt a les incidències de precisió **exacta**; les d'**àrea**, de **municipi** o de precisió **desconeguda** surten com una rodona centrada al punt. Als formularis i a les llistes, els tipus i les prioritats surten amb els emojis de sempre.

1. Toca la icona d'una incidència al mapa (o obre-la des de **Informes → Incidències**).
2. A la fitxa veuràs el títol, el tipus, la prioritat, l'estat i l'historial de canvis.
3. L'estat pot ser **CREAT**, **EN PROGRÉS**, **RESOLT** o **TANCAT**.

Si una incidència no surt al mapa, no és pública per a aquesta ADF. Les incidències públiques es veuen des de qualsevol ADF.

---

## 7. Buscar a les llistes (Informes) {#buscar-llistes}

La pestanya **Informes** té tres llistes plegables: **Hidrants**, **Incidències** i **Punts d'interès**.

- A **Hidrants** pots escriure a **Cerca per carrer/barri...** i filtrar per estat.
- A **Incidències** pots filtrar per estat i per prioritat.
- Amb sessió, a **Punts d'interès** pots cercar per títol o descripció.
- Toca qualsevol fila per obrir aquell hidrant, aquella incidència o aquell punt d'interès al mapa.

---

## Agenda de l'ADF {#agenda}

<!-- min: voluntari -->

Amb sessió, la pestanya **Activitat** té tres apartats plegables de la mateixa jerarquia. A l'apartat **Agenda** hi ha les activitats de l'ADF en un calendari mensual, una vista setmanal i una llista de **Properes**. Tria una activitat per obrir-ne la fitxa. Qui gestiona la teva ADF pot crear-ne, editar-les i esborrar-les amb **Nou esdeveniment**; la resta de persones les consulten i s'hi poden apuntar. Cada activitat té un botó d'icona **M'afegeixo** per apuntar-t'hi i **Em trec** per sortir-ne, i la fitxa mostra les persones assistents. Una activitat compartida amb **Totes les ADFs** també surt a les altres ADFs, però només la pot modificar qui l'ha creada. Si la teva ADF és en una federació, una activitat amb visibilitat **Tota la federació** surt a l'agenda de totes les ADFs de la federació, porta el badge **Federació** i la gestiona qui porta la federació.

Al formulari, els camps de data i hora són els del navegador o del telèfon: toca el camp sencer per obrir el calendari o el selector d'hora i escriu-hi els números si cal. Marca **Tot el dia** si l'activitat no té hora; pots triar la visibilitat (**Només la meva ADF** o **Totes les ADFs**, i **Tota la federació** si formes part de la gestió de la federació) i un **Recordatori** (des de 10 minuts fins a 1 setmana abans). El dia que toca, l'aplicació l'envia al grup de Telegram de la teva ADF. Si l'activitat és per a **Totes les ADFs**, l'avís arriba a tots els grups de Telegram que tinguin el bot configurat; si és **Tota la federació**, només als grups de les ADFs de la federació. En les activitats de tot el dia, el recordatori compta des de les 09:00 del matí.

A l'apartat **Tasques** hi ha la llista de tasques: cada tasca té títol, descripció opcional, data límit opcional i membres assignats opcionals. Qualsevol persona amb sessió la pot marcar feta o pendent; quan la marques feta, la fitxa indica el dia i l'hora en què s'ha fet. Qui gestiona la teva ADF les crea, edita, assigna i esborra amb **Nova tasca** i les caselles **Assignats** del formulari. Cada tasca té també un botó d'icona **M'afegeixo** per apuntar-t'hi i **Em trec** per sortir-ne. El selector **Filtre de tasques** et deixa triar entre **Totes les tasques** i **Les meves tasques**.

---

## Federació i comunicats {#federacio}

<!-- min: voluntari -->

Si la teva ADF forma part d'una federació, a **Activitat → Comunicats federació** hi trobaràs els **comunicats** de la federació. Aquest apartat no té cap llista d'ADFs: les ADFs de la federació es trien a la fitxa de la federació, en crear-la o en editar-la. A la llista, cada comunicat mostra la data de creació i, si s'ha editat, la data d'actualització; només en mostra les primeres línies del text i, si és llarg, prem **Més…** per llegir-lo sencer i **Menys** per plegar-lo. Els comunicats que encara no has llegit porten la marca **Nou** i un botó **Marca com a llegit**; també es marquen sols quan en desplegues el text amb **Més…**, i **Marca-ho tot com a llegit** els marca tots de cop. Si n'hi ha molts, pots cercar-los per títol o text i triar **Només els no llegits** (la tria es recorda en aquest navegador); la llista en mostra deu i en pots carregar més amb **Carrega'n més**. El nombre de comunicats nous surt també a l'apartat **Comunicats federació** d'**Activitat** i s'actualitza sol mentre la pestanya és oberta. Si un comunicat porta un adjunt (un PDF o una imatge), en veuràs una miniatura; prem-la per obrir l'adjunt. Cada comunicat porta la llista de destinataris plegada sota **Destinataris**: prem-la per desplegar-la i veure a quines ADFs va adreçat. A cada ADF s'indica el ràtio d'usuaris que l'han llegit sobre el total d'usuaris de l'ADF (per exemple, 3/12), i el títol de **Destinataris** afegeix **(llegit per 3/5)**, amb les ADFs que l'han llegit i el total d'ADFs destinatàries.

- Cada comunicat es pot enviar a totes les ADFs de la federació o a una o més ADFs concretes de la federació. Només el veuen els usuaris de les ADFs destinatàries (si va a totes, tots els de la federació); qui gestiona la federació els veu tots.
- Els esdeveniments d'agenda amb visibilitat **Tota la federació** surten a l'agenda de totes les ADFs de la federació. Els veu tothom que és en una ADF de la federació; els gestiona qui porta la federació.
- Si canvies a una altra ADF de la federació des del selector d'ADF de l'app, només en veuràs les activitats compartides (**Totes les ADFs** i **Tota la federació**), mai les privades, i no les podràs modificar des d'allà.
- Les incidències públiques i les compartides amb totes les ADFs també es veuen, però no les privades d'una altra ADF.
- Qui gestiona la federació també pot crear esdeveniments de federació des de l'apartat **Agenda** de la seva ADF: a **Visibilitat** hi tria **Tota la federació**.
- Qui gestiona els comunicats de la federació els pot crear, editar i esborrar amb **Nou comunicat** i els botons de llapis i paperera de cada comunicat. Al formulari, per defecte s'envia a totes les ADFs de la federació (la casella **Totes les ADFs de la federació** surt marcada); si la desmarques, es desplega la llista per triar una o més **ADFs destinatàries** de la federació. No es pot enviar a ADFs d'altres federacions ni sense federació. Hi pots afegir un adjunt (un PDF o una imatge JPG, PNG o WebP, màxim 2 MB), al camp que surt per sobre dels destinataris. Quan es crea un comunicat, l'aplicació n'envia un avís als grups de Telegram configurats de les ADFs destinatàries (si va a totes les ADFs de la federació, els de totes les ADFs de la federació). L'avís porta un enllaç per obrir el comunicat a l'app. Si edites el text, els destinataris o l'adjunt, també s'envia un avís d'actualització. En editar un comunicat amb adjunt, el formulari en mostra la miniatura i el nom del fitxer a sota; amb **Canviar el fitxer** el pots substituir i amb la X el pots treure. La X només surt en editar el comunicat.

## Gestionar federacions (admin) {#gestionar-federacions}

<!-- min: admin -->

A **Activitat → Comunicats federació** l'admin té la **Gestió de federacions** i els **comunicats**. Tria la federació a la llista **Federació dels comunicats** per llegir-ne els comunicats i crear-ne, editar-los o esborrar-los amb **Nou comunicat** i els botons de llapis i paperera. En crear o editar un comunicat s'envia per defecte a totes les ADFs de la federació; si desmarques **Totes les ADFs de la federació**, pots triar una o més **ADFs destinatàries** de la federació. També pots afegir-hi un adjunt o, en editar-lo, substituir-lo o treure'l amb la X.

1. Crea una federació escrivint-ne el nom i prem **Crea**. La fitxa nova s'obre en edició: prem **Afegir ADFs**, marca les ADFs (una ADF només pot ser en una federació) i prem **Desa**.
2. A la fitxa de la federació, prem el llapis per canviar-ne el nom. Per canviar les ADFs, prem **Canvia les ADFs**, marca o desmarca les que calgui i desa.
3. Per donar el **rol de federació** a algú, tria'l a la llista d'usuaris de les ADFs federades i prem **Afegeix**. La X de cada membre li retira el rol. Si una ADF surt de la federació, els seus membres perden el rol de federació i deixa de ser destinatària dels comunicats. Els comunicats destinats a ADFs concretes que es queden sense cap ADF destinatària s'esborren; els que van a totes les ADFs de la federació es conserven.
4. La paperera esborra la federació; les ADFs es queden sense federació i els comunicats i els esdeveniments d'agenda de federació s'esborren.

## 8. Ajustos {#ajustos}

A **Sistema → Ajustos** pots:

- Canviar la **mida del text** de l'app.
- Triar el **motor de mapa** (només administració): MapLibre o Leaflet. Per defecte s'usa MapLibre si el dispositiu admet WebGL2 i Leaflet si no.

---

## 9. Instal·lar-ho al mòbil {#installar-mobil}

- **Android amb Chrome:** en obrir el lloc surt un avís «Instal·la». Si no surt: menú (⋮) → **Instal·la l'aplicació**.
- **Android amb Firefox:** menú (⋮) → **Instal·la**.
- **iPhone:** botó **Compartir** → **Afegeix a la pantalla d'inici**.

L'app instal·lada s'obre més de pressa i ocupa tota la pantalla.

---

## 10. Privacitat i límits {#privacitat-limits}

- Pots consultar el mapa sense compte. El navegador desa les teves preferències (mapa base, capes, mida de text, motor, vista de l'agenda, secció d'Activitat i filtre dels comunicats) i l'ADF que has triat.
- Sense sessió, el mapa és **només de consulta**: no es poden editar hidrants, crear incidències o punts d'interès ni veure dades privades de les ADFs (els punts d'interès no surten sense sessió).
- Les posicions de les unitats no són públiques i no surten sense sessió.
- La primera visita i les dades noves necessiten connexió. Les dades de l'ADF ja carregades i el mapa baixat es poden consultar sense connexió.

---

## 11. Problemes habituals de consulta {#problemes-public}

| Situació                          | Solució                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------- |
| El mapa surt gris o buit          | Comprova la connexió i recarrega la pàgina.                                     |
| No surt cap hidrant               | A la pestanya **ADF**, comprova que has triat una ADF.                          |
| Una incidència no apareix         | Només surten les incidències públiques.                                         |
| No puc editar ni crear res        | Sense sessió és un mapa de consulta: per treballar-hi cal un compte de l'ADF.   |
| La pàgina va lenta al mòbil       | Tanca pestanyes, desactiva el relleu 3D i deixa només les capes que necessites. |
| No trobo l'adreça de la instància | Demana-la a qualsevol persona que faci servir l'app.                            |

---

## 12. El primer dia {#primer-dia}

<!-- min: voluntari -->

1. Qui gestiona la teva ADF et donarà un **enllaç d'accés** i el teu **nom d'usuari**.
2. Obre l'enllaç al navegador. És d'un sol ús i caduca; si ja no funciona, demana'n un altre.
3. Tria una **contrasenya** (mínim el que demani la pantalla) i desa-la.
4. Instal·la l'app al mòbil ([vegeu com fer-ho](#installar-mobil)).
5. Entra a la pestanya **ADF** i tria la teva ADF a la llista desplegable.
6. Baixa el mapa: **ADF → Mapa offline → Descarregar mapa**.

A partir d'aquí ja pots treballar.

---

## 13. Entrar i sortir {#entrar-sortir}

<!-- min: voluntari -->

1. Obre l'adreça de la instància al navegador (o l'app instal·lada).
2. Ves a **Sistema → Usuaris**.
3. Escriu l'**usuari** i la **contrasenya** i prem **Inicia sessió**.

L'usuari té aquesta forma: **número d'ADF + barra + tres xifres**. Per exemple, un usuari de l'ADF 278 seria `278/012`. Si ets del Grup d'Intervenció (GI), porta `GI` al mig: `278/GI/012`.

Per sortir, prem **Tanca sessió** a **Sistema → Usuaris**. Fes-ho sempre en un telèfon o ordinador compartit: les dades de l'ADF queden a la memòria del navegador fins que tanques la sessió.

Sense sessió iniciada el mapa es veu, però no pots editar res ni veure dades privades.

Si no recordes la contrasenya, demana un enllaç d'accés nou a qui gestiona la teva ADF.

---

## 14. Canviar l'estat d'un hidrant en un toc {#canviar-estat}

<!-- min: voluntari -->

Quan arribes a un hidrant i el revises:

1. Obre'l al mapa.
2. Prem **✅ Operatiu (Avui)** o **❌ Fora de servei (Avui)**.

Això desa l'estat i posa la data de revisió d'avui. És la manera més ràpida de fer la revisió anual.

Si necessites escriure més coses (pressió, observacions, moure el punt), fes servir l'edició completa ([editar un hidrant](#editar-hidrant)).

---

## 15. Editar un hidrant {#editar-hidrant}

<!-- min: voluntari -->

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

## 16. Crear un hidrant nou {#crear-hidrant}

<!-- min: voluntari -->

1. Ves al punt exacte on és el hidrant.
2. Fes un **clic dret** (ordinador) o una **pulsació llarga** (mòbil) sobre el mapa.
3. Tria **Nou Hidrant**.
4. Emplena els camps d'[editar un hidrant](#editar-hidrant). L'estat i la data de revisió es posen en crear-lo.
5. Desa.

**Important**

- Només pots crear dins del límit de la teva ADF. Si el punt és fora, surt «Coordenades fora del límit de l'ADF».
- El hidrant nou queda com a **pendent de pujar a OpenStreetMap**. No has de fer res: més endavant es publicarà.
- No esborris ni tornis a crear un hidrant per corregir-lo: edita'l.

---

## 17. Reportar i seguir una incidència {#reportar-incidencia}

<!-- min: voluntari -->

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

La incidència es crea com a **🔒 Només la pròpia ADF**. Si necessites que la vegi més gent, posa't en contacte amb qui gestiona la teva ADF.

### Fer el seguiment d'una incidència

1. Obre la incidència al mapa (o des de **Informes → Incidències**).
2. Prem **Editar**.
3. Canvia **Estat** (CREAT, EN PROGRÉS, RESOLT, TANCAT), **Prioritat**, **Tipus** o **Precisió**.
4. Afegeix un **Comentari** si cal explicar què ha passat.
5. **Guardar**.

Cada canvi queda a l'historial de la incidència, amb data i autor. No s'esborra res: es va construint el relat.

El camp de visibilitat surt en gris: les teves incidències es queden a la teva ADF.

---

## Punts d'interès {#punts-interes}

<!-- min: voluntari -->

Els punts d'interès són anotacions de servei al mapa (aigua, trobada, zona de càrrega, risc, taller…). No són hidrants ni incidències i no van a OpenStreetMap.

1. **Crear-ne un:** fes **clic dret** o **pulsació llarga** al punt del mapa i tria **Punt d'interès**. Escriu un **títol**, tria una **icona** de la graella, afegeix una descripció si cal i prem **Crea el punt**. Només es pot crear dins del límit de la teva ADF.
2. **Veure'ls:** surten com una rodona blanca amb la icona a dins i una punta. A **Capes → Nodes** pots amagar-los o marcar **Títols** per veure el nom per damunt de la rodona. Toca'n un per obrir la fitxa; també surten a **Informes → Punts d'interès**.
3. **Compartir i navegar:** a la fitxa tens **Compartir ubicació** (enllaç amb el punt obert), **Mostra ruta** i **Obre a l'app de mapes**.
4. **Editar-lo:** prem el llapis, canvia el que calgui i, si ho necessites, arrossega el marcador fins a la posició correcta. Prem **Guardar**. Si tanques amb canvis sense desar, l'app t'avisa.
5. **Esborrar-lo:** a l'edició, prem **Esborrar punt** i confirma. El botó surt per als punts que has creat tu; també el pot esborrar qui gestiona la teva ADF.
6. **Visibilitat:** per defecte és **🔒 Només la pròpia ADF**. Si la teva ADF t'ha donat permís per compartir, al formulari també pots triar **👥 Totes les ADFs**. Els punts compartits d'una altra ADF surten al mapa, però no els pots editar.

---

## 18. Visibilitat de les incidències {#visibilitat-incidencies}

<!-- min: coordinador -->

Pots triar qui veu una incidència:

- **🔒 Només la pròpia ADF:** el cas normal.
- **👥 Totes les ADFs:** per a coses que afecten més d'una ADF.
- **🌍 Pública:** qualsevol que obri el mapa sense sessió la pot veure.

Pensa-ho abans de fer una cosa pública: un cop publicada, qualsevol la pot veure des de qualsevol ADF.

---

## 19. El teu seguiment (OwnTracks) {#seguiment-owntracks}

<!-- min: voluntari -->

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

## 20. Què passa amb els canvis i OpenStreetMap {#canvis-osm}

<!-- min: voluntari -->

- Quan crees o edites un hidrant, el canvi queda a l'app marcada com a pendent.
- Els canvis es publiquen a OpenStreetMap en una revisió posterior. Si hi ha un conflicte (algú altre ha canviat el mateix hidrant a OSM), es resol en aquella revisió.
- No cal que facis res més. Si el teu canvi triga a sortir a OSM, és normal.

---

## 21. Avisos {#avisos}

<!-- min: voluntari -->

Si la teva ADF té Telegram connectat, els avisos d'incidències i de canvis d'hidrants arriben al grup de l'ADF. No cal fer res a l'app: els envia el servidor.

A **Sistema → Ajustos → Notificacions de Telegram** pots veure si la teva ADF ja el té connectat i el nom del grup. Si Telegram dona un enllaç d'invitació, també surt un botó per entrar-hi. Si no surt, demana a qui gestiona la teva ADF que t'afegeixi al grup.

---

## 22. Problemes habituals del dia a dia {#problemes-voluntari}

<!-- min: voluntari -->

| Situació                                           | Solució                                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| «Usuari o contrasenya incorrectes»                 | Comprova majúscules i el número. Si no te'n recordes, demana un enllaç d'accés nou.                    |
| El mapa surt gris                                  | Comprova la connexió. Si ets al camp, només es veu el que havies visitat o baixat abans.               |
| «Només pots crear… a la teva ADF»                  | Has tocat fora del límit de la teva ADF o estàs veient una altra ADF. Canvia d'ADF a la pestanya ADF.  |
| «Coordenades fora del límit de l'ADF»              | El punt és fora de la frontera. Mou-te cap a dins i torna-ho a provar.                                 |
| La posició no es mou                               | OwnTracks ha d'estar oberta. Revisa permisos de localització i desactiva l'estalvi de bateria.         |
| Has perdut un enllaç d'accés                       | Els enllaços són d'un sol ús. Demana'n un de nou a qui gestiona la teva ADF.                           |
| Hi ha un hidrant que no existeix                   | Marca'l **Fora de servei** i escriu a Observacions què passa.                                          |
| He creat una incidència a l'ADF equivocada         | Canvia d'ADF a la pestanya ADF abans de crear. Si ja l'has creada, avisa qui gestiona la teva ADF.     |
| El mapa va lent al mòbil                           | Tanca pestanyes, desactiva el relleu 3D i baixa el mapa offline de la teva zona.                       |
| Surto del camp sense cobertura i no puc desar      | És així a propòsit: sense xarxa l'app no escriu. Apunta-ho i entra-ho en tornar.                       |
| M'he deixat la sessió oberta en un mòbil compartit | Ves a **Sistema → Usuaris → Tanca sessió**. Les dades privades s'esborren de la memòria del navegador. |

---

## 23. Esborrar un hidrant {#esborrar-hidrant}

<!-- min: coordinador -->

Només ho has de fer si el hidrant **no existeix** (s'ha desmuntat, estava mal situat i ja hi ha el bo, etc.). Si existeix però no funciona, no l'esborris: marca'l **Fora de servei**.

1. Obre el hidrant al mapa.
2. Prem **Editar**.
3. Prem **Esborrar hidrant**.
4. Confirma.

L'esborrat queda pendent de publicar a OpenStreetMap; no has de fer res més.

---

## 24. Exportar llistes a PDF {#exportar-pdf}

<!-- min: coordinador -->

1. A **Informes**, obre **Hidrants**, **Incidències** o **Punts d'interès** i cerca o filtra el que vulguis.
2. Prem el botó **PDF** al costat del filtre.

El PDF porta el nom de l'ADF, el filtre aplicat, el total i la llista. Serveix per imprimir la revisió anual o per portar-la al camp.

---

## 25. Compartir el seguiment amb les altres ADFs {#compartir-seguiment}

<!-- min: coordinador -->

Per defecte, les posicions dels teus voluntaris només les veu la teva ADF. Si l'ADF decideix compartir-les (per exemple, en un incendi gran on treballen diverses ADFs):

1. Ves a **Seguiment**.
2. A la secció **Compartir seguiment**, activa el commutador.

Mentre estigui activat, les altres ADFs veuen les vostres posicions al mapa (capa **Posicions OwnTracks**) i vosaltres veieu les de les ADFs que també comparteixen. Pots desactivar-ho quan vulguis.

A **ADF**, el resum de la teva ADF mostra **Seguiment compartit: Sí / No**.

---

## 26. Gestionar els usuaris de la teva ADF {#gestionar-usuaris}

<!-- min: coordinador -->

Ves a **Sistema → Usuaris**. A la teva targeta hi veuràs el nom de la federació de la teva ADF, si en forma part. A sota surt **Gestió d'usuaris** amb la teva ADF i la gent que hi ha.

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

Si l'enllaç es perd o caduca, genera'n un de nou amb la icona de la clau.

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

## 27. Configurar el bot de Telegram de l'ADF {#telegram}

<!-- min: coordinador -->

Serveix perquè el grup de l'ADF rebi avisos quan es crea o s'edita un hidrant i quan es reporta una incidència.

Ves a **Sistema → Ajustos → Notificacions de Telegram**. Són quatre passos; l'assistent els va marcant com a fets.

1. **Crea el grup de l'ADF a Telegram.** Botó **Nou grup**, un nom (per exemple «ADF … Avisos») i afegeix-hi la gent. Has de ser administrador del grup per afegir-hi el bot.
2. **Crea el bot.** A Telegram, escriu a **@BotFather** → **/newbot**. Et demana dos noms: el nom visible i un nom d'usuari que ha d'acabar en `bot`. Et dona un **token**.
3. **Enganxa el token** a l'app i prem **Validar bot**. El token és una contrasenya: es guarda xifrat i no es comparteix amb ningú.
4. **Vincula el grup.** Prem **Vincular grup de Telegram** i, a Telegram, tria el grup del pas 1. L'enllaç té un codi d'un sol ús que caduca als 15 minuts.

Si algun dia treuen el bot del grup, el pas 4 torna a aparèixer per tornar-lo a vincular sense crear-ne un de nou.

Un cop vinculat, la mateixa secció mostra l'**enllaç per entrar al grup**: comparteix-lo amb qui hi hagi d'entrar. Si no en surt cap, fes el bot administrador del grup amb el permís d'invitacions.

Si un avís no es pot enviar, la fitxa ho diu: «L'últim enviament al grup ha fallat», amb l'hora i el motiu. També en rep un avís el bot d'administració de l'app, com a molt un cada mitja hora per ADF. Quan un enviament torna a sortir bé, l'avís desapareix sol.

Consell: fes una prova després de configurar-lo (crea una incidència de prova i tanca-la) per comprovar que arriba l'avís.

---

## 28. Rutina recomanada {#rutina}

<!-- min: coordinador -->

- **Cada setmana:** mira **Informes → Hidrants**, filtra «No revisat» i reparteix la revisió entre els voluntaris.
- **Cada setmana:** revisa les incidències obertes i tanca les que ja no calguin.
- **Cada mes:** comprova que el grup de Telegram rep els avisos i que la gent que ha marxat no té usuari actiu.
- **A l'inici de campanya:** recorda a tothom d'instal·lar l'app i baixar el mapa offline.

---

## 29. Problemes habituals de gestió {#problemes-coordinador}

<!-- min: coordinador -->

| Situació                                  | Solució                                                                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| «Usuari o contrasenya incorrectes»        | Comprova majúscules i el número. Si no te'n recordes, demana un enllaç d'accés nou.                                              |
| L'enllaç d'accés ha caducat               | Genera'n un de nou amb la icona de la clau a la fila de la persona.                                                              |
| Un voluntari diu que no veu els hidrants  | Comprova que ha triat l'ADF correcta i que té sessió. Si l'ADF és nova, pot trigar a tenir hidrants.                             |
| Els avisos de Telegram no arriben         | Comprova el bot a **Sistema → Ajustos → Notificacions de Telegram** i que el bot és al grup. Si l'han tret, torna a vincular-lo. |
| Un voluntari ha creat un hidrant duplicat | Esborra el dolent (icona de la paperera) i deixa el bo.                                                                          |
| Cal nomenar un altre coordinador          | Edita la persona i canvia el rol.                                                                                                |
| Algú marxa de l'ADF                       | Esborra l'usuari. Si només és una baixa temporal, deixa'l i genera-li un enllaç nou.                                             |
| El mapa surt gris                         | Comprova la connexió. Al camp, només es veu el que s'havia visitat o baixat abans.                                               |
| La posició no es mou                      | OwnTracks ha d'estar oberta, amb permisos de localització i sense estalvi de bateria.                                            |

---

## 30. Gestionar ADFs {#gestionar-adfs}

<!-- min: admin -->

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

## 31. Usuaris de qualsevol ADF {#usuaris-totes-adfs}

<!-- min: admin -->

A **Sistema → Usuaris → Gestió d'usuaris** veus tots els usuaris agrupats per ADF, amb els que no tenen ADF al grup «Sense ADF». A cada fila hi surt el nom de la federació de la seva ADF, si en té.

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

A la targeta de dalt de **Sistema → Usuaris** tens el selector **Veure com**. Serveix per comprovar què veuria un coordinador, un voluntari o un visitant sense sessió, sense canviar el teu usuari.

- Escull un rol i l'app amaga el que aquell rol no pot fer.
- **Públic (sense sessió)** mostra el mapa tal com el veu qui no ha entrat: només dades públiques i cap acció d'edició.
- Torna a **Administrador** per recuperar els teus permisos. Amb la vista pública, el formulari d'entrada queda desactivat i el selector és a **Sistema → Usuaris**.
- Els canvis que facis mentre «veus com» queden registrats amb qui ets de debò i amb el rol simulat (queda a l'auditoria).
- Si l'ADF activa és en una federació, la vista de coordinador o voluntari també en veu els comunicats i els esdeveniments d'agenda de federació. Si l'admin té rol de federació i l'ADF efectiva és de la mateixa federació, els pot gestionar.

---

## 32. OpenStreetMap {#openstreetmap}

<!-- min: admin -->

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

## 33. Monitoratge {#monitoratge}

<!-- min: admin -->

Ves a **Sistema → Ajustos**. A baix hi ha les tres seccions de monitoratge, que només veu l'administrador: **Errors**, **Accessos** i **Resum**.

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

## 34. Casos pràctics {#casos-practics}

<!-- min: admin -->

### Una ADF nova

1. Crea l'ADF amb el número, el nom i les relacions OSM.
2. Comprova que els límits s'han calculat (superfície al resum).
3. Baixa els hidrants d'OSM (**ADF → botó OSM**).
4. Crea el primer coordinador a **Sistema → Usuaris** i envia-li l'enllaç d'accés.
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

**Sistema → Usuaris → Veure com → Voluntari**. Comprova que no li surten accions que no pot fer i torna a **Administrador**.

---

## 35. Problemes habituals d'administració {#problemes-admin}

<!-- min: admin -->

| Situació                                           | Solució                                                                                                                          |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| «Usuari o contrasenya incorrectes»                 | Comprova majúscules i el número. Si cal, genera un enllaç nou des de la seva fila.                                               |
| Els límits d'una ADF no es calculen                | Comprova que les relacions OSM existeixen i són les correctes; després **Recalcular límits**.                                    |
| No puc pujar un hidrant a OSM                      | Mira l'estat: si és **REVIEW**, corregeix les dades; si és **CONFLICT**, resol la diferència primer.                             |
| Un hidrant surt com a `MISSING_IN_OSM`             | Algú l'ha esborrat a OSM. Decideix si el tornes a crear o el descartes.                                                          |
| Un usuari no pot entrar i l'enllaç ha caducat      | Genera un enllaç nou des de la seva fila.                                                                                        |
| El panell de monitoratge no carrega                | Torna-ho a provar; si persisteix, mira la salut del servei al servidor.                                                          |
| Cal esborrar una ADF                               | Comprova abans quins usuaris i hidrants hi ha. L'esborrat no es pot desfer.                                                      |
| Els avisos de Telegram no arriben                  | Comprova el bot a **Sistema → Ajustos → Notificacions de Telegram** i que el bot és al grup. Si l'han tret, torna a vincular-lo. |
| La fitxa diu «L'últim enviament al grup ha fallat» | Comprova que el bot és al grup i que hi pot escriure. Quan un enviament torni a sortir bé, l'avís desapareix sol.                |
| Un voluntari no veu els hidrants                   | Comprova que ha triat l'ADF correcta i que té sessió. Si l'ADF és nova, baixa'n els hidrants d'OSM.                              |

---

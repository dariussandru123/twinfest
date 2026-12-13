# Festival Twin · NIBIRU

## Navigare

La prima deschidere alege un profil demonstrativ. Meniul lateral păstrează paginile festivalului în aceeași ordine. Apasă pe titlul **Simulare** sau **Timp real** ca să restrângi sau să extinzi separat fiecare grup. Pe telefon și când meniul este ascuns, poți comuta rapid între cele două moduri din bara de sus.

- **Simulare** include **Configurare** pentru administratori și **Harta simulării** pentru urmărirea publicului și **Simulări paralele** pentru compararea programelor artiștilor.
- **Timp real** reunește **Monitorizare live**, **Camere** și **Alerte**. Numărul alertelor active rămâne vizibil și când grupul este restrâns. Ceasul de monitorizare avansează independent de simulare. Datele sunt demonstrative.

Panoul general, Teren GIS, Program artiști și Echipă rămân accesibile în ambele moduri, în funcție de rol. Operatorii au acces doar la modul **Timp real** și la paginile comune permise. Poți folosi `#acasa` pentru Panou general, `#simulare` pentru simulare sau `#live` pentru monitorizare.

Poți schimba pagina și reveni la editor fără să pierzi sesiunea. Confirmă planul prin „Deschide harta” sau „Salvează” în editor. Simularea și monitorizarea preiau geometria salvată. Programul demonstrativ folosește trei scene. Dacă imporți alt teren, primele trei scene primesc datele exemplu.

Asistentul GIS, Asistentul AI și generarea de imagini folosesc OpenRouter prin serverul local. Programul artiștilor folosește date reale de la Deezer și Last.fm și se salvează în browser, ca planul GIS. Numărătorile, camerele, alertele, scenariile și simulările paralele sunt demonstrații. Modificările din aceste ecrane se păstrează până la reîncărcare.

## Hazard demonstrativ

Butonul **Pornește hazardul**, vizibil doar în bara de sus a paginii **Alerte**, pornește o serie de incidente simulate pentru **Timp real**. Seria folosește un ceas separat la viteza normală, începând la 22:30. Transmisiunea accelerată rămâne independentă. Prima alertă apare în aproximativ 15 secunde, următoarele la intervale aleatorii de 25–45 de secunde. Seria se încheie cu ploaie și o avertizare de furtună și durează aproximativ 15 minute. Incidentele modifică doar citirile senzorilor: numărătorile camerelor, stația meteo și termoviziunea dronei. Regulile de alertă le detectează din aceste citiri.

- **Public peste capacitate**, **Aglomerație la servire** și **Semnal video întrerupt**: alertele inițiale, acum declanșate de incidente.
- **Golire bruscă a zonei**: publicul unei scene scade cu peste 30% în trei minute, cu toate camerele online.
- **Posibil conflict în public**: un sector se golește cu peste 40% în mai puțin de 90 de secunde, iar totalul zonei rămâne stabil.
- **Ploaie puternică**: peste 4 mm/h. Publicul se mută de la scene spre bar și ieșiri, iar barul poate depăși capacitatea.
- **Punct fierbinte · termoviziune**: peste 60 °C (Ridicată) sau peste 85 °C (Critică), la grătare, la generator sau lângă ieșire.
- **Posibilă persoană rănită · termoviziune** apare prima în exercițiu. Drona semnalează o siluetă caldă (≈35 °C) rămasă nemișcată cel puțin 10 secunde în vegetație, lângă o alee. În **Vezi termoviziunea** apare detaliul ×5 de la prima detecție. Apasă **Ansamblu** pentru a vedea poziția pe teren. În **Camere → Detecție termică**, ambele vederi sunt afișate simultan, iar valorile se actualizează. Simularea acestei detecții rulează local, fără generare AI sau consum de credit.
- **Avertizare meteo · cod portocaliu**: rafale puternice și evacuare. Alerta arată ce procent din public a plecat. Ieșirea se aglomerează în timpul evacuării.

În **Centrul de alerte**, selectează un incident din jurnal. Ai la îndemână zona GIS, perspectiva camerei sau a dronei și echipa responsabilă. **Localizează** apropie harta live de ultima poziție cunoscută. Pentru alertele de zonă apare reperul zonei. Avertizările pentru tot festivalul păstrează imaginea de ansamblu.

În **Vezi cadrul alertei** sau **Vezi termoviziunea**, aplicația afișează imediat o simulare 3D locală. Ora, data, vremea, sursa și datele incidentului se păstrează de la prima detecție, inclusiv după miezul nopții. Camera de pe stâlp surprinde coada sau sectorul vizat. Drona acoperă trecerea la nivel, vremea, pierderea de semnal și detecțiile termice.

În profilul Administrator, alertele noi, cu excepția celei de posibilă persoană rănită, pornesc automat pregătirea imaginii, inclusiv din Monitorizare live sau Camere. O generare nouă poate consuma credit OpenRouter. Deschiderea cadrului și reîncărcarea jurnalului nu pornesc alte generări. Se trimit perspectiva 3D, geometria relativă și contextul alertei. Modelul implicit pentru alerte este `google/gemini-3.1-flash-image-preview` și poate fi schimbat prin `OPENROUTER_ALERT_IMAGE_MODEL`. Browserul păstrează până la 24 de cadre pentru reutilizare între profiluri. Dacă serviciul nu răspunde, rămâne vizibilă simularea locală. Aceste reconstrucții sunt ilustrative și sunt excluse din estimările de public și din detecția alertelor.

Pentru demonstrația cu două profiluri, deschide două file ale aplicației în același browser, la aceeași adresă și cu același eveniment. În fila echipei deschide **Alerte** și selectează echipa sau **Toate echipele**. La atribuire sau când localizezi o alertă în lucru, celelalte file conectate primesc poziția pentru două minute. La rezolvare, marcajul partajat se retrage. Jurnalele și ceasurile rămân independente. Mesajele circulă local între file, fără notificări externe.

Fiecare alertă nouă apare în notificări și pe harta live. În timelapse, alerta de barieră se rezolvă automat la 3 minute virtuale după ridicare. O întrerupere video se rezolvă după ce toate camerele din zonă transmit din nou timp de 3 minute virtuale. Pauza oprește numărătoarea. Dacă problema reapare în acest interval, alerta rămâne deschisă. Jurnalul afișează ora rezolvării automate. Celelalte alerte, inclusiv cele din exercițiul de hazard, rămân deschise până când un operator apasă **Marchează ca rezolvată**. Atribuirea către o echipă schimbă starea în **În lucru**. Reaparițiile aceleiași probleme în aceeași zonă actualizează alerta existentă și păstrează ora inițială și responsabilul.

Pentru alertele care necesită confirmare manuală, după 30 de secunde reale fără o nouă detecție, alerta apare cu **De verificat** și un marcaj galben pe hartă. În detalii vezi ora ultimei detecții. Jurnalul se păstrează la reîncărcarea aceleiași file, separat pentru fiecare eveniment. Oprirea exercițiului din **Alerte** oprește incidentele rămase.

## Simularea publicului

**Simulare** se deschide în prima zi, la ora de acces configurată. La Nibiru, harta pornește aproape de poarta principală și se retrage treptat în primele șase minute simulate. Punctele mov reprezintă grupurile care urmează să intre în următoarele 90 de secunde. Aceste persoane intră în total doar când trec de poartă. Apasă **Redă** pentru a parcurge zilele în ordine. La viteza inițială de 0,5× trece un minut de festival pe secundă. La 0,1× poți urmări mai ușor grupurile. Butonul cu săgeată circulară revine la începutul festivalului.

Cursorul permite alegerea oricărui minut, inclusiv după miezul nopții. Graficul arată publicul prezent, iar banda de sub el marchează intervalele cu cel puțin o zonă aglomerată. Modelul calculează cererea la fiecare 5 minute. Între estimări, harta urmărește grupuri de mărimi diferite. Un cerc mare se poate împărți în mai multe grupuri mici, care pleacă din același loc. Numărul de persoane se păstrează la fiecare separare. Selectează un cerc pentru a opri redarea și a vedea detaliile grupului.

Grupurile intră în paralel, se pot împărți la prima intersecție și se opresc la puncte de întâlnire din afara culoarelor principale. Pentru tranzit folosesc rețeaua de alei. La capetele traseelor pot părăsi culoarul ca să ajungă în public, la un bar, la mâncare sau la toalete. Spectatorii ocupă întâi locurile din fața scenei și rămân acolo pe durata vizitei. La final, rândurile din spate încep să plece. La concerte consecutive, o parte din public rămâne pentru următorul artist.

În **Configurare → Acces și transport → Editează traseele** poți selecta sau desena o alee, modifica punctele, lățimea și sensul de mers sau schimba regimul porților. Pentru o alee nouă, pornește și termină pe puncte ale rețelei. Poarta Acces 2 este închisă inițial. La salvare se verifică suprafața pietonală și legăturile spre scene și ieșiri. Traseele sunt memorate în browser pentru geometria planului. Planurile importate fără rețea folosesc suprafețele pietonale din GIS.

Modelul folosește algoritmul Dijkstra pentru rutele spre fiecare destinație. Costul unui segment depinde de lungime, lățime și traficul repartizat în intervalul de cinci minute. Traseul ales pentru o deplasare rămâne stabil la derulare. Vremea și aglomerația influențează durata mersului. Modelul lucrează cu grupuri și lățimi estimate pentru demonstrație. Nu simulează coliziunile dintre persoane.

- **Densitate** colorează culoarele și punctele de la turcoaz la galben și roșu în funcție de aglomerarea locală. La zoom apar membrii grupurilor. Numărătorile și procentele din Simulare folosesc pozițiile grupurilor de pe hartă. În dreptul porților sunt numărate grupurile de pe culoarele de acces. Când sunt deschise ambele porți, contorul le cumulează.
- **Notificările de pe hartă** anunță artiștii principali cu până la 30 de minute înainte, concertele în desfășurare, momentele artistice și închiderea barierei feroviare. La fiecare scenă vezi câți spectatori au ajuns, câți se apropie și câți pleacă. Apasă un mesaj pentru a selecta zona sau folosește săgețile pentru a vedea evenimentele simultane.
- **Fluxuri** evidențiază direcția grupurilor aflate în mers. Traseele ocolesc clădirile și zonele fără acces pietonal de pe hartă. Dacă două puncte nu sunt conectate pe plan, traseul lipsește. În **Plan** poți inspecta doar terenul, de sus sau în 3D.
- Alege o zonă pentru a-i vedea graficul, capacitatea și ora de vârf. Când alegi o scenă, harta se apropie de public. Apasă din nou pentru a reveni la vederea anterioară și la total. În **Vârfuri de aglomerație** poți sări la un interval aglomerat.

**Configurare → Acces și transport** include orarul demonstrativ al trecerilor feroviare. Trenurile trec fără oprire. Pentru fiecare tren setezi ora trecerii și durata de închidere înainte și după aceasta. Intervalele suprapuse se unesc. Orarul vechi păstrează orele introduse ca ore de trecere. În exemplu, 65% din fluxul exterior folosește traversarea aflată la trei minute de mers de poartă. La redeschidere, coada se eliberează treptat. Numărul zilnic de participanți rămâne același.

**Ecran complet** păstrează ceasul, prognoza, orarul și comenzile de redare. Alege un tren pentru a vedea trecerea la nivel. Simularea face pauze de patru secunde la evenimente, la schimbarea barierei, la alerte meteo și la aglomerație. Poți continua imediat sau poți opri definitiv reluarea cu butonul Pauză. Jurnalul se raportează la ora simulată și rămâne separat de monitorizarea live.

**Meteo aleatoriu** schimbă prognoza pe ore doar pentru ziua selectată, până la reîncărcare. Ploaia și căldura pot amâna sosirile, pot grăbi plecările și modifică distribuția între scene, servire și alei.

Simularea folosește participanții fiecărei zile și artiștii programați pe scenele din plan. Popularitatea măsurată sau atracția manuală influențează alegerea scenei. Publicul începe să se adune cu până la 45 de minute înainte și se dispersează timp de 25 de minute după spectacol. Concertele simultane concurează pentru aceiași spectatori. În Program vezi potențialul unui concert, iar Simulare ține cont și de publicul efectiv prezent la ora aleasă. Capacitățile, duratele și reacția la vreme sunt ipoteze demonstrative. Estimarea este separată de monitorizarea video.

## Simulări paralele

În **Simulare → Simulări paralele** (`#laborator`, inclusiv vechiul link `#raport`), deschizi direct fila **Vezi simulările**. Alege ziua, numărul de programe, variația publicului și vremea, apoi apasă **Start**. Schimbarea zilei revine la setări și așteaptă o nouă pornire. După calcul poți trece la **Compară programele** și **Rezultate**.

**Rezultate** arată orele propuse pentru concerte, cât timp ar fi scenele pline și unde s-ar aduna cei mai mulți oameni în raport cu locurile disponibile. Poți alege ce vrei să reduci, durata aglomerației sau aglomerația la ora de vârf. Aceleași programe pot da rezultate diferite în funcție de criteriu.

În **Compară programele**, alege vremea și numărul de participanți pentru a vedea cum se schimbă clasamentul. Apasă pe un rând pentru a vedea programul zilei și graficul pe ore. Poți descărca varianta în CSV. Programul salvat rămâne neschimbat.

**Simulare nouă** redeschide setările. Poți alege câte programe compari (12, 24 sau 36), cu cât poate varia publicul (0, ±10, ±20 sau ±30%) și cum va fi vremea. Implicit comparăm programul actual și 23 de alternative. Pentru fiecare testăm prognoza zilei, canicula și furtuna, cu publicul estimat, cu 30% mai mulți și cu 30% mai puțini participanți. Păstrăm scenele, durata fiecărui concert, momentele speciale și trecerile trenurilor. Dacă nu avem suficiente intervale libere, comparăm doar variantele distincte.

**Vezi simulările** arată toate programele la aceeași oră, cu aceeași vreme și același număr estimat de participanți. Selectează un grafic pentru a opri redarea și a vedea detaliile. La final, pagina revine la rezultate. Fiecare simulare contează la fel în calculul mediei. Intervalele de cinci minute în care mai multe scene sunt pline se numără o singură dată. Calculele rulează local, fără să consume credit AI.

Estimările provin din modelul de cerere. Nu includ simularea individuală a traseelor pietonale și nu constituie o validare a siguranței evenimentului.

## Monitorizare video în demo

În Panou general verifici configurația și artiștii principali. În **Monitorizare live**, redarea primei zile pornește automat la 120×. Bara arată progresul până la închidere. Poți pune pauză, continua din același moment și schimba viteza între 1× și 480×. Harta, camerele și alertele simulate urmăresc aceeași oră. La final, **Reia ziua** pornește din nou de la deschidere. Deschide Camere, alege o zonă și apoi o sursă pentru a vedea ora cadrului, estimarea din sector și totalul zonei. În Alerte poți atribui o problemă unei echipe și îi poți actualiza starea.

În **Monitorizare live**, comută între **Alerte** și **Densitate** deasupra hărții GIS 2D. Redarea continuă de la aceeași oră și păstrează viteza sau pauza. În **Alerte**, selectează o cameră pentru a vedea zona în panoul video sau deschide un incident de pe hartă ori din listă.

În **Densitate**, cercurile și lista arată estimările în persoane pe metru pătrat. Alertele continuă să fie înregistrate în fundal. Selectează un cerc sau numele zonei ca să o evidențiezi. Cercurile au dimensiune și poziție fixe pe hartă. Numărul și culoarea se actualizează odată cu măsurătorile. Fiecare poartă are propria estimare. Selectează o alee pentru a localiza vârful de densitate. După o aglomerare, aleea rămâne vizibilă încă patru minute de festival, cu valoarea curentă. Galbenul apare de la 1,5 pers./m² și roșul de la 3 pers./m². Dacă lipsește semnalul sau suprafața nu este cunoscută, zona rămâne fără valoare numerică. Animația publicului rămâne în **Harta simulării**.

Exemplul NIBIRU simulează 30 de camere fixe și o singură dronă. Camerele fixe actualizează numărătorile la 5 secunde. În transmisia accelerată, alertele urmăresc inclusiv bariera feroviară, ocuparea zonelor și întreruperile de semnal. Sectoarele, capacitățile și pragurile sunt ipoteze de prezentare, fără calibrare pe teren.

În **Camere**, vederea aeriană apare lângă șase miniaturi 3D de pe stâlpi. Selectează o zonă și apoi camera din **Sursă video**. Unghiul, înălțimea și sectorul urmăresc camera respectivă, inclusiv în ecran complet. Selectează un artist pentru profil, scenă, intervalul concertului și publicul estimat. Portretele folosesc datele din profilul Deezer și, pentru artiștii primei zile, adrese foto de rezervă. Dacă imaginile nu sunt disponibile, apar inițialele.

**Detalii aeriene 8×.** În Monitorizare live, cele șase zone împart un singur decupaj de 752 × 560 px. Modelul de super-rezoluție reconstruiește 64 de subpixeli pentru fiecare pixel sursă, într-o imagine de 6016 × 4480 px. Numărătorile și alertele sunt independente de imaginea reconstruită.

Procesarea rulează local într-un Web Worker. La încărcare, browserul afișează cadrul sursă sau o previzualizare din `public/media/day-details` până la decodarea rezultatului. Rezultatele pentru seria inclusă se păstrează în IndexedDB când este disponibil. Pentru seriile personale și arhiva serverului, aplicația păstrează în memorie ultimele trei detalii. Un browser fără suport pentru procesare păstrează imaginea disponibilă. Nu se fac cereri de generare către un serviciu AI.

În **Camere → Dronă** vezi tot terenul în același cadru, inclusiv scenele, intrările, campingul și parcările. Drona se deschide în modul **Color**. Când există o fotografie etalon, ea apare înainte de primul cadru generat, fără oră de captură simulată. Poți compara imaginea cu **GIS 3D** sau comuta pe **Termoviziune**. Previzualizarea GIS funcționează local, inclusiv offline, fără consum de credit. Din **Monitorizare live** poți deschide direct vederea termică.

Altitudinea virtuală și orientarea se adaptează automat limitelor planului salvat. Drona afișează totalul din zonele cu citiri valide de la camerele fixe, fără a dubla numărătoarea. Dacă planul importat nu are camere fixe, panorama rămâne disponibilă fără estimarea publicului.

Se folosesc până la trei observații recente pe sursă, cu o vechime maximă de 15 secunde. Mediana reduce efectul unei citiri izolate. Observațiile suprapuse se combină prin medie, iar estimările din sectoare distincte se însumează. Când un sector rămâne fără acoperire, zona sa dispare din total pentru întreaga fereastră comparată. Publicul estimat se referă doar la persoanele prezente în zonele acoperite.

## Ziua 1 din dronă

În **Camere → Dronă 01 · Vedere aeriană** găsești 40 de cadre color și 40 de cadre termice la 1672 × 941 px, de la 16:00 până la 05:00 inclusiv. Trecerea între **Color** și **Termoviziune** păstrează ora festivalului. Transmisiunea afișează ultimul cadru disponibil la ora curentă, fără comenzi de derulare. Ambele serii sunt incluse și în fișierul HTML offline. Deschiderea, redarea și descărcarea nu folosesc credit.

Seriile folosesc fotografia etalon NIBIRU, două referințe create cu AI și o simulare locală a publicului și parcărilor. Scenariul inițial ia în calcul programul demonstrativ, popularitatea inițială a artiștilor, vremea pe ore și vechiul model de transport. Seria inclusă este o înregistrare a scenariului inițial. Simulările noi folosesc trecerile feroviare. Termoviziunea folosește alb pentru suprafețele mai calde. Contrastul simulat variază cu aglomerația, echipamentele active, răcirea terenului și ploaia. Temperatura în °C provine din prognoza simulată. Cadrele nu conțin măsurători termice. Numărul de persoane afișat provine din simulare. Imaginile din arhivă nu intră în fluxul de măsurători live.

Dacă modifici configurația, datele fiecărei fotografii rămân cele de la salvare. Un administrator poate alege **Adaptează gratuit** pentru planul NIBIRU original. Browserul înlocuiește albumul **Seria mea** din IndexedDB doar după ce a pregătit ambele moduri. Albumele color mai vechi rămân accesibile. Dacă ștergi datele browserului, păstrezi accesul la seriile incluse. Pentru refacerea fișierelor demonstrative din `public/media/day-1` și `public/media/day-1-thermal`, rulează `npm run render:day` și apoi `npm run build`. Pentru refacerea exclusivă a imaginilor termice, folosește `npm run render:day -- --thermal` înainte de compilare.

**Versiune AI opțională** cere confirmare separată pentru fiecare mod. Generează doar cadrele AI lipsă din modul ales, în ordine. Serverul păstrează cadrele color în `camera-archive/day-1`, iar pe cele termice în subfolderul `thermal`. Redeschiderea aplicației nu pornește și nu reia generarea. Dacă părăsești pagina, serverul termină cadrul solicitat. Un interval pentru care plata este incertă rămâne rezervat. Verifică arhiva și istoricul furnizorului înainte de orice intervenție manuală asupra acelor fișiere.

## Cadre AI pentru camerele fixe și dronă

Pornește serverul local prin `Porneste-Festival-Twin.cmd`. Dacă era deja pornit la actualizarea codului, oprește-l cu Ctrl+C și deschide din nou lansatorul. Fișierul HTML deschis direct funcționează doar pentru vizualizarea demo. Serverul folosește aceeași cheie `OPENROUTER_API_KEY` ca asistentul GIS. Setările de generare a imaginilor rămân pe server.

Pentru o singură imagine, alege o cameră pe stâlp din **Camere** cu profilul Administrator. În lipsa unui incident, selectarea și schimbarea sursei afișează numai previzualizarea 3D locală. Pentru o alertă activă, camera asociată arată cadrul incidentului și ora primei detecții. **Generează cadrul AI** cere o singură imagine color, cu perspectiva, vremea, ora și numărătorile sectorului la apăsare. Comanda poate consuma credit OpenRouter. Poți reveni la **Model 3D** sau redeschide rezultatul din sesiune. Generarea unui cadru individual nu pornește analiza video ori o serie. Modelul se poate configura separat prin `OPENROUTER_POLE_IMAGE_MODEL`.

Pentru o serie, extinde **Generare în serie** pe stâlp sau **Generare opțională de cadre AI** pe dronă. Alege sursa și o serie de 10 până la 15 cadre. Camerele pe stâlp oferă doar imagini color. Drona are serii separate pentru Color și Termoviziune. Cu **Generează seria** pornești pregătirea imaginilor pentru sursa și modul alese. Fiecare imagine generată consumă credit OpenRouter.

Pentru planul NIBIRU, fiecare cerere descrie festivalul Beach, Please! din stațiunea NIBIRU, Costinești, pe litoralul Mării Negre. Camerele fixe folosesc estimări pentru sectorul și zona urmărite. Drona folosește proiecția întregului plan, pozițiile zonelor și estimările disponibile pentru fiecare. Alte planuri importate folosesc propriile date geografice.

Generarea pornește doar la cererea administratorului. Primul cadru se cere imediat dacă sursa este disponibilă, apoi trec **cel puțin 20 de minute între două cereri pentru aceeași sursă**. Cele două moduri ale dronei împart acest interval. Cu stocarea locală activă, intervalul se păstrează și între filele deschise la aceeași adresă în același browser.

În **Camere → Deschide drona → Etalon** vezi fotografia NIBIRU de 1672 × 941 px din `public/media/nibirudroneimg.png`. Serverul o include automat, la rezoluția originală, la fiecare generare color sau termică. Pentru a schimba fotografia, înlocuiește fișierul, rulează `npm run build` și repornește serverul.

La fiecare generare a dronei trimitem proiecția GIS pentru poziții și fotografia etalon pentru texturi, lumină și scară. Comparăm pozițiile celor două parcări și ale campingului cu încadrarea etalonului. Când planul se schimbă, geometria salvată are prioritate. Un cadru anterior acceptat poate ajuta la continuitate. Camerele fixe și planurile altor festivaluri nu primesc fotografia NIBIRU.

Analiza imaginilor se taxează separat. Folosește cadrul generat original și, pentru dronă, o copie cu celule numerotate și proiecția GIS. Fotografia etalon și numărătorile demo rămân în afara analizei. Imaginile dronei sub 1280 × 720 px, cu încadrare greșită, repere deplasate sau aspect artificial sunt excluse. **Arată punctele** suprapune celulele acceptate pe cadru. Sunt afișate doar estimările cu un scor de încredere de cel puțin 70%.

**Monitorizare live → Imagini AI** și **Teren GIS** afișează densitatea relativă imediat după analiză. Fiecare sursă contribuie cu cel mai recent cadru valid, timp de 20 de minute de la primire. Redarea unei serii nu reînnoiește punctele. O zonă fără puncte nu are date suficiente. Rezultatele sunt simulări, fără efect asupra numărătorilor, alertelor sau geometriei salvate.

O serie de 10 cadre durează aproximativ 3 ore, iar una de 15 cadre durează 4 ore și 40 de minute, plus timpul necesar ultimului răspuns. Poți vedea fiecare cadru imediat ce sosește. Lasă fila deschisă pentru ca seria să continue. Poți închide dialogul și poți opri generarea din Camere sau din bara afișată pe celelalte pagini. Poți pregăti serii pentru maximum trei surse simultan. Cadrul deja solicitat poate fi taxat.

După finalizare, redarea locală pornește în buclă cu 3 secunde pentru fiecare imagine și nu consumă credit. Poți pune pauză sau alege o miniatură. Când stocarea locală este disponibilă, fiecare cadru se salvează în browser. După reîncărcare, seriile incomplete rămân în pauză până când apeși **Continuă generarea**. Se încarcă doar seriile compatibile cu planul GIS, intervalul și setările curente.

Termoviziunea imită aspectul unei camere în infraroșu și nu măsoară temperaturi. Numărătorile demo ghidează densitatea din imagine. Aplicația nu numără persoane din pixeli.

## Conturi, alerte în teren și apeluri

Când serverul local rulează, aplicația folosește conturi reale cu parolă, păstrate pe acest calculator în `comms-data/comms.json` (ignorat de git). Fișierul HTML offline păstrează profilurile demonstrative fără parolă.

- **Camera de control** (`http://localhost:5173/`): Administrator `mara`, Coordonator `andrei`, Operator `daria`, Analist `luca`.
- **Aplicația de teren** (`http://localhost:5173/field`): `ioana` și `radu` (Echipă acces), `vlad` (Echipă tehnică), `elena` (Coordonare teren).
- Parola demo este `festival` pentru toate conturile. Pe ecranul de conectare, apasă un cont ca să completezi formularul.

Fiecare filă are propria sesiune, deci poți deschide în același browser camera de control într-o fereastră și câțiva colegi din teren în altele. Nimic nu este expus în rețea: serverul răspunde doar la `localhost`.

**Alerte.** Coordonatorii, operatorii și administratorii trimit o alertă nouă din **Alerte → Trimite alertă** sau trimit în teren o alertă simulată din detaliile ei. Destinatarul este o persoană, o echipă sau toată echipa. În aplicația de teren, alerta apare cu sunet și vibrație. Primul coleg care apasă **Preiau** o preia, apoi o marchează **Rezolvată**. Camera de control vede fiecare pas, cu ora și persoana.

**Mesaje.** În **Timp real → Comunicare** vezi personalul din teren, cine este conectat și ce alertă are în lucru. Poți scrie fiecărei persoane sau canalului **Toată echipa**. Colegii din teren își scriu și între ei.

**Apeluri vocale și video.** Apelurile merg direct între browsere (WebRTC), fără servere externe. Serverul local transmite doar mesajele de inițiere. Dacă o filă nu poate folosi camera sau microfonul, apelul continuă cu o imagine desenată și fără sunet. Coordonatorul poate **transfera** un apel activ: persoana din teren îl sună imediat pe colegul ales, iar coordonatorul iese din apel. Cu mai multe file pe același calculator, folosește căști sau oprește microfonul într-una dintre ele, altfel apare ecou.

Administratorul creează, modifică și șterge conturi din **Echipă**, cu utilizator, parolă, rol și echipă. Contorul de mesaje necitite și alertele preluate apar ca notificări în orice pagină.

## Configurare

Teren GIS afișează planul salvat în browser sau demonstrația NIBIRU. Schimbă numele, importă un fișier sau continuă cu harta existentă. „Deschide harta” păstrează în browser versiunea modificată. „Configurare AI” te aduce înapoi din editor.

Importul acceptă GeoJSON (.geojson sau .json), KML (Placemark), GPX (puncte, rute și trasee) și CSV în WGS84. Pentru CSV folosește coloanele lat și lon, opțional name, kind și height_m. Pagina include un model descărcabil. Poți separa coloanele cu virgulă sau punct și virgulă. Aplicația transformă punctele în amprente estimate și descompune geometriile multiple. Exportul păstrează geometria rezultată în GeoJSON.

## Limitele terenului

Pentru un perimetru explicit folosește un Polygon sau MultiPolygon GeoJSON cu `properties.kind` egal cu `boundary`. În lipsa lui se folosesc împreună suprafețele importate de tip zone, walkable, walkable_slow, camping, parking și bus_stop. Liniile și amprentele estimate din puncte nu definesc limite. Dacă harta nu are suprafețe de teren, pagina semnalează lipsa unei limite verificabile.

Selectează o suprafață în Teren GIS pentru a restrânge AI-ul la aceasta. Apasă pe × ca să revii la terenul întreg. Contururile se verifică local înainte de previzualizare. Dacă o cerere de amplasare aproximativă nu încape în poziția propusă, aplicația caută o translație a grupului în zona selectată, păstrând distanțele dintre obiecte. Dacă nu găsește o poziție potrivită sau cererea specifică distanțe exacte, respinge modificarea care ar ieși din teren. Aceste verificări nu detectează suprapuneri între construcții.

## Asistent GIS

Pentru AI este necesar serverul local cu internet. Cheile se pun în fișierul local `.env` din folderul proiectului (vezi „Chei API” mai jos). Fișierul vechi `.env.openrouter` funcționează în continuare și are prioritate. Valorile din fișiere au prioritate față de variabilele de mediu. Lansatorul Windows folosește openai/gpt-6.3-astra dacă fișierul nu specifică un model. Îl poți schimba prin OPENROUTER_MODEL cu un model compatibil cu răspunsuri JSON Schema. Repornește serverul când actualizezi codul lui. Fișierul cu cheia se recitește la fiecare cerere. Verifică numele modelului afișat la pornire sau ține cursorul peste OpenRouter în pagină.

Încearcă „Mută Scena 02 cu 20 m spre nord” sau selectează un element și scrie „Adaugă un bar la 40 m est de acesta”. Compară Înainte și După, verifică lista de operații și apasă Aplică sau Renunță. Poți anula și reface modificările în configurare. Asistentul poate muta, adăuga, duplica, redenumi, redimensiona, roti și șterge elemente, în limita a 30 de operații pe cerere.

OpenRouter primește instrucțiunea, selecția și un catalog cu denumiri, tipuri, dimensiuni și poziții relative în metri. Pentru mai mult de 1.500 de elemente trebuie să selectezi un reper și sunt trimise cele mai apropiate 1.000. Solicitările consumă credit OpenRouter. Verifică dacă planul propus corespunde terenului înainte de a-l folosi.

## Asistent AI

Butonul Asistent AI din bara de sus deschide o conversație cu un model din OpenRouter. Modelul se alege din lista de sus a conversației, cu modelele OpenRouter care pot apela instrumente și prețul lor per 1M tokeni (intrare / ieșire). Alegerea se păstrează în browser. Implicit este openai/gpt-5.4-mini; îl poți schimba pentru toți prin OPENROUTER_ASSISTANT_MODEL în `.env`.

La fiecare întrebare, pagina trimite serverului local datele curente: evenimentul și participanții pe zile, setările de acces și alerte, reperele terenului cu poziții aproximative față de scena principală, programul cu publicul estimat și verificările lui, ce cântă acum față de ce citesc camerele, monitorizarea, alertele, scenariile, trecerile trenurilor, vremea, echipa și rolul tău. Se trimit și ultimele cinci schimburi din conversație. Răspunsul apare pe măsură ce este scris și se poate opri.

**Modificări.** Asistentul poate schimba aplicația, în limita rolului tău:

- **Program:** mută un concert (zi, scenă, ore), adaugă un artist sau un moment special, șterge un set sau îl trece la Neprogramați. Artiștii noi sunt căutați apoi pe Deezer.
- **Hartă:** mută, adaugă, copiază, redenumește, redimensionează, rotește sau șterge elemente. Cererea trece prin Asistentul GIS, cu aceleași verificări ale terenului, folosind modelul ales în conversație.
- **Eveniment:** nume, loc, perioadă, ore, participanți pe zile, setările din Acces și transport și Limite și alerte.
- **Alerte:** atribuire unei echipe și stare.
- **Trenuri:** ora trecerii și minutele de închidere a barierei, trenuri noi sau șterse.
- **Echipă:** membri noi, nume, rol sau ștergere. Propriul profil nu se modifică, iar echipa păstrează cel puțin un administrator.
- **Scenarii:** alegerea scenariului de comparat sau o variantă nouă cu nume.

Nimic nu se schimbă direct. Fiecare cerere apare ca listă de modificări verificate: suprapuneri pe aceeași scenă, ore în afara programului, scene, alerte sau membri inexistenți. Modificările respinse sunt marcate cu motivul. **Aplică** le verifică din nou pe datele curente și le salvează ca paginile obișnuite. **Anulează** readuce starea dinainte, cât timp aceleași date nu au fost schimbate între timp. O modificare a hărții redeschide editorul Teren GIS pe planul nou; modificările nesalvate din editor se pierd.

Conversația se păstrează până la deconectare sau reîncărcare. Fiecare întrebare consumă credit OpenRouter: se trimit aproximativ 10.000 de tokeni, iar o modificare de hartă face încă o cerere. Sub fiecare răspuns apar modelul, tokenii folosiți și costul raportat de OpenRouter. Repornește serverul după ce actualizezi codul.

## Program artiști

Pagina Program artiști are trei zile reale (16–18 iulie) și trei scene, cu grilă și listă. Programul se salvează în acest browser. Exportă CSV pentru o copie.

Programul demonstrativ folosește artiști reali într-un program inventat și patru momente speciale (ceremonii, artificii, show de drone). La prima conectare, aplicația caută automat pe Deezer artiștii fără date și aduce fotografiile și popularitatea măsurată. Până atunci, sau în pagina offline, fiecare are o atracție 1–5 apropiată de publicul lui de pe Deezer. Un program salvat care conține doar artiștii inventați din prima versiune a demonstrației este înlocuit automat.

- **Import CSV.** Coloane: `artist` (obligatoriu), `zi`, `scena`, `inceput`, `sfarsit`, `gen`, opțional `durata` în minute și `tip` (`artist` sau `moment`). Ziua poate fi 1–3, numele zilei sau data. Orele sunt HH:MM, iar după miezul nopții se scrie 01:30. Separatorul poate fi virgulă sau punct și virgulă. Rândurile fără oră, cu o scenă necunoscută sau care se suprapun rămân în lista „Neprogramați”, cu o observație pentru fiecare rând. Dialogul oferă un model descărcabil.
- **Adăugare manuală.** Când scrii numele, serverul local caută artistul pe Deezer și afișează potrivirile cu fotografie și număr de fani. După alegere se aduc și ascultătorii Last.fm. Un artist negăsit poate fi adăugat cu atracția setată manual (1–5). Editarea permite schimbarea zilei, scenei și orelor, iar butonul Șterge îl scoate din program.
- **Popularitate.** Un scor 0–100 pe scară logaritmică: 1.000 de fani sau ascultători înseamnă 0, 10 milioane înseamnă 100. Media dintre fanii Deezer și ascultătorii Last.fm, când ambele există. Fără date, scorul vine din atracția setată manual (1–5).
- **Public estimat.** Se calculează pe zile, din participanții fiecărei zile (Configurare → Participanți). Cel mai popular artist al zilei, headlinerul, atrage 90% dintre participanți. Ceilalți atrag proporțional cu rădăcina pătrată a raportului dintre publicul lor și al headlinerului: cu 10 ori mai puțini fani înseamnă aproximativ o treime din publicul headlinerului. Cât timp două concerte se suprapun, cel mai popular își păstrează publicul, iar celelalte împart ce rămâne. Estimarea unui concert este vârful lui, comparat cu capacitatea scenei.
- **Momente speciale.** „Adaugă moment” pune pe o scenă o ceremonie, un foc de artificii, un show de drone sau alt moment. Momentele nu se caută pe Deezer: atracția lor (1–5) se setează manual și intră în publicul estimat ca la artiști, dar un moment nu este niciodată headlinerul zilei. Pe grilă au dungi și o steluță în loc de fotografie și se mută prin tragere ca un concert.
- **Culori pe popularitate.** Pe grilă, cu cât culoarea scenei e mai plină, cu atât artistul e mai popular: 80+, 60–79, 40–59, sub 40. Steaua marchează headlinerul zilei, triunghiul un concert peste capacitate. Legenda e deasupra grilei.
- **Tragere pe grilă.** În Grilă, trage un concert ca să-i schimbi ora (din 5 în 5 minute) sau scena. Trage un artist din „Neprogramați” pe o scenă ca să-l programezi, sau un concert în „Neprogramați” ca să-l scoți din program. Durata se păstrează. Suprapunerile și orele din afara programului festivalului sunt refuzate. Pe telefon, ține apăsat, apoi trage. Escape anulează.
- **LIVE pe hartă.** În Teren GIS, eticheta LIVE de deasupra unei scene arată cine cântă la ora demonstrativă (ziua 1). Un clic deschide artistul.

## Chei API

Serverul local citește cheile din `.env` la fiecare cerere. Pentru CARTO, `.env.local` are prioritate. Git ignoră aceste fișiere. Cheile rămân pe server.

```
OPENROUTER_API_KEY=...   # asistentul GIS și Asistentul AI · https://openrouter.ai/settings/keys
OPENROUTER_ASSISTANT_MODEL=...   # opțional, modelul implicit al Asistentului AI (altfel openai/gpt-5.4-mini)
CARTO_API_KEY=...        # fundalul hărții · https://carto.com/basemaps/apikey/
LASTFM_API_KEY=...       # opțional, ascultători și genuri · https://www.last.fm/api/account/create
```

Deezer nu necesită cheie. Fără cheia Last.fm, popularitatea folosește doar fanii Deezer. `npm run check` eșuează dacă o valoare din `.env` apare în alt fișier al proiectului, inclusiv în `dist/` sau în Festival-Twin.html.

## Demo rapid

Pe Windows, extrage arhiva și deschide `Porneste-Festival-Twin.cmd`. Este necesar Node.js 22. Lansatorul verifică pagina și resursele, apoi deschide [localhost](http://localhost:5173/) în browser. Păstrează fereastra serverului deschisă. Ctrl+C îl oprește. Dacă portul este ocupat, folosește adresa afișată în terminal. Pentru a păstra același plan salvat în browser, folosește mereu aceeași adresă și același port.

Arhiva include `dist/`. Poți rula `npm start` pentru demo fără să instalezi dependențele. Cu dependențele instalate, lansatorul recompilează automat la modificări.

Pentru prezentarea offline, deschide Festival-Twin.html în Chrome sau Edge și selectează Plan. Pe un dispozitiv fără WebGL 2 se folosește un plan local cu proiecție ortografică și volume simplificate.

Fundalul implicit este CARTO. GIS și simularea folosesc același stil vectorial CARTO prin MapLibre. Fără WebGL 2 rămân disponibile planul local și fundalul Satelit. Implicit, serverul local adaugă cheia CARTO Basemaps. Butonul cu cheia de lângă CARTO indică starea conexiunii. Dacă serverul nu are acces la CARTO, poți introduce o cheie pentru browser. Aplicația verifică stilul și o porțiune de hartă la CARTO, apoi încarcă fundalul vectorial direct în GIS și simulare. Cheia introdusă manual rămâne în memoria paginii până la reîncărcare sau până alegi „Folosește serverul”. Fără conexiune rămâne planul local al festivalului. Poți alege și Satelit din selectorul hărții.

Pentru demo, apasă Zonă pentru a vedea localitățile și drumurile, Teren pentru a încadra parcările și campingul, apoi Festival pentru a reveni la scene în 3D. Poți apăsa și pe reperul NIBIRU din vederea de ansamblu. Clădirile din fundal sunt extrudate când datele CARTO conțin o înălțime. Dimensiunile elementelor din festival vin din GeoJSON.

1. Comută între 2D și 3D. Rotița controlează zoomul, iar butonul drept permite rotirea. Butonul „Arată tot terenul” include parcările.
2. Caută Center Stage sau apasă pe categoria Scene. Pictograma ochi ascunde o categorie.
3. Apasă Editează harta. Alege un tip de element și apasă pe hartă ca să îl plasezi.
4. Selectează un element, apasă Mută și indică noua poziție. Poți modifica denumirea, scara și orientarea sau poți șterge elementul. Ctrl+Z anulează o operație în sesiunea de editare.
5. Salvează în browser. Exportă GeoJSON înainte de a schimba laptopul, browserul sau adresa aplicației. Stocarea locală pentru fișiere HTML poate varia în funcție de browser.
6. Importă un GeoJSON prin panoul Configurare. Înlocuirea devine permanentă în browser după Salvare. Fișierul original rămâne disponibil prin Restabilește NIBIRU.

## Dezvoltare

Cu Node.js instalat, rulează `npm install` în proiectul extras, apoi `npm run dev`. Adresa implicită este http://localhost:5173/. Reîncarcă pagina după modificări. Pentru verificare rapidă rulează `npm run check`. Comanda `npm run build` generează dist/ și documentul autonom Festival-Twin.html.

- src/app.jsx gestionează interfața, selecția și istoricul.
- src/festival/assistant.jsx construiește contextul Asistentului AI și afișează conversația; src/festival/actions.js verifică și aplică modificările propuse; assistant.mjs este ruta /api/assistant cu instrumentele modelului.
- src/geo.js gestionează geometria și validarea.
- src/map.js și src/plan.js gestionează afișarea MapLibre și planul local.
- public/data/site.geojson conține cele 380 de elemente furnizate. Referința vizuală este [harta NIBIRU](https://nibiru.net/harta).

## Limite

Limita de import este de 5 MB și 10.000 de elemente. Tipurile se bazează pe properties.kind. Noile elemente sunt dreptunghiuri sau linii pentru porți. Înălțimile și lățimile sunt orientative, iar imaginile satelit pot preceda construcțiile. Distanțele în metri folosesc o aproximație locală pentru terenul unui festival. Editorul nu validează siguranța terenului.

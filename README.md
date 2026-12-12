# Festival Twin · NIBIRU

## Navigare

Festival Twin se deschide în Teren GIS. În același meniu găsești Panou general, Configurare, Program artiști, Simulare, Scenarii, Monitorizare live, Camere, Alerte, Rapoarte și Echipă. Pe telefon, deschide meniul din colțul de sus. Pentru prezentare poți intra direct în Panou general adăugând `#acasa` la adresa aplicației.

Poți schimba pagina și reveni la editor fără să pierzi sesiunea. Confirmă planul prin „Deschide harta” sau „Salvează” în editor. Simularea și monitorizarea preiau geometria salvată. Programul demonstrativ folosește trei scene. Dacă imporți alt teren, primele trei scene primesc datele exemplu.

Asistentul GIS și Asistentul AI folosesc OpenRouter prin serverul local. Programul artiștilor folosește date reale de la Deezer și Last.fm și se salvează în browser, ca planul GIS. Numărătorile, camerele, alertele, scenariile și rapoartele sunt demonstrații. Modificările din aceste ecrane se păstrează până la reîncărcare.

## Monitorizare video în demo

În Panou general poți urmări evoluția publicului pe 5, 15 sau 60 de minute. Deschide Camere, alege o zonă și apoi o sursă pentru a vedea ora cadrului, estimarea din sector și totalul zonei. În Alerte poți atribui o problemă unei echipe și îi poți actualiza starea.

Exemplul NIBIRU simulează 30 de camere fixe cu un cadru la 5 secunde și două drone cu un cadru la 10 secunde. Fotografiile sunt ilustrative. Aplicația generează numărători demonstrative și nu prelucrează imagini reale. Sectoarele, capacitățile și pragurile sunt ipoteze de prezentare, fără calibrare pe teren.

Se folosesc până la trei observații recente pe sursă, cu o vechime maximă de 15 secunde. Mediana reduce efectul unei citiri izolate. Observațiile suprapuse se combină prin medie, iar estimările din sectoare distincte se însumează. Când un sector rămâne fără acoperire, zona sa dispare din total pentru întreaga fereastră comparată. Publicul estimat se referă doar la persoanele prezente în zonele acoperite.

## Configurare

Prima pagină afișează planul salvat în browser sau demonstrația NIBIRU. Schimbă numele, importă un fișier sau continuă cu harta existentă. „Deschide harta” păstrează în browser versiunea modificată. „Configurare AI” te aduce înapoi din editor.

Importul acceptă GeoJSON (.geojson sau .json), KML (Placemark), GPX (puncte, rute și trasee) și CSV în WGS84. Pentru CSV folosește coloanele lat și lon, opțional name, kind și height_m. Pagina include un model descărcabil. Poți separa coloanele cu virgulă sau punct și virgulă. Aplicația transformă punctele în amprente estimate și descompune geometriile multiple. Exportul păstrează geometria rezultată în GeoJSON.

## Limitele terenului

Pentru un perimetru explicit folosește un Polygon sau MultiPolygon GeoJSON cu `properties.kind` egal cu `boundary`. În lipsa lui se folosesc împreună suprafețele importate de tip zone, walkable, walkable_slow, camping, parking și bus_stop. Liniile și amprentele estimate din puncte nu definesc limite. Dacă harta nu are suprafețe de teren, pagina semnalează lipsa unei limite verificabile.

Selectează o suprafață în Teren GIS pentru a restrânge AI-ul la aceasta. Apasă pe × ca să revii la terenul întreg. Contururile se verifică local înainte de previzualizare. Dacă o cerere de amplasare aproximativă nu încape în poziția propusă, aplicația caută o translație a grupului în zona selectată, păstrând distanțele dintre obiecte. Dacă nu găsește o poziție potrivită sau cererea specifică distanțe exacte, respinge modificarea care ar ieși din teren. Aceste verificări nu detectează suprapuneri între construcții.

## Asistent GIS

Pentru AI este necesar serverul local cu internet. Cheile se pun în fișierul local `.env` din folderul proiectului (vezi „Chei API” mai jos). Fișierul vechi `.env.openrouter` funcționează în continuare și are prioritate. Valorile din fișiere au prioritate față de variabilele de mediu. Lansatorul Windows folosește openai/gpt-6.3-astra dacă fișierul nu specifică un model. Îl poți schimba prin OPENROUTER_MODEL cu un model compatibil cu răspunsuri JSON Schema. Repornește serverul când actualizezi codul lui. Fișierul cu cheia se recitește la fiecare cerere. Verifică numele modelului afișat la pornire sau ține cursorul peste OpenRouter în pagină.

Încearcă „Mută Scena 02 cu 20 m spre nord” sau selectează un element și scrie „Adaugă un bar la 40 m est de acesta”. Compară Înainte și După, verifică lista de operații și apasă Aplică sau Renunță. Poți anula și reface modificările în configurare. Asistentul poate muta, adăuga, duplica, redenumi, redimensiona, roti și șterge elemente, în limita a 30 de operații pe cerere.

OpenRouter primește instrucțiunea, selecția și un catalog cu denumiri, tipuri, dimensiuni și poziții relative în metri. Pentru mai mult de 1.500 de elemente trebuie să selectezi un reper și sunt trimise cele mai apropiate 1.000. Solicitările consumă credit OpenRouter. Verifică dacă planul propus corespunde terenului înainte de a-l folosi.

## Asistent AI

Butonul Asistent AI din bara de sus deschide o conversație cu un model din OpenRouter. Modelul se alege din lista de sus a conversației, cu toate modelele de text din OpenRouter și prețul lor per 1M tokeni (intrare / ieșire). Alegerea se păstrează în browser. Implicit este openai/gpt-5.4-mini; îl poți schimba pentru toți prin OPENROUTER_ASSISTANT_MODEL în `.env`. Asistentul GIS folosește în continuare OPENROUTER_MODEL. La fiecare întrebare, pagina trimite serverului local datele curente: evenimentul și participanții pe zile, reperele terenului cu poziții aproximative față de scena principală, programul cu publicul estimat și verificările lui, ce cântă acum față de ce citesc camerele, monitorizarea, alertele cu starea lor, scenariile, echipa și rolul tău. Se trimit și ultimele cinci schimburi din conversație. Răspunsul apare pe măsură ce este scris și se poate opri.

Asistentul nu modifică nimic. Când recomandă o schimbare, trimite la pagina potrivită printr-un link. Primește instrucțiunea să marcheze estimările și datele simulate și să nu inventeze cifre. În Configurare, „Verifică planul cu AI” cere cele mai importante trei riscuri, fiecare cu o recomandare.

Conversația se păstrează până la deconectare sau reîncărcare. Fiecare întrebare consumă credit OpenRouter: se trimit aproximativ 9.000 de tokeni. Sub fiecare răspuns apar modelul, tokenii folosiți și costul raportat de OpenRouter. Repornește serverul după ce actualizezi codul.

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
- **LIVE pe hartă.** În Teren GIS, eticheta LIVE de deasupra unei scene arată cine cântă la ora demonstrativă (sâmbătă, 22:30). Un clic deschide artistul.

## Chei API

Cheile stau doar în fișierul `.env` din folderul proiectului. Git îl ignoră (`.env*` în `.gitignore`), doar serverul local îl citește și cheile nu ajung în browser sau în paginile generate. Serverul recitește fișierul la fiecare cerere, deci nu trebuie repornit.

```
OPENROUTER_API_KEY=...   # asistentul GIS și Asistentul AI · https://openrouter.ai/settings/keys
OPENROUTER_ASSISTANT_MODEL=...   # opțional, modelul implicit al Asistentului AI (altfel openai/gpt-5.4-mini)
LASTFM_API_KEY=...       # opțional, ascultători și genuri · https://www.last.fm/api/account/create
```

Deezer nu necesită cheie. Fără cheia Last.fm, popularitatea folosește doar fanii Deezer. `npm run check` eșuează dacă o valoare din `.env` apare în alt fișier al proiectului, inclusiv în `dist/` sau în Festival-Twin.html.

## Demo rapid

Pe Windows, extrage arhiva și deschide `Porneste-Festival-Twin.cmd`. Este necesar Node.js 22. Lansatorul verifică pagina și resursele, apoi deschide [localhost](http://localhost:5173/) în browser. Păstrează fereastra serverului deschisă. Ctrl+C îl oprește. Dacă portul este ocupat, folosește adresa afișată în terminal. Pentru a păstra același plan salvat în browser, folosește mereu aceeași adresă și același port.

Arhiva include `dist/`. Poți rula `npm start` pentru demo fără să instalezi dependențele. Cu dependențele instalate, lansatorul recompilează automat la modificări.

Pentru prezentarea offline, deschide Festival-Twin.html în Chrome sau Edge și selectează Plan. Pe un dispozitiv fără WebGL 2 se folosește un plan local cu proiecție ortografică și volume simplificate.

Fundalurile Satelit și Străzi necesită internet și WebGL 2. Străzi folosește datele vectoriale CARTO în MapLibre, cu un stil personalizat pentru litoral. Fundalul vectorial se încarcă fără cheie. Planul și etichetele festivalului rămân independente de harta de fundal.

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
- src/festival/assistant.jsx construiește contextul Asistentului AI și afișează conversația; assistant.mjs este ruta /api/assistant.
- src/geo.js gestionează geometria și validarea.
- src/map.js și src/plan.js gestionează afișarea MapLibre și planul local.
- public/data/site.geojson conține cele 380 de elemente furnizate. Referința vizuală este [harta NIBIRU](https://nibiru.net/harta).

## Limite

Limita de import este de 5 MB și 10.000 de elemente. Tipurile se bazează pe properties.kind. Noile elemente sunt dreptunghiuri sau linii pentru porți. Înălțimile și lățimile sunt orientative, iar imaginile satelit pot preceda construcțiile. Distanțele în metri folosesc o aproximație locală pentru terenul unui festival. Editorul nu validează siguranța terenului.

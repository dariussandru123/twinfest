# Festival Twin · NIBIRU

## Navigare

Festival Twin se deschide în Teren GIS. În același meniu găsești Panou general, Configurare, Program artiști, Simulare, Scenarii, Monitorizare live, Camere, Alerte, Rapoarte și Echipă. Pe telefon, deschide meniul din colțul de sus. Pentru prezentare poți intra direct în Panou general adăugând `#acasa` la adresa aplicației.

Poți schimba pagina și reveni la editor fără să pierzi sesiunea. Confirmă planul prin „Deschide harta” sau „Salvează” în editor. Simularea și monitorizarea preiau geometria salvată. Programul demonstrativ folosește trei scene. Dacă imporți alt teren, primele trei scene primesc datele exemplu.

Asistentul GIS este conectat la serviciul local OpenRouter. Asistentul general, programul, numărătorile, camerele, alertele, scenariile și rapoartele sunt demonstrații. Modificările din aceste ecrane se păstrează până la reîncărcare. Planul GIS salvat rămâne în browser.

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

Pentru AI este necesar serverul local cu internet. Configurează OPENROUTER_API_KEY în fișierul local `.env.openrouter`, exclus din Git. Valorile din acest fișier au prioritate față de variabilele de mediu. Lansatorul Windows folosește openai/gpt-6.3-astra dacă fișierul nu specifică un model. Îl poți schimba prin OPENROUTER_MODEL cu un model compatibil cu răspunsuri JSON Schema. Repornește serverul când actualizezi codul lui. Fișierul cu cheia se recitește la fiecare cerere. Verifică numele modelului afișat la pornire sau ține cursorul peste OpenRouter în pagină.

Încearcă „Mută Scena 02 cu 20 m spre nord” sau selectează un element și scrie „Adaugă un bar la 40 m est de acesta”. Compară Înainte și După, verifică lista de operații și apasă Aplică sau Renunță. Poți anula și reface modificările în configurare. Asistentul poate muta, adăuga, duplica, redenumi, redimensiona, roti și șterge elemente, în limita a 30 de operații pe cerere.

OpenRouter primește instrucțiunea, selecția și un catalog cu denumiri, tipuri, dimensiuni și poziții relative în metri. Pentru mai mult de 1.500 de elemente trebuie să selectezi un reper și sunt trimise cele mai apropiate 1.000. Solicitările consumă credit OpenRouter. Verifică dacă planul propus corespunde terenului înainte de a-l folosi.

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
- src/geo.js gestionează geometria și validarea.
- src/map.js și src/plan.js gestionează afișarea MapLibre și planul local.
- public/data/site.geojson conține cele 380 de elemente furnizate. Referința vizuală este [harta NIBIRU](https://nibiru.net/harta).

## Limite

Limita de import este de 5 MB și 10.000 de elemente. Tipurile se bazează pe properties.kind. Noile elemente sunt dreptunghiuri sau linii pentru porți. Înălțimile și lățimile sunt orientative, iar imaginile satelit pot preceda construcțiile. Distanțele în metri folosesc o aproximație locală pentru terenul unui festival. Editorul nu validează siguranța terenului.

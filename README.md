# Festival Twin · NIBIRU

## Demo rapid

Deschide Festival-Twin.html în Chrome sau Edge. Planul este inclus. Fundalurile Satelit și Străzi necesită internet și WebGL 2. Pentru prezentarea offline, selectează Plan. Pe un dispozitiv fără WebGL 2 se folosește un plan local cu proiecție ortografică și volume simplificate.

1. Comută între 2D și 3D. Rotița controlează zoomul, iar butonul drept permite rotirea. Butonul „Arată tot terenul” include parcările.
2. Caută Center Stage sau apasă pe categoria Scene. Pictograma ochi ascunde o categorie.
3. Apasă Configurează site-ul. Alege un tip de element și apasă pe hartă ca să îl plasezi.
4. Selectează un element, apasă Mută și indică noua poziție. Poți modifica denumirea, scara și orientarea sau poți șterge elementul. Ctrl+Z anulează o operație în sesiunea de editare.
5. Salvează în browser. Exportă GeoJSON înainte de a schimba laptopul, browserul sau adresa aplicației. Stocarea locală pentru fișiere HTML poate varia în funcție de browser.
6. Importă un GeoJSON prin panoul Configurare. Înlocuirea devine permanentă în browser după Salvare. Fișierul original rămâne disponibil prin Restabilește NIBIRU.

## Dezvoltare

Cu Node.js instalat, rulează `npm install` în proiectul extras, apoi `npm run dev`. Adresa implicită este http://127.0.0.1:5173/. Reîncarcă pagina după modificări. Pentru verificare rapidă rulează `npm run check`. Comanda `npm run build` generează dist/ și documentul autonom Festival-Twin.html.

- src/app.jsx gestionează interfața, selecția și istoricul.
- src/geo.js gestionează geometria și validarea.
- src/map.js și src/plan.js gestionează afișarea MapLibre și planul local.
- public/data/site.geojson conține cele 380 de elemente furnizate. Referința vizuală este [harta NIBIRU](https://nibiru.net/harta).

## Limite

Importul acceptă FeatureCollection cu Polygon și LineString în WGS84, maximum 5 MB și 10.000 de elemente. Tipurile se bazează pe properties.kind. Noile elemente sunt dreptunghiuri sau linii pentru porți. Înălțimile și lățimile sunt orientative, iar imaginile satelit pot preceda construcțiile. Pozițiile provin din fișierul furnizat. Editorul nu validează siguranța terenului. Această etapă nu include programul artiștilor sau integrarea API.

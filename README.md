# Latausmittari

Ensimmäinen versio mobiilikäyttöön tarkoitetusta PWA-sovelluksesta sähköauton latausmittarin seurantaan.

## Mitä sovellus tekee

- Tallentaa alkulukeman ja loppulukeman.
- Laskee latauksen määrän kaavalla `loppulukema - alkulukema`.
- Näyttää viimeisimmän latauksen ja kokonaismäärän.
- Tallentaa historian selaimen paikalliseen muistiin.
- Antaa nollata kokonaismäärän.
- Lukee mittarikuvan OCR:llä ja kokeilee automaattisesti suunnat `0°`, `90°`, `270°` ja `180°`.
- Antaa korjata lukeman käsin ennen tallennusta.

## iPhone-käyttö

Sovellus kannattaa julkaista HTTPS-osoitteeseen, esimerkiksi GitHub Pagesiin, Netlifyyn tai omaan webhotelliin. Sen jälkeen:

1. Avaa sovelluksen osoite iPhonen Safarilla.
2. Paina jakokuvaketta.
3. Valitse **Lisää Koti-valikkoon**.
4. Avaa sovellus jatkossa kotinäytön kuvakkeesta.

## Huomio OCR:stä

Automaattinen kuvantunnistus käyttää Tesseract.js-kirjastoa CDN-osoitteesta. Ensimmäinen OCR-käyttö tarvitsee verkkoyhteyden. Lukema kannattaa aina vilkaista ja tarvittaessa korjata ennen tallennusta.

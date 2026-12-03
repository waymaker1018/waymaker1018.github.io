# K-Culture AR Cards (deploy package)

Upload everything in this folder, as is, to an HTTPS static host (GitHub Pages, Netlify,
Cloudflare Pages, ...). The phone camera only works over HTTPS.

- index.html  gallery of all 100 cards
- ar.html     AR viewer opened by each card's QR (ar.html?id=001 ... ar.html?id=100)
- print.html  A4 print sheets (front and back)

Before printing: put the final published address in config.js -> BASE_URL
(for example https://example.github.io/kculture-ar-cards/). The QR codes point to
BASE_URL + ar.html?id=NNN and cannot change after printing.

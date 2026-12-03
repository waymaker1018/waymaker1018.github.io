// Shared helpers for gallery, print sheet and AR viewer.
// Needs config.js and data/cards.js loaded first.
(function () {
  const C = window.AR_CONFIG || {};

  // Small seeded random generator so a placeholder always looks the same.
  function rng(seed) {
    let s = 0;
    for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Placeholder art used until the real image (images/001.png ...) is added.
  // Lots of shapes on purpose: AR tracking needs visual detail.
  function makePlaceholder(card, size = 1024) {
    const cat = window.CATEGORIES[card.cat];
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d');
    const r = rng(card.id + card.en);
    g.fillStyle = '#fbf6ea';
    g.fillRect(0, 0, size, size);
    const palette = [cat.color, cat.accent, '#1d1d1f', '#ffffff', '#f2c14e', '#4aa3a2'];
    for (let i = 0; i < 90; i++) {
      g.fillStyle = palette[Math.floor(r() * palette.length)];
      g.globalAlpha = 0.35 + r() * 0.6;
      const x = r() * size, y = r() * size, s = 20 + r() * 120;
      const kind = Math.floor(r() * 3);
      g.beginPath();
      if (kind === 0) g.arc(x, y, s / 2, 0, Math.PI * 2);
      else if (kind === 1) { g.moveTo(x, y - s / 2); g.lineTo(x + s / 2, y + s / 2); g.lineTo(x - s / 2, y + s / 2); }
      else g.rect(x - s / 2, y - s / 4, s, s / 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,0.88)';
    g.beginPath();
    g.arc(size / 2, size / 2, size * 0.3, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = size * 0.02;
    g.strokeStyle = cat.color;
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = cat.color;
    g.font = `900 ${size * 0.17}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`;
    g.fillText(card.id, size / 2, size * 0.47);
    g.fillStyle = '#1d1d1f';
    g.font = `bold ${size * 0.06}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`;
    g.fillText(card.ko, size / 2, size * 0.7);
    return cv.toDataURL('image/png');
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  // Tries images/001.png, .jpg, .webp; falls back to a placeholder.
  async function loadCardImage(card, placeholderSize = 1024) {
    for (const ext of ['jpg', 'png', 'webp']) {
      const url = `images/${card.id}.${ext}`;
      try {
        const img = await loadImage(url);
        return { img, url, placeholder: false };
      } catch (e) { /* try next */ }
    }
    const url = makePlaceholder(card, placeholderSize);
    return { img: await loadImage(url), url, placeholder: true };
  }

  function baseUrl() {
    const saved = localStorage.getItem('arcards.baseUrl');
    let b = saved || C.BASE_URL || new URL('./', location.href).href;
    if (!b.endsWith('/')) b += '/';
    return b;
  }

  function arUrl(id) {
    return `${baseUrl()}ar.html?id=${id}`;
  }

  window.ARC = { rng, makePlaceholder, loadImage, loadCardImage, baseUrl, arUrl };
})();

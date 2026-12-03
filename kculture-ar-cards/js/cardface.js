// Card front/back HTML for print sheets and the gallery.
// Needs qrcode-generator (global `qrcode`), config.js, data/cards.js, js/common.js.
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function qrSvg(text) {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const q = 2; // quiet zone in modules
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
    }
    const size = n + q * 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
      `<rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  function vars(card) {
    const cat = window.CATEGORIES[card.cat];
    return `--cat:${cat.color};--soft:${cat.accent}`;
  }

  function front(card, imgUrl) {
    const cat = window.CATEGORIES[card.cat];
    return `<div class="card front" style="${vars(card)}">
      <div class="cf-top"><span class="cf-no">${card.id}</span><span>${esc(cat.ko)} · ${esc(cat.en)}</span></div>
      <div class="cf-img"><img src="${imgUrl}" alt=""></div>
      <div class="cf-bottom">
        <div class="cf-names">
          <b>${esc(card.ko)}</b>
          <i>${esc(card.en)}</i>
          <small>[${esc(card.rom)}]</small>
        </div>
        <div class="cf-qr">${qrSvg(window.ARC.arUrl(card.id))}<span>AR 보기</span></div>
      </div>
    </div>`;
  }

  // The back shows the card's own picture as a round medallion (no emoji: emoji sets
  // have no Korean buildings, food or clothes and show Japanese or Western ones instead).
  function back(card, imgUrl) {
    const C = window.AR_CONFIG || {};
    return `<div class="card back" style="${vars(card)}">
      <div class="cb-brand">${esc(C.BRAND_KO || '')}<small>${esc(C.BRAND_EN || '')}</small></div>
      <div class="cb-pic">${imgUrl ? `<img src="${imgUrl}" alt="">` : `<span>${card.id}</span>`}</div>
      <div class="cb-title">${esc(card.ko)}<small>${esc(card.en)}</small></div>
      <p class="cb-desc">${esc(card.desc)}</p>
      <p class="cb-desc en">${esc(card.descEn)}</p>
      <ol class="cb-how">
        <li>앞면 QR을 휴대폰 카메라로 찍어요</li>
        <li>열린 화면에서 <b>AR 시작하기</b>를 눌러요</li>
        <li>앞면 그림을 비추면 그림이 솟아올라요</li>
      </ol>
      <div class="cb-num">${card.id} / ${String(window.CARDS.length).padStart(3, '0')}</div>
    </div>`;
  }

  window.CardFace = { qrSvg, front, back, esc };
})();

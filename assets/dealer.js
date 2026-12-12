(() => {
  'use strict';
  const seats = ['N', 'E', 'S', 'W'];
  const players3 = ['E', 'S', 'W'];
  const names = { N: '北', E: '東', S: '南', W: '西' };
  const suits = ['S', 'H', 'D', 'C'];
  const glyph = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const ranks = ['A','K','Q','J','10','9','8','7','6','5','4','3','2'];
  const points = { A: 4, K: 3, Q: 2, J: 1 };
  const deck = suits.flatMap(suit => ranks.map(rank => suit + rank));
  const vulnerability = ['雙無身價', '南北有身價', '東西有身價', '雙有身價'];
  const byId = id => document.getElementById(id);
  const practice = byId('practice');
  const fullscreenBtn = byId('fullscreenBtn');
  const table = byId('table');
  const settings = byId('settingsPanel');
  const phone = window.matchMedia('(max-width: 680px)');
  const prefKey = 'bridgeDealerPrefs.v1';
  const themes = Array.from(byId('themeSwatches').querySelectorAll('button'), b => b.dataset.t);
  let prefs;
  try { prefs = JSON.parse(localStorage.getItem(prefKey)) || {}; } catch { prefs = {}; }
  const options = {
    variant: prefs.variant === '3p' ? '3p' : '4p',
    dealMode: prefs.dealMode === 'duplicate' ? 'duplicate' : 'random',
    shareMode: 'solo', boardNo: 1,
  };
  const info = { hcp: true, shape: true, balanced: false, totalPoints: false, longest: false };
  for (const key of Object.keys(info)) {
    if (typeof prefs.info?.[key] === 'boolean') info[key] = prefs.info[key];
  }
  let theme = themes.includes(prefs.theme) ? prefs.theme : 'felt';
  let deal = null;
  let auctionDraft = {};
  const revealed = new Set();

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }
  function button(label, action) {
    const node = element('button', '', label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }
  function savePrefs() {
    try {
      localStorage.setItem(prefKey, JSON.stringify({ variant: options.variant, dealMode: options.dealMode, info, theme }));
    } catch { /* Preferences are optional when storage is unavailable. */ }
  }
  function randomIndex(size) {
    const sample = new Uint32Array(1);
    const limit = 0x100000000 - (0x100000000 % size);
    do { crypto.getRandomValues(sample); } while (sample[0] >= limit);
    return sample[0] % size;
  }
  function calcHCP(cards) {
    return cards.reduce((sum, card) => sum + (points[card.slice(1)] || 0), 0);
  }
  function groupBySuit(cards) {
    return suits.map(suit => ranks.filter(rank => cards.includes(suit + rank)));
  }
  function cardText(card) { return glyph[card[0]] + card.slice(1); }
  function newDeal() {
    const shuffled = deck.slice();
    for (let i = shuffled.length - 1; i > 0; --i) {
      const j = randomIndex(i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const hands = Object.fromEntries(seats.map((seat, i) => [seat, shuffled.slice(i * 13, (i + 1) * 13)]));
    const next = { ...options, hands, seat: null, boardNo: null };
    if (next.variant === '3p') {
      next.dealMode = 'random';
      next.publicCard = hands.N[12];
      next.views = Object.fromEntries(players3.map((seat, i) => [seat, hands.N.slice(i * 4, i * 4 + 4)]));
      next.opener = players3.reduce((best, seat) => calcHCP(next.views[seat]) > calcHCP(next.views[best]) ? seat : best);
    } else if (next.dealMode === 'duplicate') {
      next.boardNo = options.boardNo;
      next.dealer = seats[(next.boardNo - 1) % 4];
    } else {
      next.dealer = seats[randomIndex(4)];
    }
    return next;
  }

  // Detect truncation and transcription errors when a link is copied.
  function checksum(text) {
    let hash = 2166136261;
    for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return (hash >>> 0).toString(16);
  }
  // A seat link is self-contained. Never serialize the host deal or a shuffle seed.
  function shareURL(seat) {
    const data = { v: 2, seat, variant: deal.variant, hand: deal.hands[seat] };
    if (deal.variant === '3p') {
      Object.assign(data, { publicCard: deal.publicCard, view: deal.views[seat], opener: deal.opener });
    } else {
      Object.assign(data, { dealer: deal.dealer, boardNo: deal.boardNo });
    }
    const url = new URL(window.bridgeApp?.shareBase ?? location.href);
    url.search = '';
    const payload = btoa(JSON.stringify(data)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    url.hash = 'hand=' + payload + '.' + checksum(payload);
    return url.href;
  }
  function parseSeatLink(token) {
    try {
      if (!token || token.length > 1024) return null;
      const parts = token.split('.');
      if (parts.length !== 2 || checksum(parts[0]) !== parts[1]) return null;
      const data = JSON.parse(atob(parts[0].replaceAll('-', '+').replaceAll('_', '/')));
      if (data?.v !== 2 || !['3p', '4p'].includes(data.variant)) return null;
      const three = data.variant === '3p';
      if (!(three ? players3 : seats).includes(data.seat)) return null;
      if (!Array.isArray(data.hand) || data.hand.length !== 13) return null;
      const visible = [...data.hand];
      const shared = { variant: data.variant, seat: data.seat, hands: { [data.seat]: data.hand }, shareMode: 'shared', dealMode: 'random', boardNo: null };
      if (three) {
        if (!players3.includes(data.opener) || !Array.isArray(data.view) || data.view.length !== 4) return null;
        visible.push(data.publicCard, ...data.view);
        Object.assign(shared, { opener: data.opener, publicCard: data.publicCard, views: { [data.seat]: data.view } });
      } else {
        if (!seats.includes(data.dealer)) return null;
        shared.dealer = data.dealer;
        if (data.boardNo !== null) {
          if (!Number.isInteger(data.boardNo) || data.boardNo < 1 || data.boardNo > 16) return null;
          if (seats[(data.boardNo - 1) % 4] !== data.dealer) return null;
          shared.dealMode = 'duplicate';
          shared.boardNo = data.boardNo;
        }
      }
      if (visible.some(card => !deck.includes(card)) || new Set(visible).size !== visible.length) return null;
      return shared;
    } catch { return null; }
  }

  function modeText(config) {
    const mode = config.variant === '4p' && config.dealMode === 'duplicate' ? '複式' : '隨機';
    return [config.variant === '3p' ? '三人' : '四人', mode, config.shareMode === 'shared' ? '分享' : '單機'].join(' · ');
  }
  function syncSettings() {
    const guest = Boolean(deal?.seat);
    const three = options.variant === '3p';
    for (const group of ['variantGroup','shareGroup']) byId(group).hidden = guest;
    byId('dealModeGroup').hidden = guest || three;
    byId('boardInputWrap').hidden = guest || three || options.dealMode !== 'duplicate';
    byId('boardNoInput').value = options.boardNo;
    for (const input of settings.querySelectorAll('input[type=radio]')) input.checked = options[input.name] === input.value;
    for (const input of byId('infoChecks').querySelectorAll('input')) input.checked = info[input.value];
    document.body.dataset.theme = theme;
    for (const swatch of byId('themeSwatches').querySelectorAll('button')) {
      swatch.setAttribute('aria-pressed', String(swatch.dataset.t === theme));
    }
    const pendingChange = deal && (modeText(options) !== modeText(deal) ||
      (deal.boardNo && options.boardNo !== deal.boardNo));
    byId('modeSummary').textContent = guest ? '你的座位 · ' + names[deal.seat] + '家' :
      (pendingChange ? '下副：' : '') + modeText(options);
    byId('dealBtn').hidden = guest;
    byId('dealBtn').textContent = deal ? '發下一副' : '發牌';
  }
  function setSettingsOpen(open) {
    settings.hidden = !open;
    byId('settingsBtn').setAttribute('aria-expanded', String(open));
  }

  function setFullscreen(active) {
    document.body.classList.toggle('table-fullscreen', active);
    fullscreenBtn.textContent = active ? '退出全螢幕' : '全螢幕';
    practice.scrollTop = 0;
  }
  document.addEventListener('fullscreenchange', () => {
    setFullscreen(document.fullscreenElement === practice);
  });
  async function exitTableFullscreen() {
    if (document.fullscreenElement !== practice) {
      setFullscreen(false);
      return;
    }
    try {
      await document.exitFullscreen();
    } catch {
      // The browser can also exit fullscreen itself, e.g. on Escape.
      setFullscreen(document.fullscreenElement === practice);
    }
  }
  fullscreenBtn.addEventListener('click', async () => {
    if (document.body.classList.contains('table-fullscreen')) {
      await exitTableFullscreen();
      return;
    }
    if (document.fullscreenEnabled && practice.requestFullscreen) {
      try {
        await practice.requestFullscreen();
        return;
      } catch {
        // Embedded browsers may reject the request even when the API is present.
      }
    }
    setFullscreen(true);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]') && document.body.classList.contains('table-fullscreen')) {
      exitTableFullscreen();
      fullscreenBtn.focus({ preventScroll: true });
    }
  });

  byId('systemBtn').addEventListener('click', () => {
    const three = deal?.variant === '3p';
    const visible = three ? [] : seats.filter(seat => revealed.has(seat)).map(seat => ({
      seat,
      name: seatName(seat),
      position: (seats.indexOf(seat) - seats.indexOf(deal.dealer) + 4) % 4 + 1,
      groups: groupBySuit(deal.hands[seat]),
      hcp: calcHCP(deal.hands[seat]),
    }));
    showSystem(visible, three, boardSummary(), deal?.dealer, auctionDraft);
  });

  byId('settingsBtn').addEventListener('click', () => setSettingsOpen(settings.hidden));
  settings.addEventListener('change', event => {
    const input = event.target;
    if (input.type === 'checkbox') {
      info[input.value] = input.checked;
      renderTable();
    } else if (!deal?.seat && input.type === 'radio') {
      options[input.name] = input.value;
    } else if (!deal?.seat && input.id === 'boardNoInput') {
      options.boardNo = Math.max(1, Math.min(16, parseInt(input.value, 10) || 1));
    }
    savePrefs();
    syncSettings();
  });
  byId('themeSwatches').addEventListener('click', event => {
    const swatch = event.target.closest('button');
    if (swatch) {
      theme = swatch.dataset.t;
      syncSettings();
      savePrefs();
    }
  });

  function boardSummary() {
    if (!deal) return '尚未發牌';
    if (deal.variant === '3p') return names[deal.opener] + '家首叫';
    const dealerText = names[deal.dealer] + '家發牌';
    if (!deal.boardNo) return dealerText;
    const index = deal.boardNo - 1;
    const vul = vulnerability[(index + Math.floor(index / 4)) % 4];
    return ['第 ' + deal.boardNo + ' 副', dealerText, vul].join('｜');
  }
  function statLines(cards, grouped) {
    const lengths = grouped.map(row => row.length);
    const main = [], extra = [];
    if (info.hcp) main.push(calcHCP(cards) + ' HCP');
    if (info.shape) main.push('牌型 ' + lengths.join('-'));
    if (info.balanced) {
      const shape = [...lengths].sort((a, b) => b - a).join('-');
      extra.push(['4-3-3-3','4-4-3-2','5-3-3-2'].includes(shape) ? '均型' : '不均型');
    }
    if (info.totalPoints) {
      const lengthPoints = lengths.reduce((sum, n) => sum + Math.max(0, n - 4), 0);
      extra.push('總點數 ' + (calcHCP(cards) + lengthPoints));
    }
    if (info.longest) {
      const max = Math.max(...lengths);
      extra.push('最長 ' + suits.filter((suit, i) => lengths[i] === max).map(suit => glyph[suit]).join(' ') + ' × ' + max);
    }
    return [main.join(' · '), extra.join(' · ')];
  }
  function seatName(seat) {
    return names[seat] + '家' + (deal?.variant === '3p' && seat === 'N' ? '（夢家）' : '');
  }
  function toggleSeat(seat, focusTarget) {
    if (focusTarget === 'picker') {
      const onlyOpenSeat = revealed.size === 1 && revealed.has(seat);
      revealed.clear();
      if (!onlyOpenSeat) revealed.add(seat);
    } else if (revealed.has(seat)) {
      revealed.delete(seat);
    } else {
      revealed.add(seat);
    }
    renderTable();
    const target = focusTarget === 'picker' || (phone.matches && !deal.seat && !revealed.has(seat))
      ? table.querySelector('[data-pick="' + seat + '"]')
      : table.querySelector('.seat-' + seat + ' button');
    target?.focus({ preventScroll: true });
  }
  function seatBack(seat) {
    const back = deal ? button('', () => toggleSeat(seat)) : element('div');
    back.className = 'seat-back';
    if (deal) back.setAttribute('aria-label', '翻開' + seatName(seat) + '手牌');
    back.append(element('span', 'direction', seat));
    const title = element('span', 'seat-title', seatName(seat));
    if (deal) title.append(element('small', '', '翻牌'));
    back.append(title);
    return back;
  }
  function handFace(seat) {
    const cards = deal.hands[seat];
    const grouped = groupBySuit(cards);
    const [stats, extra] = statLines(cards, grouped);
    const face = element('div', 'seat-face');
    const head = element('div', 'seat-head');
    head.append(element('strong', 'name', seatName(seat) + ' ' + seat));
    if (stats) head.append(element('span', 'stats', stats));
    face.append(head);
    suits.forEach((suit, i) => {
      const row = element('div', 'suit-row' + ('HD'.includes(suit) ? ' red' : ''));
      row.append(element('span', 'glyph', glyph[suit]), element('span', 'cards', grouped[i].join(' ') || '—'));
      face.append(row);
    });
    if (extra) face.append(element('div', 'extra-stats', extra));
    const view = deal.views?.[seat];
    if (view) {
      const line = element('div', 'dummy-view');
      line.append(element('strong', '', '你查看的 4 張夢家牌 · ' + calcHCP(view) + ' HCP'),
                  element('span', '', view.map(cardText).join(' ')));
      face.append(line);
    }
    const cover = button('蓋牌', () => toggleSeat(seat));
    cover.className = 'cover-label';
    cover.setAttribute('aria-label', '蓋回' + seatName(seat) + '手牌');
    face.append(cover);
    face.addEventListener('click', event => { if (!event.target.closest('button')) toggleSeat(seat); });
    return face;
  }
  function seatPanel(seat) {
    const pane = element('div', 'seat seat-' + seat);
    pane.append(revealed.has(seat) ? handFace(seat) : seatBack(seat));
    return pane;
  }
  function renderTable() {
    const center = element('div', 'center-info', boardSummary());
    if (deal?.publicCard) center.append(element('span', 'public-card', '公開牌 1 張 · ' + cardText(deal.publicCard)));
    table.classList.toggle('recipient', Boolean(deal?.seat));
    table.replaceChildren();
    if (deal?.seat) {
      table.append(seatPanel(deal.seat), center);
    } else if (phone.matches) {
      const picker = element('div', 'seat-picker');
      picker.setAttribute('role', 'group');
      picker.setAttribute('aria-label', '選擇座位');
      for (const seat of seats) {
        const choice = button(names[seat] + ' ' + seat, () => toggleSeat(seat, 'picker'));
        choice.dataset.pick = seat;
        choice.disabled = !deal;
        choice.setAttribute('aria-pressed', String(revealed.has(seat)));
        picker.append(choice);
      }
      table.append(center, picker);
      if (deal && !revealed.size) table.append(element('p', 'mobile-prompt', '選擇座位查看手牌'));
      for (const seat of seats) if (revealed.has(seat)) table.append(seatPanel(seat));
    } else {
      table.append(center, ...seats.map(seatPanel));
    }
    byId('actions').hidden = !deal;
    byId('revealAllBtn').hidden = Boolean(deal?.seat);
    byId('revealAllBtn').textContent = revealed.size === seats.length ? '全部蓋回' : '全部翻開';
  }
  function renderShareLinks() {
    const box = byId('shareLinks');
    box.replaceChildren();
    box.hidden = !deal || deal.shareMode !== 'shared' || Boolean(deal.seat);
    if (box.hidden) return;
    box.append(element('h2', '', '座位連結'));
    const players = deal.variant === '3p' ? players3 : seats;
    for (const seat of players) {
      box.append(button('複製' + names[seat] + '家連結', () => copyText(shareURL(seat), '已複製' + names[seat] + '家連結')));
    }
  }
  byId('dealBtn').addEventListener('click', () => {
    if (deal?.seat) return;
    deal = newDeal();
    auctionDraft = {};
    revealed.clear();
    setSettingsOpen(false);
    byId('statusMsg').textContent = '';
    syncSettings();
    renderTable();
    renderShareLinks();
  });
  byId('revealAllBtn').addEventListener('click', () => {
    if (!deal || deal.seat) return;
    const allOpen = revealed.size === seats.length;
    revealed.clear();
    if (!allOpen) seats.forEach(seat => revealed.add(seat));
    renderTable();
  });
  phone.addEventListener('change', renderTable);

  async function copyText(text, success) {
    try {
      if (window.bridgeApp) await window.bridgeApp.copy(text);
      else await navigator.clipboard.writeText(text);
    } catch {
      const previous = document.activeElement;
      const field = element('textarea');
      field.value = text;
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { /* Report the failure below. */ }
      field.remove();
      previous?.focus({ preventScroll: true });
      if (!copied) {
        byId('statusMsg').textContent = '無法存取剪貼簿，請手動複製。';
        window.prompt('請複製以下內容', text);
        return;
      }
    }
    byId('statusMsg').textContent = success;
  }
  function formatDealAsText() {
    const lines = [boardSummary()];
    if (deal.publicCard) lines.push('公開牌 1 張：' + cardText(deal.publicCard));
    for (const [seat, cards] of Object.entries(deal.hands)) {
      lines.push('', seatName(seat) + ' ' + seat + ' · ' + calcHCP(cards) + ' HCP');
      groupBySuit(cards).forEach((r, i) => lines.push(glyph[suits[i]] + ' ' + (r.join(' ') || '—')));
      const view = deal.views?.[seat];
      if (view) lines.push('查看的 4 張夢家牌：' + view.map(cardText).join(' ') + '（' + calcHCP(view) + ' HCP）');
    }
    return lines.join('\n');
  }
  byId('copyBtn').addEventListener('click', () => copyText(formatDealAsText(), '已複製牌型'));
  byId('exportBtn').addEventListener('click', async () => {
    const control = byId('exportBtn');
    control.disabled = true;
    byId('statusMsg').textContent = '正在匯出圖片…';
    try {
      const filename = 'bridge-board-' + (deal.boardNo || Date.now()) + '.png';
      const canvas = await window.html2canvas(table, { scale: 2, backgroundColor: null, logging: false,
        ignoreElements: node => node.classList.contains('cover-label') });
      if (window.bridgeApp) {
        if (!await window.bridgeApp.saveImage(filename, canvas)) {
          byId('statusMsg').textContent = '已取消匯出';
          return;
        }
      } else {
        const link = element('a');
        link.download = filename;
        link.href = canvas.toDataURL('image/png');
        link.click();
      }
      byId('statusMsg').textContent = '已匯出圖片';
    } catch {
      byId('statusMsg').textContent = '匯出失敗，請再試一次。';
    } finally { control.disabled = false; }
  });

  function initialize() {
    const legacy = new URLSearchParams(location.search).has('token');
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (legacy || fragment.has('hand')) {
      deal = legacy ? null : parseSeatLink(fragment.get('hand'));
      if (!deal) {
        const error = byId('linkError');
        error.querySelector('p').textContent = legacy ? '這是舊版座位連結，請組局者重新發牌並分享新連結。' :
          '座位連結不完整或無效，請組局者重新複製。';
        error.hidden = false;
        return;
      }
      revealed.add(deal.seat);
    }
    practice.hidden = false;
    syncSettings();
    renderTable();
  }
  initialize();
  window.addEventListener('hashchange', event => {
    if ([event.oldURL, event.newURL].some(url => new URLSearchParams(new URL(url).hash.slice(1)).has('hand'))) {
      location.reload();
    }
  });
})();

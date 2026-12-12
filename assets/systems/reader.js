const showSystem = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const dialog = byId('systemDialog');
  const body = byId('systemBody');
  const search = byId('systemSearch');
  const topic = byId('systemTopic');
  const tabs = dialog.querySelectorAll('[data-view]');
  const suits = ['♠', '♥', '♦', '♣'];
  const categories = ['開叫條件', '答叫與再叫', '防禦與競叫', '引牌與跟墊牌', '首引牌例', '制度概略'];
  const chapters = [
    ['1–4', '答叫與賭倍'], ['5–9', '簡易制度'], ['10–11', '開叫、20 與 15 定律'],
    ['12–15', '1♣ 開叫'], ['16–19', '1♦ 開叫'], ['20–21', '低花競叫、新低花迫叫'],
    ['22–27', '1♥／1♠ 開叫'], ['28', '1NT 開叫'], ['29', '2NT、Gerber'],
    ['30–34', 'Stayman、轉換與干擾'], ['35–36', '強 2♣'], ['37', '2♦ 雙高花'],
    ['38', '弱二開叫'], ['39–45', '賭倍'], ['46–50', '競叫與平衡'],
    ['51–55', '防禦與信號'], ['56–57', '牌值評估'], ['58–59', '叫牌觀念'],
    ['60–62', '主打、禮節與搭檔'],
  ];
  // Worksheet row → confirmation numbers, including cases with multiple decisions.
  const related = {
    開叫條件: { 6:[14], 7:[14], 11:[5], 12:[5], 13:[8] },
    答叫與再叫: { 6:[4], 18:[2], 19:[12], 23:[9,10,11], 26:[1], 31:[6], 34:[7], 46:[13], 50:[13], 55:[3], 62:[6] },
  };
  const aliases = {
    開叫條件: { 10:'Flannery 佛蘭納瑞', 11:'弱二', 12:'弱二', 14:'3D 3H', 16:'4D 4H 4S' },
    答叫與再叫: { 19:'二蓋一 2/1', 30:'Stayman 史蒂曼', 31:'Transfer', 36:'Gerber', 61:'Stayman 史蒂曼', 62:'Transfer' },
  };
  const reviews = Object.values(systemSheets.確認表);
  let hands = [], isThree, board, dealer, draft;
  function node(tag, text, css) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (css) el.className = css;
    return el;
  }
  function pdf(label, page, card = false) {
    const a = node('a', label);
    a.href = 'assets/systems/' + (card ? 'card-2026.pdf' : 'guide-2020.pdf') + '#page=' + page;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function comparison(id) {
    const [, title, , card, guide, decision] = reviews[id - 1];
    const item = node('section', undefined, 'review');
    const list = node('dl');
    for (const [label, text, link] of [
      ['整理版', decision],
      ['2026 卡', card, pdf('2026 卡', 2, true)],
      ['2020 講義', guide, pdf('2020 講義', guide.match(/第\s*(\d+)/)[1])],
    ]) {
      const dt = node('dt');
      dt.append(link || label);
      list.append(dt, node('dd', text));
    }
    item.append(node('h3', title), list);
    return item;
  }
  function line(title, caption, meaning, bid = false) {
    const row = node('div', undefined, 'rule');
    const label = node('strong', title, bid ? 'bid' : '');
    if (caption) label.append(node('small', caption));
    row.append(label, node('div', meaning, 'meaning'));
    return row;
  }
  // Expand shorthand such as 2D/H/S. Keep the distinct meanings of 1m and 1M.
  function symbols(value) {
    return value.normalize('NFKC').replace(/([1-7])([SHDCN])T?((?:\/[SHDCN]T?)*)/gi,
      (_, level, first, rest) => [first, ...rest.split('/').slice(1)].map(suit =>
        level + ({ S:'♠', H:'♥', D:'♦', C:'♣', N:'NT' })[suit[0].toUpperCase()]).join('／'));
  }
  function key(text) {
    return symbols(text).replace(/黑桃/g,'♠').replace(/紅心/g,'♥').replace(/方塊/g,'♦').replace(/梅花/g,'♣')
      .replace(/([1-7])m/g,'$1低花').replace(/([1-7])M/g,'$1高花')
      .toLowerCase().replace(/[\s’'→—–－-]/g, '');
  }
  function entry(sheet, n, values) {
    const [first, second, third, fourth, fifth] = values;
    let title = second, context = first, description = third, caption = '';
    if (sheet === '開叫條件') {
      title = first;
      context = sheet;
      caption = typeof third === 'number' ? '至少 ' + third + ' 張' : third;
      if (fourth) caption += ' · 負性賭倍至 ' + fourth;
      description = fifth;
    } else if (sheet === '答叫與再叫') {
      title = third;
      context = first + ' 開叫 · ' + (second === '開叫再叫' ? '開叫人再叫' : second);
      description = fourth;
      if (n === 71) description += ' 此階數低於 4NT，僅供核對原卡，不作合法答叫。';
    } else if (sheet === '引牌與跟墊牌' && n >= 15) {
      context = first + ' · 跟墊牌信號';
      description = '高牌 ' + third + '　低牌 ' + fourth;
    }
    const comparisons = related[sheet]?.[n] || [];
    const index = [sheet, ...values, aliases[sheet]?.[n], ...comparisons.map(id => reviews[id - 1][1])].join(' ');
    return { title, context, caption, description, comparisons, index };
  }
  function leadTable(rows) {
    const table = node('table');
    for (const [i, values] of [['持牌', '無王首引', '王牌首引'], ...rows].entries()) {
      const tr = table.insertRow();
      for (const value of values) tr.append(node(i ? 'td' : 'th', value));
    }
    body.append(table);
  }
  function lookup() {
    const compare = topic.hidden;
    const query = search.value.trim();
    const words = query.replace(/([1-7])\s*無王/g,'$1NT')
      .split(/[\s→－–—-]+/).filter(Boolean).map(key);
    const auction = words.length >= 2 && words.every(word => /^[1-7](?:[♠♥♦♣]|nt)$/.test(word));
    function expandSuits(text) {
      return key(text).replace(/([1-7])高花/g, '$1高花$1♥$1♠').replace(/([1-7])低花/g, '$1低花$1♣$1♦');
    }
    function matches(text) {
      const index = expandSuits(text);
      return words.every(word => index.includes(word));
    }
    const seen = new Set();
    function showReview(id) {
      if (!seen.has(id)) body.append(comparison(id));
      seen.add(id);
    }
    if (compare) {
      body.append(node('p', '共 14 項確認紀錄。整理版置頂，下方並列原卡與講義。點來源可開啟對應頁。', 'context'));
    } else if (!query && topic.value === '開叫條件') {
      body.append(node('p', '5542 自然制　·　二蓋一迫叫成局　·　高花開叫後 1NT 迫叫一圈', 'context'));
    }
    let count = 0;
    if (!compare) {
      const sections = query ? categories : [topic.value];
      for (const sheet of sections) {
        const rows = systemSheets[sheet];
        if (sheet === '首引牌例') {
          const leads = Object.values(rows).filter(row => matches(sheet + ' ' + row.join(' ')));
          if (leads.length) {
            body.append(node('h3', '首引牌例'), node('p','張數位置從持牌左側起算。', 'context'));
            leadTable(leads);
            count += leads.length;
          }
          continue;
        }
        let last;
        for (const [number, values] of Object.entries(rows)) {
          const row = entry(sheet, Number(number), values);
          if (auction && sheet === '答叫與再叫') {
            // A bid mentioned in a different opening's explanation isn't this auction.
            if (!key(values[0]).includes(words[0])) continue;
            if (!expandSuits(values[2]).includes(words[1])) continue;
          }
          if (!matches(row.index)) continue;
          if (row.context !== last) {
            body.append(node('h3', (query && row.context !== sheet ? sheet + ' · ' : '') + symbols(row.context)));
            last = row.context;
          }
          body.append(line(symbols(row.title), row.caption, row.description, sheet === '開叫條件'));
          row.comparisons.forEach(showReview);
          count++;
        }
      }
    }
    for (const row of reviews) {
      if ((compare || query) && (!auction || key(row[1]).includes(words[0])) && matches(row.join(' '))) showReview(row[0]);
    }
    if (!count && !seen.size) body.append(node('p', '沒有相符的約定。可用花色符號、英文簡寫或較短的叫序搜尋。'));
  }
  function sources() {
    body.append(node('h3', '整理版'), node('p', '速查依整理版的開叫、答叫與再叫、競叫及防禦等工作表編排。版本對照保留確認表的三種說明。牌型依 ♠ ♥ ♦ ♣ 排列，M 為高花，m 為低花。'),
      node('h3', '2026 紅樓盃制度卡'), node('p', '公開版省略隊員姓名。' +
        (window.bridgeApp ? '點選章節可在 App 內閱讀原文。' : '原文皆在新分頁開啟。'), 'context'));
    const card = node('div', undefined, 'chapters');
    card.append(pdf('01　制度概略、競叫與防禦', 1, true), pdf('02　開叫、答叫與再叫', 2, true));
    const guide = node('div', undefined, 'chapters');
    for (const [range, title] of chapters) {
      const link = pdf(title, parseInt(range, 10));
      link.prepend(node('span', range));
      guide.append(link);
    }
    body.append(card, node('h3', '2020 制度完整版 · 62 頁'), guide);
  }

  function auctionGrid(state) {
    const table = node('table', undefined, 'auction-grid');
    table.setAttribute('aria-label', '完整叫序');
    const head = table.createTHead().insertRow();
    for (const code of auction.seats) head.append(node('th', auction.names[code] + ' ' + code));
    const calls = [...state.calls];
    if (state.next) calls.push({ seat: state.next, bid: '待叫' });
    const rows = table.createTBody();
    let tr;
    for (const { seat, bid, inferred } of calls) {
      if (!tr || seat === 'N') {
        tr = rows.insertRow();
        for (let i = 0; i < 4; i++) tr.insertCell();
      }
      const td = tr.cells[auction.seats.indexOf(seat)];
      td.textContent = bid;
      if (inferred) {
        td.className = 'inferred';
        td.title = '依座位自動補入 Pass';
        td.setAttribute('aria-label', '自動補入 Pass');
      }
      if (bid === '待叫') td.className = 'turn';
      if (/[♥♦]/.test(bid)) td.className = 'red';
    }
    return table;
  }

  function practice() {
    if (isThree) {
      body.append(node('h3', '三人模式可查閱制度'),
        node('p', '試算採四人叫牌順序。請回牌桌，切換到四人模式並重新發牌。'));
      return;
    }
    const controls = node('div', undefined, 'options');
    const result = node('div');
    function select(label, options) {
      const el = node('select');
      for (const [key, value] of options) el.add(new Option(value, key));
      const field = node('label', label);
      field.append(el);
      controls.append(field);
      el.addEventListener('change', update);
      return el;
    }
    const seat = select('已翻開的手牌', hands.map(hand => [hand.seat, hand.name + ' · 第' + '一二三四'[hand.position - 1] + '家']));
    const current = select('當前座位', [
      ['', '接續下一家'],
      ...[...auction.seats].map(code => [code, auction.names[code] + '家 ' + code]),
    ]);
    current.id = 'auctionSeat';
    current.value = draft.current ?? (hands.length === 1 ? hands[0].seat : '');
    if (hands.some(hand => hand.seat === current.value)) seat.value = current.value;
    seat.addEventListener('change', () => {
      draft.current = current.value = seat.value;
    });
    current.addEventListener('change', () => {
      draft.current = current.value;
      if (hands.some(hand => hand.seat === current.value)) seat.value = current.value;
    });
    const scenario = select('模擬叫序', [
      ['custom','自訂叫序'],
      ['open','輪到我開叫'],
      ['1♣','同伴開 1♣ · 高花、低花加叫與 NT'], ['1♦','同伴開 1♦ · 高花、低花加叫與 NT'],
      ['1♥','同伴開 1♥ · 支持、新花與 NT'], ['1♠','同伴開 1♠ · 支持、新花與 NT'],
      ['1NT','同伴開 1NT · 問高花、轉換與低花邀請'], ['2NT','同伴開 2NT · 問高花與轉換'],
      ['2♣','同伴開 2♣ · 等待、均型與長高花'],
      ['2♦-2NT','我開 2♦，同伴答 2NT · 再叫'],
    ]);
    scenario.value = !hands.length || draft.custom ? 'custom' : 'open';
    scenario.parentElement.hidden = !hands.length;
    const editor = node('div', undefined, 'auction-editor');
    const input = node('input');
    input.type = 'text';
    input.id = 'auctionInput';
    input.placeholder = '2DN,2NS';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.maxLength = 5000;
    input.value = draft.text || '';
    input.setAttribute('aria-describedby', 'auctionHelp');
    const label = node('label', '輸入叫序');
    label.htmlFor = input.id;
    const clear = node('button', '清空');
    clear.type = 'button';
    clear.addEventListener('click', () => {
      input.value = '';
      input.dispatchEvent(new Event('input'));
      input.focus();
    });
    const help = node('small', '叫品＋座位，以逗號分隔。跳過的座位會自動補 Pass，直到當前座位。S H D C 為花色，N 或 NT 為無王，X 賭倍、XX 再賭。');
    help.id = 'auctionHelp';
    editor.append(label, input, clear, help);
    input.addEventListener('input', () => {
      draft.text = input.value;
      scenario.value = 'custom';
      update();
    });
    const status = node('p', undefined, 'auction-status');
    status.setAttribute('role', 'status');

    function showHand(hand, mode, assumptions) {
      const holding = node('div', undefined, 'holding');
      hand.groups.forEach((suit, i) => holding.append(node('span', suits[i] + ' ' + (suit.join(' ') || '—'),
        i === 1 || i === 2 ? 'red' : '')));
      result.append(holding, node('p', hand.name + ' · ' + hand.hcp + ' HCP　·　' +
        hand.groups.map(row => row.length).join('–') + (assumptions ? '　·　' + assumptions : ''), 'context'));
      if (!mode) return;
      const { calls, notes, comparisons } = candidateCalls(hand, mode);
      result.append(node('h3', '候選叫品'));
      for (const note of notes) result.append(node('p', note, 'context'));
      for (const call of calls) result.append(line(call.bid, call.source, call.reason, true));
      if (!calls.length) result.append(node('p', '這手牌未符合目前試算的條件。請查閱完整約定，仍可能有其他叫品。'));
      result.append(node('p', '僅比對部分約定。多個叫品並列，請依牌質與搭檔約定選擇。', 'context'));
      for (const id of comparisons) result.append(comparison(id));
    }

    function update() {
      const custom = scenario.value === 'custom';
      draft.custom = custom && Boolean(input.value.trim());
      seat.parentElement.hidden = custom;
      current.parentElement.hidden = !custom;
      result.replaceChildren();
      status.textContent = '';
      status.hidden = !custom;
      input.removeAttribute('aria-invalid');
      if (!custom) {
        const hand = hands.find(item => item.seat === seat.value);
        const assumptions = scenario.value === 'open'
          ? board + '。' + (hand.position === 1 ? '由你首叫。' : '假設前面各家都已派司。')
          : '模擬叫序。假設我和同伴都未曾派司，敵方全程派司。';
        if (input.value) status.hidden = false;
        if (input.value) status.textContent = '使用預設情境。切回「自訂叫序」即可繼續使用輸入內容。';
        showHand(hand, scenario.value, assumptions);
        return;
      }

      let state;
      try {
        state = auction.parse(input.value, dealer, current.value);
      } catch (error) {
        input.setAttribute('aria-invalid', 'true');
        status.textContent = error.message;
        return;
      }
      const { calls, next, contract, doubled } = state;
      if (!calls.length) {
        status.textContent = '例如輸入 2DN,2NS 並選北家，系統會補上東、西兩家的 Pass。';
        if (!hands.length) result.append(node('p', '可先練習輸入叫序。要看候選叫品，請回牌桌發牌並翻開該座位。'));
        return;
      }
      result.append(auctionGrid(state));
      const count = calls.filter(call => call.inferred).length;
      const filled = count ? ' · 自動補入 ' + count + ' 次 Pass' : '';
      if (!next) {
        status.textContent = (contract ? '叫牌結束 · 最後合約 ' + contract.bid + doubled : '四家派司 · 叫牌結束') + filled;
        return;
      }
      const name = auction.names[next] + '家';
      status.textContent = '輪到' + name + '（' + next + '）' + filled +
        (dealer !== calls[0].seat ? ' · 此模擬由' + auction.names[calls[0].seat] + '家開始' : '');
      const context = auction.context(state);
      for (const note of context.notes) result.append(node('p', note, 'context'));
      const hand = hands.find(item => item.seat === next);
      if (hand) {
        showHand({ ...hand, position: context.position || hand.position }, context.scenario);
      } else if (context.scenario) {
        result.append(node('p', name + '手牌未顯示。試算只會使用已翻開的該家手牌。'));
      }
    }
    body.append(controls, editor, status, result);
    update();
  }

  function render(view) {
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.view === view));
    byId('searchBar').hidden = view === 'practice' || view === 'source';
    topic.hidden = view === 'compare';
    body.replaceChildren();
    if (view === 'practice') practice();
    else if (view === 'source') sources();
    else lookup();
    body.scrollTop = 0;
  }

  for (const name of categories) topic.add(new Option(name, name));
  const all = new Option('跨分類搜尋', '');
  all.disabled = true;
  topic.add(all);
  for (const tab of tabs) tab.addEventListener('click', () => {
    if (tab.getAttribute('aria-pressed') === 'true') return;
    search.value = '';
    if (!topic.value) topic.selectedIndex = 0;
    render(tab.dataset.view);
  });
  topic.addEventListener('change', () => {
    search.value = '';
    render('lookup');
  });
  search.addEventListener('input', () => {
    if (!topic.hidden) topic.value = search.value.trim() ? '' : categories[0];
    render(topic.hidden ? 'compare' : 'lookup');
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    body.replaceChildren();
    hands = [];
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  return (visible, three, summary, firstSeat = 'N', auctionDraft) => {
    dealer = firstSeat;
    draft = auctionDraft;
    hands = visible.sort((a, b) => a.position - b.position);
    isThree = three;
    board = summary;
    if (!topic.value && !search.value.trim()) topic.selectedIndex = 0;
    render('lookup');
    dialog.showModal();
  };
})();

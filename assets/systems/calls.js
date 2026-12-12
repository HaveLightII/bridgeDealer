// Only the selected, face-up hand enters this function. No deal inference.
function candidateCalls({ groups, hcp, position }, scenario) {
  const lengths = groups.map(suit => suit.length);
  const [s, h, d, c] = lengths;
  const sorted = [...lengths].sort((a, b) => b - a);
  const shape = sorted.join('');
  const balanced = ['4333', '4432', '5332'].includes(shape);
  const major = s >= h ? '♠' : '♥';
  const majorCount = Math.max(s, h);
  const calls = [], notes = [], comparisons = new Set();
  function add(bid, reason, source, ...ids) {
    calls.push({ bid, reason, source });
    ids.forEach(id => comparisons.add(id));
  }
  const inRange = (low, high) => hcp >= low && hcp <= high;

  function opening() {
    const early = position <= 2;
    const total = hcp + (early ? sorted[0] + sorted[1] : s);
    const meetsRule = total >= (early ? 20 : 15);
    notes.push(early
      ? '20 定律 · ' + hcp + ' ＋ ' + sorted[0] + ' ＋ ' + sorted[1] + ' ＝ ' + total + '（大牌點加最長兩門）'
      : '15 定律 · ' + hcp + ' ＋ ' + s + ' ＝ ' + total + '（大牌點加黑桃張數，供低限牌參考）');
    if (hcp >= 22) {
      add('2♣', '22 點以上，任何牌型，迫叫至 2NT。', '開叫條件 9');
      return;
    }
    if (hcp >= 16 && !balanced) notes.push('若另有 8.5 個快贏磴，可考慮強 2♣。快贏磴需自行評估。');
    if (hcp >= 16 && balanced) {
      const weakMajor = majorCount === 5;
      const bid = hcp <= 18 ? '1NT' : '2NT';
      add(bid, (hcp <= 18 ? '16～18' : '19～21') + ' 點均型。' +
        (weakMajor ? '僅在五張高花偏弱時適用。' : ''), '開叫條件 ' + (hcp <= 18 ? 8 : 13));
      if (!weakMajor) return;
      if (hcp >= 19) comparisons.add(8);
    }
    const flannery = s === 4 && h === 5 && inRange(11, 16);
    if (flannery) {
      add('2♦', '五張紅心、四張黑桃。整理版標為 11+～16−，邊界需評估牌質。', '開叫條件 10');
      if (inRange(12, 15)) return;
    }
    if (sorted[0] >= 6) {
      notes.push('長套另查阻塞叫。二三定律需考慮身價與可贏磴數，這裡未估算。');
    }
    const weakTwo = majorCount >= (position === 3 ? 5 : 6) &&
      Math.min(h, s) < 4 && sorted[3] > 0 && (position === 4 ? inRange(11, 13) : inRange(6, 11));
    if (weakTwo) {
      add('2' + major, position === 4 ? '第四家 11～13 點，六張套，非弱叫。' :
        '須再核對牌組強度、旁門大牌與二三定律。' + (majorCount === 5 ? '第三家僅堅強五張套可例外。' : ''),
        '開叫條件 11–12', 5);
      if (early) {
        const i = major === '♠' ? 0 : 1;
        const top = groups[i].filter(r => ['A','K','Q'].includes(r)).length;
        const qjt = ['Q','J','10'].every(r => groups[i].includes(r));
        if ((top < 2 && !qjt) || groups.some((suit, j) => i !== j && suit.includes('A'))) {
          notes.push('此手未通過 2020 講義第 38 頁的弱二檢查。第一、二家須有兩張大牌或 QJ10，且旁門無 A。');
        }
      }
    }
    if (hcp < 12 || !meetsRule) {
      add('Pass', hcp < 12 ? '未達一般一線開叫的 12 點。另看特殊開叫、牌型與位置。' :
        '低限牌未達位置定律，請同時衡量牌組品質。', '開叫條件 4–7、講義 11 頁');
      if (!meetsRule && (early || hcp < 13)) return;
    }
    const light = hcp < 12;
    if (light && (!early || !meetsRule)) return;
    const condition = light ? '僅依講義 20 定律的輕開叫，低於整理版 12 點。' : '';
    const source = light ? '講義 11 頁' : '開叫條件 4–7';
    if (majorCount >= 5 && majorCount >= Math.max(c, d)) {
      add('1' + major, condition + (s === h ? '高花等長，先叫黑桃。' :
        '高花至少五張。') + (balanced && hcp >= 16 ? '五張高花夠強時選此叫品。' : ''), source, 14);
    } else {
      const diamond = d >= 4 && (d > c || (d === c && (d >= 5 || sorted[3] === 1)));
      const reason = d === 4 && c === 4 ? '低花各四張，' + (diamond ? '有單張。' : '無單張。') :
        diamond ? '方塊至少四張，低花 5–5 先叫方塊。' : '梅花至少兩張，依低花長度選擇。';
      add(diamond ? '1♦' : '1♣', condition + reason, source);
    }
  }

  function ntResponse() {
    const one = scenario === '1NT';
    const level = one ? '2' : '3';
    if (majorCount === 4 && hcp >= (one ? 8 : 5)) {
      add(level + '♣', 'Stayman，詢問四張高花。', one ? '答叫與再叫 30、講義 28 頁' : '答叫與再叫 61、講義 29 頁');
    }
    for (const [count, from, to] of [[h, '♦', '♥'], [s, '♥', '♠']]) {
      if (count < 5) continue;
      const source = '答叫與再叫 ' + (one ? 31 : 62);
      add(level + from, '轉換至 ' + level + to + '，持有至少五張' + to + '。', source, 6);
      if (count >= 6) add('4' + from, '只在有成局實力時直接轉換至 4' + to + '，需自行評估。', source, 6);
    }
    if (one && inRange(6, 8)) {
      for (const i of [2, 3]) {
        if (lengths[i] === 6 && groups[i].filter(r => ['A', 'K', 'Q'].includes(r)).length >= 2) {
          add(i === 2 ? '3♦' : '3♣', '六張低花含 A、K、Q 中至少兩張，邀請 3NT。', '答叫與再叫 34', 7);
        }
      }
    }
  }

  function inquiry() {
    if (s !== 4 || h !== 5 || !inRange(11, 16)) {
      notes.push('此叫序以 11+～16− 點、四張黑桃及五張紅心開叫 2♦ 為前提。');
      return;
    }
    const source = '答叫與再叫 55';
    if (d === 1 || c === 1) {
      add(c === 1 ? '3♣' : '3♦', '整理版與 2026 卡叫單張低花。', source, 3);
      add(c === 1 ? '3♦' : '3♣', '2020 講義叫三張低花。', '講義 37 頁');
    } else if (d === 2) {
      add('3♥', '4522，低限。', source);
      add('3♠', '4522，高限。', source);
      if (groups.slice(2).every(suit => suit.some(r => ['A','K','Q','J'].includes(r)))) {
        add('3NT', '4522，兩門低花皆有大牌。講義另要求高限。', source + '、講義 37 頁');
      }
    } else {
      add(d === 0 ? '4♣' : '4♦', d === 0 ? '4504，方塊缺門。' : '4540，梅花缺門。', source);
    }
  }

  if (scenario === 'open') {
    opening();
  } else if (scenario === '2♦-2NT') {
    inquiry();
  } else if (scenario === '1NT' || scenario === '2NT') {
    ntResponse();
  } else if (scenario === '1♣' || scenario === '1♦') {
    const club = scenario === '1♣';
    if (majorCount < 4 && balanced && inRange(club ? 8 : 6, 15)) {
      add(hcp <= 10 ? '1NT' : hcp <= 12 ? '2NT' : '3NT', '均型、無四張高花。' +
        (hcp <= 10 ? (club ? '1♣ 後 8～10 點。' : '1♦ 後 6～10 點。') : hcp <= 12 ? '11～12 點。' : '13～15 點。'),
        '答叫與再叫 6', ...(hcp <= 10 ? [4] : []));
    }
    if (majorCount >= 4 && hcp >= 6) {
      add(h === s && h === 4 ? '1♥' : '1' + major, '至少四張高花，4–4 先叫紅心，5–5 先叫黑桃。', '答叫與再叫 5、講義 12 頁');
    }
    if (majorCount < 4 && inRange(6, 12) && (club ? c >= 5 : d >= (hcp <= 9 ? 4 : 5))) {
      add((hcp <= 9 ? '2' : '3') + scenario[1], '低花配合，無四張高花。' + (hcp <= 9 ? '6～9 點。' : '10～12 點。'), '答叫與再叫 7');
    }
  } else if (scenario === '1♥' || scenario === '1♠') {
    const support = scenario === '1♥' ? h : s;
    const spadeResponse = scenario === '1♥' && s >= 4 && hcp >= 6;
    if (spadeResponse) add('1♠', '四張以上黑桃，至少 6 點。', '答叫與再叫 17');
    if (support >= 5 && hcp <= 6) {
      for (const level of [3, 4]) {
        add(level + scenario[1], '至少五張支持、最多 6 點。依合約打成的可能性選線。', '答叫與再叫 23', level === 3 ? 9 : 10, 11);
      }
    } else if (support === 4 && inRange(7, 12)) {
      add(hcp <= 9 ? '3♣' : '3♦', '四張支持，' + (hcp <= 9 ? '7～9 點。' : '10～12 點。'), '答叫與再叫 22');
    } else if (support === 3 && inRange(8, 10)) {
      add('2' + scenario[1], '三張支持，8～10 點。', '講義 22 頁');
    }
    if (hcp >= 13) {
      for (const [count, suit] of [[c,'♣'],[d,'♦'],[h,'♥']]) {
        if (count >= 5 && suit !== scenario[1]) {
          add('2' + suit, '二蓋一，所叫花色至少五張，迫叫成局。', '答叫與再叫 19', ...(scenario === '1♥' ? [12] : []));
        }
      }
      if (balanced && hcp >= 16) add('2NT', '16 點以上均型，可能有王牌配合。', '答叫與再叫 21');
    }
    if (!spadeResponse && inRange(6, 15) && (support < 3 || (support === 3 && inRange(11, 12)))) {
      if (hcp <= 12 || scenario === '1♠') {
        add('1NT', '迫叫一圈。' + (hcp > 12 ? '13～15 點僅部分牌型適用，須與搭檔確認。' : ''),
          '答叫與再叫 18', ...(scenario === '1♠' ? [2] : []));
      }
    }
  } else if (scenario === '2♣') {
    if (inRange(5, 7) && majorCount >= 7 && groups.every((suit, i) =>
      lengths[i] === majorCount || !suit.some(r => ['A','K','Q','J'].includes(r)))) {
      add('4' + major, '七張以上高花，5～7 點，旁門無大牌。', '答叫與再叫 50', 13);
      add('2♦', '同一手牌也可先等待，讓開叫人描述牌型。', '答叫與再叫 46', 13);
    } else if (hcp <= 5) {
      add('2♦', '0～5 點，先等待。', '答叫與再叫 46、講義 35 頁');
    } else if (balanced && hcp <= 8) {
      add('2NT', '6～8 點均型。', '答叫與再叫 48');
    }
  }
  return { calls, notes, comparisons: [...comparisons].sort((a, b) => a - b) };
}

if (typeof module !== 'undefined') module.exports = candidateCalls;

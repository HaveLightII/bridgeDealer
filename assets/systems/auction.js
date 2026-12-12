// A seat suffix names the caller. In "1NN", the first N means no trump.
const auction = (() => {
  const seats = 'NESW';
  const names = { N:'北', E:'東', S:'南', W:'西' };
  const strains = ['♣','♦','♥','♠','NT'];
  const bids = Array.from({ length: 7 }, (_, i) => strains.map(strain => (i + 1) + strain)).flat();

  function tokens(input) {
    let text = input.trim().normalize('NFKC');
    if (text.startsWith('[')) {
      try {
        const list = JSON.parse(text);
        if (Array.isArray(list) && list.every(v => typeof v === 'string')) return list;
      } catch { /* The error below describes the array format. */ }
      throw new Error('請輸入字串陣列，例如 ["1CN","1NE"]，或直接輸入 1CN,1NE。');
    }
    text = text.replace(/\.{3}$/, '').trim().replace(/,$/, '').trim();
    if (!text) return [];
    return text.split(/\s*,\s*|\s+/);
  }

  function parse(input, dealer = 'N', current = '') {
    const calls = [];
    let next = dealer, contract, doubled = '', passes = 0, ended = false;
    function record(bid, inferred = false) {
      const call = { seat: next, bid };
      if (inferred) call.inferred = true;
      calls.push(call);
      passes = bid === 'Pass' ? passes + 1 : 0;
      ended = passes === (contract ? 3 : 4);
      next = seats[(seats.indexOf(next) + 1) % 4];
    }
    // A named seat fixes the gap. Never infer a double or continue past the end.
    function fillPasses(target) {
      while (target && !ended && next !== target) record('Pass', true);
    }
    for (const [i, raw] of tokens(input).entries()) {
      const prefix = '第 ' + (i + 1) + ' 項';
      if (ended) throw new Error(prefix + '多餘，叫牌已結束。');
      const match = raw.trim().toUpperCase().match(/^([1-7](?:NT|[CDHSN♣♦♥♠])|PASS|P|XX|X)([NESW]?)$/);
      if (!match) throw new Error(prefix + '格式不符。請用 1CN、1NE、X 或 XX，可在叫品後加座位。');
      const [, token, suffix] = match;
      if (!calls.length && suffix) next = suffix;
      fillPasses(suffix);
      if (ended) throw new Error(prefix + '之前補入 Pass 後，叫牌已結束。請檢查座位。');
      const seat = next;
      if (token.startsWith('P')) {
        record('Pass');
        continue;
      }
      const opponent = contract && seats.indexOf(seat) % 2 !== seats.indexOf(contract.seat) % 2;
      if (token === 'X') {
        if (!opponent || doubled) throw new Error(prefix + '無法賭倍，只能對敵方尚未賭倍的合約叫 X。');
        doubled = 'X';
        record(token);
      } else if (token === 'XX') {
        if (opponent || doubled !== 'X') throw new Error(prefix + '無法再賭，己方合約被敵方賭倍後才能叫 XX。');
        doubled = 'XX';
        record(token);
      } else {
        const strain = 'CDHSN'.indexOf(token[1]);
        const bid = strain >= 0 ? token[0] + strains[strain] : token;
        if (contract && bids.indexOf(bid) <= bids.indexOf(contract.bid)) {
          throw new Error(prefix + '須高於 ' + contract.bid + '，同階由低到高為 ♣ ♦ ♥ ♠ NT。');
        }
        contract = { seat, bid };
        doubled = '';
        record(bid);
      }
    }
    if (calls.length) fillPasses(current);
    return { calls, next: ended ? null : next, contract, doubled };
  }

  // Match complete sequences, including passes. Do not treat an overcall as a response.
  function context({ calls, next, contract, doubled }) {
    const first = calls.findIndex(call => call.bid !== 'Pass');
    const notes = [];
    if (!next) return { notes };
    if (first === -1) return { scenario: 'open', position: calls.length + 1, notes };
    const sequence = calls.slice(first).map(call => call.bid);
    const [opening, second, third, fourth] = sequence;
    const unpassed = first < 2;
    if (sequence.length === 2 && second === 'Pass' && unpassed &&
        ['1♣','1♦','1♥','1♠','1NT','2♣','2NT'].includes(opening)) {
      return { scenario: opening, notes: ['同伴開叫 ' + opening + '，右手敵方派司。'] };
    }
    if (sequence.length === 4 && opening === '2♦' && second === 'Pass' && third === '2NT' &&
        fourth === 'Pass' && unpassed) {
      return { scenario: '2♦-2NT', notes: ['我方開叫 2♦，同伴以 2NT 詢問牌型，敵方均派司。'] };
    }
    if (/^1[♣♦♥♠]$/.test(opening) && second === '1NT' && sequence.length <= 3) {
      if (sequence.length === 2) {
        notes.push('同伴開叫 ' + opening + '，敵方蓋叫 1NT。若敵方採用同一制度，直接蓋叫 1NT 表示 16～18 點（防禦與競叫第 15 列）。');
      } else if (third === 'Pass' && first === 0) {
        return { scenario:'1NT', notes:['同伴直接蓋叫 1NT，依防禦與競叫第 15 列，答叫同 1NT 開叫。'] };
      }
    }
    const opponent = seats.indexOf(next) % 2 !== seats.indexOf(contract.seat) % 2;
    const legal = ['Pass'];
    if (opponent && !doubled) legal.push('X');
    if (!opponent && doubled === 'X') legal.push('XX');
    const minimum = bids[bids.indexOf(contract.bid) + 1];
    if (minimum) legal.push(minimum === '7NT' ? '7NT' : minimum + ' 以上');
    notes.push('此叫序尚無對應試算規則。合法叫品範圍為 ' + legal.join('、') + '，仍須依制度選擇。');
    return { notes };
  }

  return { parse, context, seats, names };
})();
if (typeof module !== 'undefined') module.exports = auction;

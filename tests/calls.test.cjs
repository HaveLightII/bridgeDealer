const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const candidateCalls = require('../assets/systems/calls.js');

function hand(cards, position = 1) {
  const groups = cards.split('.').map(suit => [...suit].map(rank => rank === 'T' ? '10' : rank));
  assert.equal(groups.length, 4);
  assert.equal(groups.flat().length, 13, cards);
  for (const suit of groups) assert.equal(new Set(suit).size, suit.length);
  const hcp = groups.flat().reduce((n, card) => n + ('JQKA'.indexOf(card) + 1), 0);
  return { groups, hcp, position };
}
function bids(cards, scenario = 'open', position) {
  return candidateCalls(hand(cards, position), scenario).calls.map(call => call.bid);
}

test('NT ranges, a five-card major, and strong 2♣', () => {
  assert.deepEqual(bids('AQ2.KQ32.A54.J32'), ['1NT']); // 16
  assert.deepEqual(bids('AQ2.KQ32.A54.K32'), ['1NT']); // 18
  assert.deepEqual(bids('AQ2.KQ32.A54.KJ2'), ['2NT']);
  assert.deepEqual(bids('AKQ.KQ32.A54.K32'), ['2NT']);
  assert.deepEqual(bids('AKQ.KQ32.A54.KJ2'), ['2♣']);
  assert.deepEqual(bids('J7654.KQ2.AKQ.A2'), ['2NT','1♠']);
});

test('4–4 minors, 5–5 majors, rule of 20 and seat', () => {
  assert.deepEqual(bids('AK2.Q3.KJ32.Q432'), ['1♣']);
  assert.deepEqual(bids('A.KQ32.KJ32.Q432'), ['1♦']);
  assert.deepEqual(bids('AK432.KQ432.A2.3'), ['1♠']);
  assert.deepEqual(bids('AQJ865..972.K754'), ['Pass','1♠']);
  assert.deepEqual(bids('AQJ865..972.K754', 'open', 3), ['Pass']);
  assert.deepEqual(bids('KQ54.A873.6.KT64'), ['1♣']);
  assert.deepEqual(bids('KQ5.A873.65.KT64', 'open', 4), ['1♣']);
});

test('weak two seat exception and Flannery shape', () => {
  const cards = 'KQJ54.832.72.932';
  assert.deepEqual(bids(cards), ['Pass']);
  assert.deepEqual(bids(cards, 'open', 3), ['2♠','Pass']);
  assert.deepEqual(bids('KQ32.AJ984.Q76.2'), ['2♦']);
  assert.deepEqual(bids('KQ32.AJ984.Q76.2', '2♦-2NT'), ['3♣','3♦']);
  assert.deepEqual(bids('KQ32.AJ984.2.Q76', '2♦-2NT'), ['3♦','3♣']);
  assert.deepEqual(bids('KQ32.AJ984.Q7.J2', '2♦-2NT'), ['3♥','3♠','3NT']);
  assert.deepEqual(bids(cards, '2♦-2NT'), []);
});

test('same cards, different calls after a different opening', () => {
  const cards = '832.762.KQJ3.T32';
  assert.deepEqual(bids(cards, '1♦'), ['1NT','2♦']);
  assert.deepEqual(bids(cards, '1♣'), []);
  assert.deepEqual(bids('832.76.KQJ432.T2', '1NT'), ['3♦']);
  assert.deepEqual(bids('832.76.KJT432.Q2', '1NT'), []);
  assert.deepEqual(bids('832.KQJ76.432.T2', '1NT'), ['2♦']);
  assert.deepEqual(bids('832.KQJ76.432.T2', '2NT'), ['3♦']);
  assert.deepEqual(bids('832.KQJ765.43.T2', '1NT'), ['2♦','4♦']);
  assert.deepEqual(bids('832.KQJ76.432.T2', '1♥'), ['3♥','4♥']);
  assert.deepEqual(bids('83.KQJ76.A32.KT2', '1♠'), ['2♥','1NT']);
  assert.deepEqual(bids('A832.76.AKJ32.T2', '1♥'), ['1♠']);
  assert.deepEqual(bids('A832.76.AKQ32.T2', '1♥'), ['1♠','2♦']);
  assert.deepEqual(bids('832.KQJ7654.4.T2', '2♣'), ['4♥','2♦']);
  assert.deepEqual(bids('832.KQJ7654.J.T2', '2♣'), []);
});

test('exercise first-seat openings on the published four-player deals', t => {
  let total = 0, multiple = 0, passOnly = 0;
  for (const directory of ['random', 'duplicate']) {
    const root = __dirname + '/../boards/' + directory + '/';
    const index = fs.readFileSync(root + 'index.html', 'utf8');
    for (const [, file] of index.matchAll(/href="(board-\d+\.html)"/g)) {
      const html = fs.readFileSync(root + file, 'utf8');
      const dealer = html.match(/發牌人：.(（.）)/)[1];
      const panel = html.split('<div class="hand">').find(part => part.startsWith('\n<h2>') && part.includes(dealer));
      const cards = [...panel.matchAll(/class="suit-line[^"]*">. ([^<]+)/g)]
        .map(m => m[1].replaceAll('10','T').replace(/[\s—-]/g,'')).join('.');
      const selected = hand(cards);
      assert.equal(selected.hcp, Number(panel.match(/HCP=(\d+)/)[1]));
      const { calls } = candidateCalls(selected, 'open');
      assert(calls.length && calls.every(c => c.source && c.reason && /^(Pass|[12](NT|[♠♥♦♣]))$/.test(c.bid)));
      if (calls.length > 1) multiple++;
      else if (calls[0].bid === 'Pass') passOnly++;
      total++;
    }
  }
  assert.equal(total, 216);
  t.diagnostic(JSON.stringify({ total, multiple, passOnly, singleBid:total-multiple-passOnly }));
});

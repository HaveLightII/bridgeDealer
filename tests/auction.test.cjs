const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parse, context } = require('../assets/systems/auction.js');

test('compact sequence, ellipsis and JSON array use caller suffixes', () => {
  const expected = {
    calls: [{ seat:'N', bid:'1♣' }, { seat:'E', bid:'1NT' }],
    next:'S', contract:{ seat:'E', bid:'1NT' }, doubled:'',
  };
  for (const text of ['1CN,1NE','1CN,1NE,...','1cn， 1nte，…','1♣N 1NE','["1CN","1NE"]']) {
    assert.deepEqual(parse(text, 'W'), expected);
  }
  assert.deepEqual(parse('1NN,PE,2DS,PW').calls.map(c => c.bid), ['1NT','Pass','2♦','Pass']);
  assert.equal(parse('1N,pass,2D,P', 'E').next, 'E');
  assert.equal(parse('1SN,2HE,3DS,4CW,5NN').next, 'E');
  assert.equal(parse('1NS').calls[0].seat, 'S');
});

test('reject malformed tokens and insufficient bids', () => {
  for (const text of ['8NN','0H','1T','1CN,,2D','[1,2]','["PASS","1HE",null]','1CN,1C','1NE,1SS','1SN,1HE','1SN,1HS']) {
    assert.throws(() => parse(text), Error, text);
  }
  assert.equal(parse('1C,1D,1H,1S,1N,2C').next,'S');
});

test('fill only the seats between explicit callers and before the selected turn', () => {
  const compact = parse('2DN,2NS', 'E', 'N');
  const full = parse('2DN,PE,2NS,PW', 'E', 'N');
  assert.equal(compact.next, 'N');
  assert.deepEqual(compact.calls.filter(c => c.inferred).map(c => c.seat), ['E','W']);
  assert.deepEqual(compact.calls.map(({ seat, bid }) => ({ seat, bid })), full.calls);
  assert.deepEqual(context(compact), context(full));
  assert.equal(context(compact).scenario, '2♦-2NT');
  assert.equal(parse('2DN,2NS').next, 'W');
  assert.equal(parse('1CN,1DW').next, 'N');
  assert.deepEqual(parse('1CN,1DW').calls.map(c => c.bid), ['1♣','Pass','Pass','1♦']);
  assert.equal(context(parse('["1CN","1NE"]','S','W')).scenario, '1NT');
  assert.equal(context(parse('1HW', 'N', 'E')).scenario, '1♥');
  assert.equal(parse('1CN,PE,2DS','N','W').calls.length, 3);
  assert.equal(parse('1CN,PE,2DS','N','N').calls.filter(c => c.inferred).length, 1);
  assert.equal(parse('1CN,1NE', 'N', 'S').calls.length, 2);
});

test('X and XX stay explicit, with or without seat suffixes', () => {
  assert.deepEqual(parse('1CN,X,XX'), parse('1CN,XE,XXS'));
  const state = parse('1CN,XW,XXS', 'N', 'N');
  assert.deepEqual(state.calls.map(c => c.bid), ['1♣','Pass','Pass','X','Pass','Pass','XX','Pass']);
  assert.equal(state.doubled, 'XX');
  assert.equal(state.next, 'N');
  assert.throws(() => parse('1CN,XS'), /賭倍/);
  assert.throws(() => parse('1CN,XE,XXW'), /再賭/);
  assert.throws(() => parse('1CN,XXS'), /再賭/);
});

test('inferred passes end the auction before a repeated caller can bid again', () => {
  assert.equal(parse('1CN','N','N').next, null);
  assert.equal(parse('1CN,XE','N','E').next, null);
  assert.equal(parse('1CN,PE,PS','N','N').next, null);
  assert.equal(parse('1CN,PE,PS,PW','N','S').calls.length, 4);
  assert.throws(() => parse('1CN,2CN'), /結束/);
  assert.throws(() => parse('1CN,PE,2DE'), /結束/);
  assert.equal(parse('PN,PW','N','W').next, null);
});

test('double and redouble depend on the partnership, even after passes', () => {
  assert.equal(parse('1CN,XE,XXS').doubled, 'XX');
  assert.equal(parse('1CN,PE,PS,XW,PN,PE,XXS').doubled, 'XX');
  assert.equal(parse('1CN,XE,XXS,2DW').doubled, '');
  for (const text of ['X','XX','1C,XX','1C,P,X','1C,X,X','1C,X,P,XX','1C,X,XX,X']) {
    assert.throws(() => parse(text), Error, text);
  }
});

test('four passes or three passes after a non-pass finish the auction', () => {
  assert.equal(parse('P,P,P').next,'W');
  assert.equal(parse('PN,PE,PS,PW').next,null);
  assert.equal(parse('1NE,P,P').next,'N');
  assert.equal(parse('1N,X,P,P,XX,P,P,P').next,null);
  assert.throws(() => parse('1N,P,P,P,P'), /結束/);
  assert.throws(() => parse('P,P,P,P,1N'), /結束/);
});

test('route only supported auctions to candidate rules', () => {
  const read = text => context(parse(text));
  assert.equal(read('PW,PN').position, 3);
  assert.equal(read('1CN,1NE').scenario, undefined);
  assert.match(read('1CN,1NE').notes.join(''), /蓋叫 1NT/);
  assert.equal(read('1CN,1NE,PS').scenario, '1NT');
  assert.equal(read('1CN,PE').scenario, '1♣');
  assert.equal(read('1CN,XE').scenario, undefined);
  assert.equal(read('PN,PE,1HS,PW').scenario, undefined);
  assert.equal(read('2DN,PE,2NS,PW').scenario, '2♦-2NT');
  assert.equal(read('2DN,2HE,2NS,PW').scenario, undefined);
  assert.equal(read('1CN,PE,1NS,PW').scenario, undefined);
  assert.deepEqual(read('P,P,P,P').notes, []);
});

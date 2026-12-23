import assert from 'node:assert';
import { classify } from './public/gestures.js';
function hand(up, thumb = {x:-.8,y:-.5}) {
  const p = Array.from({length:21}, () => ({x:0,y:0}));
  p[9] = {x:0,y:-1}; p[4] = thumb;
  [[8,6],[12,10],[16,14],[20,18]].forEach(([t,j], i) => { p[j] = {x:i*.2,y:-1.3}; p[t] = {x:i*.2,y: up[i] ? -2 : -.7}; });
  return p;
}
assert.equal(classify(hand([1,1,1,1])), 'open');
assert.equal(classify(hand([1,0,0,0])), 'point');
assert.equal(classify(hand([0,0,0,0])), 'fist');
assert.equal(classify(hand([1,1,1,1], {x:.1,y:-1.9})), 'pinch');
assert.equal(classify(hand([1,1,1,1], {x:.45,y:-2}), true), 'pinch');
assert.equal(classify(hand([1,1,1,1], {x:.45,y:-2}), false), 'open');
console.log('gesture tests passed');
const { parse } = await import('./public/intents.js');
assert.equal(parse('What are my updates?').type, 'updates');
assert.equal(parse('call Ram').who, 'Ram');
assert.equal(parse('Send mail to Ram saying I am late').body, 'I am late');
assert.equal(parse('send a mail').type, 'mailhelp');
assert.equal(parse('what is a black hole').type, 'question');
assert.equal(parse('make it bigger'), null);
console.log('intent tests passed');

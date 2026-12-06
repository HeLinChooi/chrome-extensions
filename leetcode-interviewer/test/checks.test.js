import test from 'node:test';
import assert from 'node:assert/strict';
import { codeOnly, silences, sentences, talkingChecks, scorecardMarkdown } from '../server/lib/checks.js';

const piece = (atS, text, lengthS = 3) => ({ atMs: atS * 1000, lengthMs: lengthS * 1000, text });
const line = (atS, text) => ({ atMs: atS * 1000, text });
const check = (result, name) => result.checks.find((c) => c.name.startsWith(name));

test('writing the approach comment is not coding', () => {
  const start = 'var f = function(arr) {\n};';
  const commented = 'var f = function(arr) {\n  // brute force: every pair, O(n^2)\n  /* idea */\n};';
  assert.equal(codeOnly(commented), codeOnly(start));
  assert.notEqual(codeOnly('var f = function(arr) {\n  let sum = 0;\n};'), codeOnly(start));
});

test('a URL in code is kept, because // after a colon is not a comment', () => {
  assert.match(codeOnly('const u = "https://x.y";'), /https:\/\/x\.y/);
});

test('a silence is the gap between the end of one piece of speech and the start of the next', () => {
  const gaps = silences([piece(0, 'Let me read the problem.'), piece(20, 'Okay.'), piece(25, ''), piece(26, 'So n is up to ten to the five.')]);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].ms, 17000);
  assert.equal(gaps[0].announced, true);
});

test('a silence after an ordinary line is not announced', () => {
  const [gap] = silences([piece(0, 'I get the sum first.'), piece(15, 'Then I loop.')]);
  assert.equal(gap.announced, false);
});

const good = {
  transcript: [
    line(10, 'n is up to 5 times ten to the four.'),
    line(30, 'Brute force tries every pair of cuts, O of n squared.'),
    line(60, 'Each part is the total over three, so one pass, O(n) time and O(1) space.'),
    line(70, 'Should I code this now?'),
    line(200, 'Now the loop adds each number.'),
  ],
  // Talking without a break from 10 s to 73 s, then quiet while coding until 200 s.
  pieces: [piece(10, 'a', 20), piece(30, 'b', 30), piece(60, 'c', 10), piece(70, 'd'), piece(200, 'e')],
  firstCodeAtMs: 90000,
  turnPresses: [72000],
};

test('a session that says everything before code passes the first three checks', () => {
  const result = talkingChecks(good);
  assert.equal(check(result, 'Steps').result, 'pass');
  assert.equal(check(result, 'Magic').result, 'pass');
  assert.equal(check(result, 'No unannounced').result, 'pass');
  assert.equal(check(result, 'No code').result, 'pass');
});

test('silences after the Magic Question do not count', () => {
  // The 70 s to 200 s gap is during coding, which is allowed.
  const result = talkingChecks(good);
  assert.equal(result.gaps.length, 1);
  assert.equal(check(result, 'No unannounced').evidence.length, 0);
});

test('pieces of one sentence are joined, so a question split by a pause is still found', () => {
  assert.deepEqual(sentences([line(70, 'Should I'), line(72, 'code this now?'), line(90, 'Okay.')]),
    [{ atMs: 70000, text: 'Should I code this now?' }, { atMs: 90000, text: 'Okay.' }]);
  const result = talkingChecks({ ...good, transcript: [line(60, 'O(n) time and O(1) space.'), line(70, 'Should I'), line(72, 'code this now?')] });
  assert.equal(check(result, 'Magic').result, 'pass');
});

test('a session with no audio timing says so, instead of passing the silence check', () => {
  assert.equal(check(talkingChecks({ ...good, pieces: [] }), 'No unannounced').result, 'check');
});

test('the Magic Question without time and space is half a pass', () => {
  const result = talkingChecks({ ...good, transcript: [line(10, 'I will use a running sum.'), line(70, 'Can I start coding?')] });
  assert.equal(check(result, 'Magic').result, 'partial');
});

test('"Let me try to code it now" is not the Magic Question', () => {
  const result = talkingChecks({ ...good, transcript: [line(60, 'O(n) time. Let me try to code it now.')] });
  assert.equal(check(result, 'Magic').result, 'missed');
});

test('an unannounced silence before the Magic Question is counted and quoted', () => {
  const result = talkingChecks({ ...good, pieces: [piece(0, 'I get the sum first.'), piece(20, 'Should I code this now?')], transcript: [line(20, 'Should I code this now?')] });
  const silence = check(result, 'No unannounced');
  assert.equal(silence.result, 'missed');
  assert.match(silence.evidence[0].text, /^17\.0 s after "I get the sum first\."/);
});

test('a line that sounds like code, after coding starts, is flagged for checking', () => {
  const result = talkingChecks({ ...good, transcript: [...good.transcript, line(120, 'for let i equals zero, i plus plus')] });
  assert.equal(check(result, 'No code').result, 'check');
});

test('the scorecard has the checks table, the conversation in time order and the final code', () => {
  const session = {
    ...good, problem: { title: 'Two Sum', difficulty: 'Easy' }, slug: 'two-sum', startedAt: 0, endedAtMs: 300000,
    mode: 'button', interviewer: [line(75, 'Yes, go ahead.')], language: 'javascript', code: 'let x = 1;',
  };
  const md = scorecardMarkdown(session, talkingChecks(session));
  assert.match(md, /\| Magic Question, with time and space \| ✓ \|/);
  assert.match(md, /- \[1:10\] \*\*Me:\*\* Should I code this now\?\n- \[1:12\] \*\*Me:\*\* \(pressed Your turn\)\n- \[1:15\] \*\*Interviewer:\*\* Yes, go ahead\./);
  assert.match(md, /```javascript\nlet x = 1;\n```/);
});

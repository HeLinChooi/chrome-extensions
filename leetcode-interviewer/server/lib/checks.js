// The four talking checks from Coin's cheat sheet ("What to say aloud at each
// step"), worked out from one session's transcript and code. Pure.
//
// 1. Steps 1 to 4 aloud before any code: the limit on n, a brute force, the time and space.
// 2. The Magic Question ("Should I code this now?"), with the time and the space.
// 3. Before the Magic Question, no silence of 10 s or more that was not announced.
// 4. No code read aloud.
//
// The transcript can be wrong (about 1 word in 13), so each check quotes the
// lines it used, for Coin to judge.

const LIMIT = /\b(10 to the|ten to the|10\^|constraints?|limit|up to \d|n is (up to|at most|less than)|length is)\b/i;
const BRUTE = /\b(brute[- ]?force|naive|every (pair|subarray|substring|combination)|all (pairs|subarrays|substrings))\b/i;
const COMPLEXITY = /\b(o\s*\(|o of\b|big o|linear|quadratic|constant (time|space)|log n|n log|n squared|n\^2)/i;
// A question, not "Let me try to code it now", which only says what comes next.
const MAGIC = /\b(should|can|shall|may) i\b[^.?!]*\b(cod|writ|implement)|\b(okay|ok|fine|alright|all right) (if|for me to|to) (i )?(start )?(cod|writ|implement)|\b(start coding|code (this|it)( now| up)?)\s*\?/i;
const ANNOUNCED = /\b(let me (think|read|see|check|trace|try|look)|(i('| a)?m going to|i('| wi)ll|i need to|give me|can i (take|have)) .{0,30}(think|read|moment|minute|second|while|quiet)|think (quietly|about it|for a)|one (moment|second|minute))/i;
const CODE_ALOUD = /\b(for let|let \w+ (equals|=)|const \w+ (equals|=)|plus plus|equals equals|triple equals|semicolon|open (bracket|paren)|close (bracket|paren)|curly brace|i\+\+)/i;

export const LONG_SILENCE_MS = 10000;
/** The time and space can be said just before the question, not only in it. */
const COMPLEXITY_BEFORE_MS = 30000;

/** The code with comments and spaces removed, so writing the approach comment is not coding. */
export function codeOnly(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/^\s*#.*$/gm, '')
    .replace(/\s+/g, '');
}

/** Gaps between speech, from Whisper's pieces that had words. */
export function silences(pieces) {
  const speech = pieces.filter((piece) => piece.text).sort((a, b) => a.atMs - b.atMs);
  const gaps = [];
  for (let i = 1; i < speech.length; i++) {
    const before = speech[i - 1];
    const from = before.atMs + before.lengthMs;
    const ms = speech[i].atMs - from;
    if (ms >= LONG_SILENCE_MS) gaps.push({ atMs: from, ms, after: before.text, announced: ANNOUNCED.test(before.text) });
  }
  return gaps;
}

/**
 * Whisper's lines are pieces of speech cut at 700 ms pauses, so one sentence
 * can be two lines ("Should I" / "code this now?"). Lines that start within
 * JOIN_MS of the previous one are joined, up to SPAN_MS per joined line.
 */
const JOIN_MS = 4000;
const SPAN_MS = 30000;
export function sentences(transcript) {
  const joined = [];
  for (const line of [...transcript].sort((a, b) => a.atMs - b.atMs)) {
    const last = joined.at(-1);
    if (last && line.atMs - last.lastAtMs <= JOIN_MS && line.atMs - last.atMs <= SPAN_MS) {
      last.text += ` ${line.text}`;
      last.lastAtMs = line.atMs;
    } else {
      joined.push({ atMs: line.atMs, lastAtMs: line.atMs, text: line.text });
    }
  }
  return joined.map(({ atMs, text }) => ({ atMs, text }));
}

function firstMatch(lines, pattern) {
  return lines.find((line) => pattern.test(line.text)) ?? null;
}

/**
 * session: { transcript: [{atMs, text}], pieces: [{atMs, lengthMs, text}],
 *            firstCodeAtMs: number | null, turnPresses: [atMs] }
 */
export function talkingChecks({ transcript: lines, pieces = [], firstCodeAtMs, turnPresses = [] }) {
  const transcript = sentences(lines);
  const beforeCode = firstCodeAtMs === null ? transcript : transcript.filter((line) => line.atMs < firstCodeAtMs);
  const afterCode = firstCodeAtMs === null ? [] : transcript.filter((line) => line.atMs >= firstCodeAtMs);

  const limit = firstMatch(beforeCode, LIMIT);
  const brute = firstMatch(beforeCode, BRUTE);
  const complexity = firstMatch(beforeCode, COMPLEXITY);
  const steps = [limit, brute, complexity].filter(Boolean).length;

  const magic = firstMatch(beforeCode, MAGIC);
  const magicComplexity = magic && transcript.find((line) =>
    line.atMs <= magic.atMs && line.atMs >= magic.atMs - COMPLEXITY_BEFORE_MS && COMPLEXITY.test(line.text));

  const cutoff = magic?.atMs ?? firstCodeAtMs ?? Infinity;
  const gaps = silences(pieces);
  const unannounced = gaps.filter((gap) => !gap.announced && gap.atMs < cutoff);
  const aloud = afterCode.filter((line) => CODE_ALOUD.test(line.text));

  return {
    firstCodeAtMs,
    gaps,
    checks: [
      {
        name: 'Steps 1 to 4 aloud before code',
        result: steps === 3 ? 'pass' : steps === 0 ? 'missed' : 'partial',
        detail: [
          limit ? 'limit on n said' : 'no limit on n',
          brute ? 'brute force said' : 'no brute force',
          complexity ? 'time and space said' : 'no time or space',
        ].join('; '),
        evidence: [limit, brute, complexity].filter(Boolean),
      },
      {
        name: 'Magic Question, with time and space',
        result: !magic ? 'missed' : magicComplexity ? 'pass' : 'partial',
        detail: !magic ? 'no "Should I code this now?" before the first code'
          : magicComplexity ? 'asked, with the time and space' : 'asked, but without the time and space',
        evidence: [magicComplexity, magic].filter((line, i, all) => line && all.indexOf(line) === i),
        turnPresses,
      },
      pieces.length === 0 ? {
        // Sessions before 0.4.0 saved no audio timing.
        name: 'No unannounced silence of 10 s or more before it',
        result: 'check',
        detail: 'this session has no audio timing',
        evidence: [],
      } : {
        name: 'No unannounced silence of 10 s or more before it',
        result: unannounced.length === 0 ? 'pass' : 'missed',
        detail: `${unannounced.length} unannounced before ${magic ? 'the Magic Question' : firstCodeAtMs !== null ? 'the first code' : 'the end'}; ${gaps.length} of 10 s or more in all`,
        evidence: unannounced.map((gap) => ({ atMs: gap.atMs, text: `${(gap.ms / 1000).toFixed(1)} s after "${gap.after}"` })),
      },
      {
        name: 'No code read aloud',
        result: aloud.length === 0 ? 'pass' : 'check',
        detail: aloud.length === 0 ? 'no line sounded like code' : `${aloud.length} line(s) may be code read aloud`,
        evidence: aloud,
      },
    ],
  };
}

function clock(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const MARK = { pass: '✓', partial: '½', missed: '✗', check: '?' };

/** The scorecard as Markdown: the checks, then the whole conversation, then the final code. */
export function scorecardMarkdown(session, result) {
  const { problem, slug, startedAt, endedAtMs, mode, transcript, interviewer, turnPresses, language, code } = session;
  const lines = [
    `# ${problem.title}: mock interview`,
    '',
    `- Problem: https://leetcode.com/problems/${slug}/ (${problem.difficulty})`,
    `- Started: ${new Date(startedAt).toISOString()}`,
    `- Length: ${clock(endedAtMs)}`,
    `- The interviewer speaks: ${mode === 'interviewer' ? 'also by itself' : 'only after Your turn'}`,
    `- First code typed: ${result.firstCodeAtMs === null ? 'never' : clock(result.firstCodeAtMs)}`,
    '',
    '## Talking checks',
    '',
    'Worked out from the transcript, which can be wrong; the quoted lines are what each check used.',
    '',
    '| Check | Result | Detail |',
    '|---|---|---|',
    ...result.checks.map((check) => `| ${check.name} | ${MARK[check.result]} | ${check.detail} |`),
    '',
  ];
  for (const check of result.checks) {
    if (!check.evidence.length) continue;
    lines.push(`**${check.name}:**`, '', ...check.evidence.map((line) => `- [${clock(line.atMs)}] ${line.text}`), '');
  }
  const conversation = [
    ...transcript.map((line) => ({ ...line, who: 'Me' })),
    ...interviewer.map((line) => ({ ...line, who: 'Interviewer' })),
    ...turnPresses.map((atMs) => ({ atMs, who: 'Me', text: '(pressed Your turn)' })),
  ].sort((a, b) => a.atMs - b.atMs);
  lines.push('## Conversation', '', ...conversation.map((line) => `- [${clock(line.atMs)}] **${line.who}:** ${line.text}`), '');
  lines.push('## Final code', '', `\`\`\`${language}`, code, '```', '');
  return lines.join('\n');
}

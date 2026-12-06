# LeetCode Interviewer: plan

A mock interviewer for practising LeetCode out loud. Coin solves a problem on
leetcode.com and talks through it. The interviewer listens, reads his code,
and replies in a side panel, in text. At the end it writes a scorecard.

Decisions by Coin on 22 Oct 2026:

- **On leetcode.com**, as a Chrome extension, so LeetCode's own Run and Submit
  still work.
- **Text replies only.** No voice output.
- **Whisper on the Mac** for speech to text. The audio never leaves the Mac.
- **The two failures to design against** (from interviewing.io's AI
  interviewer): it talked too much, and it did not understand him.

The behaviour comes from *Beyond Cracking the Coding Interview*, Ch 19 (the
universal rubric) and Ch 20 (the stages of a coding interview). Coin's notes
are in `knowledge-base/docs/career/bctci/`.

## Stage 1: Listening test
**Goal**: Know whether local Whisper is fast and accurate enough on Coin's voice.
**Success Criteria**: Coin reads `server/passage.txt` aloud. Wrong words are
under 5%, and no interview term (hash map, O of n, pointer) is wrong.
Transcribing a 10-second piece takes under 2 seconds with the model loaded.
**Tests**: `test/word-errors.test.js`. `npm run listen-test` on Coin's voice.
A computer voice (`say`) gave 3.4% wrong words with the prompt, 5.4% without.
Speed, measured on the M3 Pro: a 10-second clip took 1.45 s, of which 0.43 s
was loading the model.

**Result on Coin's voice (22 Oct 2026), 52 s of audio:**

| Model | Wrong words | Time |
|---|---|---|
| large-v3-turbo, plain | 11 (7.5%) | 2.9 s |
| large-v3-turbo, with prompt | 13 (8.8%) | 3.2 s |
| large-v3, plain | 23 (15.6%) | 7.0 s |
| large-v3, with prompt | 25 (17.0%) | 6.8 s |

The 5% criterion failed, but the count overstates the problem. With
large-v3-turbo, every interview term was right. Most errors were word forms
("indexes", "square"). Coin thinks he read "valid" and "indexes" himself,
and both models agree on those. One error changed the meaning: "If it is, I
return both indices" became "I store both indexes". large-v3 dropped most
Big O phrases, and the prompt made both models drop words.

**Decision**: large-v3-turbo, with no prompt. Stage 3 must treat the
transcript as possibly wrong (see there).
**Status**: Complete

## Stage 2: Extension shell
**Goal**: A side panel on `leetcode.com/problems/*`.
**Success Criteria**: The panel shows the open problem's title and Coin's
current code, and updates when he types.
**Tests**: First, check that a script in the page's own JavaScript world can
read the Monaco editor's content. Everything later depends on this.
`test/page-state.test.js`.
- 22 Oct 2026: `window.monaco` is visible in the page. Two Sum has two
  editors: the code (`cpp` when logged out) and a `plaintext` one for test
  cases. Typing fires the model's change event.
- 22 Oct 2026, the built extension in Chromium 1234: the content script
  returned the slug, title, language and code on request, and pushed a new
  snapshot after typing. Headless Chromium gets Cloudflare's "Just a
  moment..." page, so a check like this needs a visible window.
- 22 Oct 2026, Coin's Chrome: the panel showed the title, language and code,
  and updated as he typed.
**Status**: Complete

## Stage 3: Interviewer
**Goal**: Microphone → `whisper-server` (model stays loaded) → Claude → panel.
**Success Criteria**: It stays quiet while Coin talks. It speaks only when:
he asks it something; he is silent for about 60 seconds (adjustable); he
starts coding before stating an approach and its complexity; or he says
something wrong, such as a wrong Big O. It always gets the code and the speech
together. Hints come in steps, from small to large, and each one is recorded.
The transcript can be wrong (Stage 1 measured 7.5% wrong words). When Coin's
speech contradicts his code, the interviewer asks what he meant ("valid or
invalid?"). It never marks him wrong on the transcript alone.
**Tests**: A scripted mock with each of the four triggers, and one where it
must stay quiet. Check model IDs and prices with the `claude-api` skill before
choosing a model.
**Decisions (22 Oct 2026)**:
- Model: `claude-sonnet-5-5`, chosen by Coin. Adaptive thinking at `low`
  effort, structured output, server-side refusal fallback (`"default"`).
- The microphone is recorded by the server with ffmpeg, not by the panel:
  that path was proven in Stage 1, and the panel's microphone permission was
  not tested.
- Audio is split into utterances at 700 ms pauses (measured on Coin's
  recording), and cut at 6 s. Claude is asked after new words, then a 2.5 s
  pause or 5 s with no new words; or after 60 s with no words (once).
- `whisper-server` keeps the model loaded: 0.86 s for a 10 s clip.
- Each call is one stateless request: the system prompt and the problem are
  cached, and the transcript, code and event follow.
- The API key file is a copy of `ANTHROPIC_API_KEY` from
  `~/helin-openclaw/openclaw/.env` (Coin chose to share the travel bot's key).
  If that key is rotated, copy it again (README, "The API key").
**Dry run (22 Oct 2026)**, Coin's passage recording as a `turn-end`: the first
call took 5.4 s and wrote 1,820 tokens to the cache; the second took 2.3 s
and read them from the cache. Each call used 296 new input tokens and 100 to
200 output tokens. Both replies answered his clarifying questions; the
second also asked whether the sorted sliding window keeps the original
indexes, without giving the answer.
- 23 Oct 2026, first live try: the panel said "Server not running". Chrome
  sends no Origin header on a GET from the extension page, so the server
  refused `/events` with 403. Fixed in 0.2.1: a GET without an Origin is
  allowed, and everything else still needs an extension Origin.
- 23 Oct 2026, first live mocks: while Coin was quiet, "Thank you." appeared
  about every 14 seconds (8 times in one 2-minute session). Whisper writes
  that for a clip with no speech. Fixed in 0.3.2 with whisper.cpp's Silero
  speech detector (`--vad`): silence, noise and a beep gave no text, his
  passage had 8 wrong words instead of 9, and one-word replies ("Done.",
  "Yes.") still came through. What made a sound every 14 seconds is unknown.
- 23 Oct 2026, 123. Best Time to Buy and Sell Stock III: Coin asked "What
  do you think? Can you answer me?" at 14:11 and got a reply only at 16:05.
  Four decisions in between chose quiet. Replaying that moment, Claude
  answered 3 of 3 times with the old prompt too, so the question most likely
  had not reached Claude yet. The likely cause: quiet was measured only by
  loudness, so typing or noise held an utterance open for up to 30 s, and the
  2.5 s pause never came. Fixed in 0.4.0: utterances are cut at 6 s, a turn
  also ends after 5 s with no new words (Coin's idea, as on interviewing.io),
  and the long silence is measured by words. The session now logs every
  piece of audio (`pieces`), to confirm the cause on the next mock.
**Status**: In Progress. Waiting for Coin's first live mock.

## Stage 4: Scorecard
(6 Dec 2026: the talking checks are in Stage 8. The rubric written by Claude
is still to do.)
**Goal**: A scorecard on the four rubric categories (problem solving, coding,
verification, communication), each point quoting Coin with a timestamp.
**Success Criteria**: Saved as markdown with the transcript to
`knowledge-base/docs/career/interviews/record/`, never to this public repo.
**Tests**: One real mock by Coin, end to end.
**Status**: Not Started

## Stage 5: One command to start
**Goal**: No terminal to keep open, and no file or script to remember.
**Success Criteria**: `interview` starts the server in the background and
says when Whisper is loaded; `interview stop` stops it and saves a running
interview; `interview log` shows its output. The panel names the command when
the server is not running.
**Tests**: Run `interview`, `interview` again (already running), `interview
stop`, `interview stop` again (not running).
- 6 Dec 2026: all four gave the expected message; Whisper loaded in about 2 s.
**Decision (6 Dec 2026)**: not launchd. A launchd agent would need its own
microphone permission, and macOS can refuse it without a prompt, recording
silence. Started from a terminal, it uses the terminal's permission, which
talk-timer already uses.
**Status**: Complete

## Stage 6: "Your turn"
**Goal**: Coin decides when the interviewer replies, as a candidate does by
stopping and waiting.
**Success Criteria**: A "Your turn" button in the panel, and a shortcut
(⌘⇧Y, set in chrome://extensions/shortcuts) that works while the editor has
the focus. After a press, the interviewer always replies. It first waits
800 ms of microphone quiet, so his last words are cut off and transcribed
(the mic splits at 700 ms), but never more than 6 s.
**Tests**: `nextEvent` tests for the wait, the 6 s limit, and priority over
the other events. The prompt test checks that "your-turn" always gets a reply.
- 6 Dec 2026: unit tests pass. The live check of a reply could not run: the
  API key file was refused with 401 (invalid key). Copy the key again
  (README, "The API key").
**Status**: In Progress: waiting for a live reply once the key is replaced.

## Stage 7: The interruption switch
**Goal**: Coin chooses whether the interviewer may speak first.
**Success Criteria**: Two settings in the panel, remembered between sessions,
and changeable during an interview. "Only when I press Your turn" (the
default) never calls Claude except after the button. "Also by itself" keeps
the Stage 3 triggers: a minute of silence, coding before the approach and its
complexity, or something wrong. Each change is saved in the session.
**Tests**: `nextEvent` in button mode: a pause and a long silence ask
nothing; the button still gets a reply.
- 6 Dec 2026: unit tests pass.
**Status**: Complete (live check together with Stage 6)

## Stage 8: Talking checks, timed against the code
**Goal**: talk-timer's four checks in the interviewer, so voice, code and
checks are one session.
**Success Criteria**: At Stop, the panel shows the four checks, and a
Markdown scorecard is saved beside the JSON: the checks with the lines each
used, the conversation with each "Your turn", and the final code. "Before
code" ends at the first snapshot whose code, without comments and spaces,
differs from the starting code, so the approach comment does not count.
Whisper's pieces that start within 4 s of each other are joined first, so a
question split by a pause is still found.
**Tests**: `test/checks.test.js`, 13 tests.
- 6 Dec 2026: the server driven without a microphone (`MIC=':99'`): start,
  a comment-only snapshot, a code snapshot, a mode change, Your turn and stop.
  The first code was dated at the code snapshot, not the comment; the mode
  change and the press were saved; the scorecard was written. Claude's reply
  failed with 401 (the key).
- On the five sessions from 23 Oct, which have no audio timing, the silence
  check says so instead of passing.
**Status**: In Progress: waiting for a live mock.

# LeetCode Interviewer

A mock interviewer that listens while you solve a LeetCode problem out loud,
reads your code, and replies in text. Work in progress: the stages are in
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

Unlike the other extensions here, it needs a small server on your Mac. The
server runs Whisper, so your audio stays on the Mac, and it holds the Claude
API key, so the key never reaches the browser.

## Setup

```bash
brew install whisper.cpp ffmpeg
mkdir -p ~/.local/share/whisper
curl -L -o ~/.local/share/whisper/ggml-large-v3-turbo.bin \
  https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin
```

The model is 1.6 GB. Its SHA-256 is
`1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69`.

Whisper also needs a small speech detector (Silero VAD, 885 KB). Without it,
Whisper writes "Thank you." when you are quiet.

```bash
curl -L -o ~/.local/share/whisper/ggml-silero-v6.2.0.bin \
  https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin
```

Its SHA-256 is
`2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987`.

## The API key

The server calls Claude (Sonnet 5.5) with your own API key. It reads the key
from a file outside the repo. Copy the key from console.anthropic.com, then:

```bash
mkdir -p ~/.config/leetcode-interviewer && (umask 077; pbpaste > ~/.config/leetcode-interviewer/anthropic-key)
```

`pbpaste` writes the clipboard to the file, so the key never appears in a
command line. `umask 077` makes the file readable only by you.

## Running an interview

Once, after each change to the extension:

```bash
npm install
npm run build      # then load dist/ with Load unpacked in chrome://extensions
ln -sf "$PWD/bin/interview" ~/.local/bin/interview
```

Each time you practise, type in any terminal:

```bash
interview          # starts the server in the background; the terminal can close
interview stop     # when you are done for the day
interview log      # the server's last lines, if something looks wrong
```

The server runs from the terminal's session, so it uses the terminal's
microphone permission, as `talk start` does. A server started by launchd at
login would need its own permission, which macOS may refuse without asking,
leaving the recording silent.

Open a LeetCode problem, click the toolbar icon to open the side panel,
choose when the interviewer may speak, and click **Start interview**:

- **Only when I press Your turn** (the default): it never speaks first.
- **Also by itself**: it may also speak after a minute of silence, when you
  start coding before giving the approach and its time and space, or when you
  say something wrong.

Press **Your turn** (or ⌘⇧Y, which works while the editor has the focus)
when you stop and wait for a reply, as after the Magic Question. The
shortcut can be changed at `chrome://extensions/shortcuts`.

When you click **Stop interview**, the panel shows the four talking checks
from the cheat sheet, timed against your code: steps 1 to 4 before code, the
Magic Question with time and space, unannounced silences of 10 s or more
before it, and code read aloud. "Before code" ends when code other than
comments first changes. A Markdown scorecard with the checks, the whole
conversation and the final code is saved beside the session's JSON.
 Talk through the problem out loud. The panel shows
what Whisper heard, in small grey text, and what the interviewer says. The
microphone is recorded only between **Start interview** and **Stop
interview**. Click Stop interview only when you have finished the problem. It
saves the session as JSON, and the scorecard as Markdown, in
`server/recordings/sessions/`.

Only one interview runs at a time, because there is one microphone. Every
open panel shows the same conversation. A panel on another tab says which
problem the interview is on, and Start interview stays hidden until you stop.

The interviewer is asked whether to speak only after you say something and
then pause for 2.5 seconds, or after 5 seconds with no new words (typing
can hide a pause). It is also asked after 60 seconds with no words. Most of
the time it chooses to stay quiet. Each decision is printed in the server's terminal, with its time and
token counts.

To check the Claude call on a saved recording, without the microphone:

```bash
npm run dry-run -- server/recordings/<file>.wav two-sum
```

## Listening test

```bash
npm run listen-test
```

It records from the microphone while you read `server/passage.txt` aloud,
then prints how long Whisper took and which words it got wrong. Run it in
your own terminal: macOS asks once for microphone access, and it needs Enter
to stop. Recordings are saved in `server/recordings/`, which git ignores.

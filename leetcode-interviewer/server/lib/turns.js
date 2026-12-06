// When to ask Claude whether to speak. Pure.

/**
 * - 'turn-end': Coin said something new and then paused, so he may have
 *   finished a thought or asked a question.
 * - 'long-silence': he has been quiet for a long time, and may be stuck.
 *   Asked once per silence (`nudged`).
 * - 'your-turn': he pressed "Your turn", so the interviewer must reply. It
 *   waits until the microphone has been quiet for flushMs, so his last words
 *   are cut off and sent to Whisper first, but never more than turnWaitMs.
 *   sinceTurnPressMs is null when the button has not been pressed.
 *
 * mode is Coin's switch in the panel. 'button': only 'your-turn', so the
 * interviewer never speaks first. 'interviewer': all three events.
 * Between these, nothing is sent: that is how the interviewer stays quiet.
 *
 * silentMs is quiet by loudness: fast, but typing or room noise can stop it
 * ever growing. textQuietMs is the time since Whisper last returned words,
 * which noise does not reset.
 */
export function nextEvent({ silentMs, textQuietMs, newSpeech, nudged, turnEndMs, textTurnEndMs, longSilenceMs,
  sinceTurnPressMs, flushMs, turnWaitMs, mode }) {
  if (sinceTurnPressMs !== null && (silentMs >= flushMs || sinceTurnPressMs >= turnWaitMs)) return 'your-turn';
  if (mode === 'button') return null;
  if (newSpeech && (silentMs >= turnEndMs || textQuietMs >= textTurnEndMs)) return 'turn-end';
  if (!nudged && textQuietMs >= longSilenceMs) return 'long-silence';
  return null;
}

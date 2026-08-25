# Voice cutout and speaking pace — 2026-08-25

## Debug report

- **Symptom:** ElevenLabs playback was reported to stop partway through a reply, and the speaking pace felt slow.
- **Root cause:** ElevenLabs returned a complete, decodable 40.2-second MP3 for the affected 490-character script. Two application risks remained: the voice-director LLM could rewrite the full dialogue, and a subsequent automatic voice request called `stopVoice()`, aborting and revoking audio that was already playing.
- **Fix:** The LLM now selects only one allowlisted emotion tag, which is prepended in code to the untouched cleaned reply. Automatic replies queue behind active playback instead of interrupting it. Eleven v3 receives a hidden `[rushed]` pacing cue.
- **Evidence:** Historical and newly generated audio both returned HTTP 200 and decoded completely with FFmpeg. Regression tests assert that attempted LLM rewrites cannot change the spoken words. A same-text, same-seed A/B reduced the sample from 6.35 seconds to 6.03 seconds with `[rushed]`; the numeric speed setting had no effect on v3.
- **Regression test:** `tests/Feature/ShipAiConsoleTest.php`.
- **Related:** ElevenLabs' general documentation lists numeric speed controls, but its v3-specific guide says speed is unavailable for v3 and pacing should be directed through audio tags. Live A/B testing confirmed the v3-specific behavior for this voice.
- **Status:** DONE

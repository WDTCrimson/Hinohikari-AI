# Voice cutout and speaking pace — 2026-08-25

## Debug report

- **Symptom:** ElevenLabs playback was reported to stop partway through a reply, and the speaking pace felt slow.
- **Root cause:** ElevenLabs returned a complete, decodable 40.2-second MP3 for the affected 490-character script. Two application risks remained: the voice-director LLM could rewrite the full dialogue, and a subsequent automatic voice request called `stopVoice()`, aborting and revoking audio that was already playing.
- **Fix:** The LLM now selects only one allowlisted emotion tag, which is prepended in code to the untouched cleaned reply. Automatic replies queue behind active playback instead of interrupting it. ElevenLabs receives `voice_settings.speed = 1.15`.
- **Evidence:** Historical and newly generated audio both returned HTTP 200 and decoded completely with FFmpeg. Regression tests assert that attempted LLM rewrites cannot change the spoken words and that the speed parameter is sent.
- **Regression test:** `tests/Feature/ShipAiConsoleTest.php`.
- **Related:** ElevenLabs documents a supported speed range of 0.7–1.2, with 1.0 as the default.
- **Status:** DONE

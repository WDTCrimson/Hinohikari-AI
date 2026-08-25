# Voice cutout, emoji sanitizing, and speaking pace — 2026-08-25

## Debug report

- **Symptom:** ElevenLabs playback stopped at the first kaomoji in an 831-character, two-paragraph reply, so only the first sentence was spoken. Earlier playback could also be interrupted by a subsequent automatic voice request, and the speaking pace felt slow.
- **Root cause:** Production reflection showed `cleanVoiceText()` reduced the 831-character reply to 45 characters: `Big brother, you are an absolute genius! (๑ ᴗ`. PHP's `strip_tags()` interpreted the `<` in `(๑>ᴗ<๑)` as the beginning of an unterminated HTML tag and discarded the rest of the reply before ElevenLabs received it. The earlier interruption risk came from new automatic requests revoking active audio.
- **Fix:** Voice cleaning now removes only syntactically complete HTML-like tags and removes denser kaomoji tokens as a unit. The LLM selects only one allowlisted emotion tag, automatic replies queue behind active playback, and Eleven v3 receives a hidden `[rushed]` pacing cue.
- **Evidence:** The exact three kaomoji forms from the affected reply now clean to complete sentences, including all text after each art token. The regression test asserts the second paragraph and final sentence are present in the ElevenLabs request. Earlier live A/B testing confirmed `[rushed]` reduced sample duration while numeric v3 speed settings had no effect.
- **Regression test:** `tests/Feature/ShipAiConsoleTest.php` (`voice sanitizing removes kaomoji without truncating everything after a less than sign`).
- **Related:** ElevenLabs' general documentation lists numeric speed controls, but its v3-specific guide says speed is unavailable for v3 and pacing should be directed through audio tags. Live A/B testing confirmed the v3-specific behavior for this voice.
- **Status:** DONE

---
name: nhiko-log-diagnostics
description: >-
  Use this skill when the user asks to analyze logs.txt or debug missing user turns,
  Web Speech blind windows, Half-Duplex barge-in races, OffscreenBrain planning,
  or PageMap auto-summary deduplication issues in Nhiko.
---

# Nhiko Log Diagnostics (`logs.txt`)

Run targeted read-only inspections over `logs.txt` to reconstruct the exact timeline without loading the entire file into context.

## Steps

1. Verify `logs.txt` line count and modification timestamp:
   `wc -l logs.txt && ls -la logs.txt`
2. Inspect the end-to-end voice, VAD, STT, SemanticTurn, and Brain timeline:
   `grep -nE "(silero-vad\.(speech|barge)|SpeechRecognition|SemanticTurn|watchdog|Skipping trailing|Dropping|OffscreenBrain|assistant\.(listening|thinking|speaking))" logs.txt | tail -n 150`
3. Check for post-TTS blind windows (compare `assistant.listening` → `speech-recognition.resumed` → `silero-vad.speech-start` → `onaudiostart` timestamps):
   If `silero-vad.speech-start` occurs before `onaudiostart`, measure the delta in ms and inspect `REVERB_TAIL_SETTLE_MS` / `SpeechRecognition` resume acceleration.
4. Check Brain planning and auto-summary gating:
   `grep -nE "(OffscreenBrain|Auto-summarizing|Extracted PageMap|APPEND QUEUED|PAGE_LOADED_SUMMARY)" logs.txt | tail -n 100`
5. Report exact line numbers and timestamps observed in `logs.txt`.

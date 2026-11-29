#!/usr/bin/env python3
"""
Nivel 2 Piper Dataset Builder for Nhiko (nhiko-medium v3).

Combines:
1. Filtered conversational rows from nhiko_dataset.tar.gz (removing macOS ._ AppleDouble
   garbage and stiff 25+ word formal "usted" legal/brochure paragraphs).
2. Newly synthesized colloquial "tú" Spanish real-estate phrases from nhiko_v3_corpus.csv
   targeting balanced prosody: short reactions (<=6w), paired questions (¿...?), spoken
   prices/apócope ("un mil", "veintiún mil"), multi-clause comma turns, and exclamations.

Usage:
  # Audit combined v2-filtered + v3 corpus statistics without calling any TTS API:
  python3 scripts/piper-v3/build_dataset.py --dry-run

  # Test 1 clip with your Google Labs / AI Studio custom voice (voice_phaeni8ms2tg):
  GEMINI_API_KEY=... python3 scripts/piper-v3/build_dataset.py --synthesize --test-one

  # Synthesize all missing v3 WAVs with voice_phaeni8ms2tg on gemini-3.8-flash-tts and package clean tar.gz:
  GEMINI_API_KEY=... python3 scripts/piper-v3/build_dataset.py --synthesize
"""

from __future__ import annotations

import argparse
import base64
import csv
import io
import json
import os
import re
import struct
import sys
import tarfile
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path
from typing import Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_V2_ARCHIVE = ROOT / "nhiko_dataset.tar.gz"
DEFAULT_V3_CORPUS = Path(__file__).resolve().parent / "nhiko_v3_corpus.csv"
DEFAULT_WORK_DIR = ROOT / "scratch" / "piper_v3_dataset"
DEFAULT_OUT_ARCHIVE = ROOT / "nhiko_dataset_v3.tar.gz"

TARGET_SAMPLE_RATE = 22050

# Detects stiff formal "usted" legal/notarial brochure sentences in v2 that degrade
# conversational prosody when fine-tuning VITS for a casual voice advisor.
FORMAL_USTED_PATTERN = re.compile(
    r"\b("
    r"perm[ií]tame|remit[ií]rselo|podr[aá]|puede\s+examinar|"
    r"su\s+abogado|su\s+propio|su\s+vivienda|su\s+hipoteca|su\s+presupuesto|"
    r"le\s+recomiendo|le\s+muestro|le\s+indico|le\s+env[ií]o|le\s+ayudo|"
    r"desea\s+que|prefiere\s+usted|usted|ustedes|"
    r"cumpliendo\s+rigurosamente|normativa\s+m[aá]s\s+reciente|"
    r"supresi[oó]n\s+de\s+barreras|periodo\s+legal\s+preceptivo|"
    r"autorizaciones\s+administrativas|fondo\s+de\s+reserva\s+holgado|"
    r"derrama\s+extraordinaria|acometer\s+el\s+mantenimiento|"
    r"vivienda\s+unifamiliar\s+independiente|terreno\s+perimetral|"
    r"huerto\s+ecol[oó]gico|proceder\s+a\s+la\s+firma"
    r")\b",
    re.IGNORECASE,
)


def is_clean_conversational_v2(text: str, max_words: int = 20) -> bool:
    words = text.strip().split()
    if len(words) < 3 or len(words) > max_words:
        return False
    if FORMAL_USTED_PATTERN.search(text):
        return False
    return True


def load_v2_metadata(archive_path: Path) -> List[Tuple[str, str]]:
    if not archive_path.exists():
        return []
    rows: List[Tuple[str, str]] = []
    with tarfile.open(archive_path, "r:gz") as tf:
        member = None
        for candidate in ("nhiko_dataset/metadata.csv", "metadata.csv"):
            try:
                member = tf.getmember(candidate)
                break
            except KeyError:
                continue
        if member is None:
            return []
        raw = tf.extractfile(member).read().decode("utf-8")
        for line in raw.splitlines():
            line = line.strip()
            if not line or "|" not in line:
                continue
            clip_id, text = line.split("|", 1)
            rows.append((clip_id.strip(), text.strip()))
    return rows


def load_v3_corpus(corpus_path: Path) -> List[Tuple[str, str, str]]:
    rows: List[Tuple[str, str, str]] = []
    with corpus_path.open("r", encoding="utf-8", newline="") as fh:
        reader = csv.DictReader(fh, delimiter="|")
        for item in reader:
            clip_id = (item.get("id") or "").strip()
            category = (item.get("category") or "general").strip()
            text = (item.get("text") or "").strip()
            if clip_id and text:
                rows.append((clip_id, category, text))
    return rows


def summarize_rows(label: str, rows: List[Tuple[str, str]]) -> None:
    total = len(rows)
    if total == 0:
        print(f"[{label}] 0 rows")
        return
    short = sum(1 for _, t in rows if len(t.split()) <= 6)
    medium = sum(1 for _, t in rows if 7 <= len(t.split()) <= 16)
    long_ = sum(1 for _, t in rows if len(t.split()) > 16)
    questions = sum(1 for _, t in rows if "?" in t)
    exclamations = sum(1 for _, t in rows if "!" in t)
    commas = sum(1 for _, t in rows if "," in t)
    apocope = sum(1 for _, t in rows if re.search(r"\b(?:un|veinti[uú]n)\s+mil\b", t, re.I))
    digits = sum(1 for _, t in rows if re.search(r"\d", t))
    print(f"\n=== {label} ({total} phrases) ===")
    print(
        f"  Word buckets : <=6w={short} ({short*100/total:.1f}%), "
        f"7-16w={medium} ({medium*100/total:.1f}%), "
        f">16w={long_} ({long_*100/total:.1f}%)"
    )
    print(
        f"  Prosody marks: questions={questions} ({questions*100/total:.1f}%), "
        f"exclamations={exclamations} ({exclamations*100/total:.1f}%), "
        f"commas={commas} ({commas*100/total:.1f}%)"
    )
    print(f"  Quality check: apocope_mil={apocope}, raw_digits={digits}")


def pcm16_to_wav_bytes(
    pcm_bytes: bytes,
    sample_rate: int = 24000,
    channels: int = 1,
    target_rate: int = TARGET_SAMPLE_RATE,
) -> bytes:
    """Wrap raw signed 16-bit PCM into a normalized mono WAV (linear resampling if needed)."""
    count = len(pcm_bytes) // 2
    samples = list(struct.unpack(f"<{count}h", pcm_bytes[: count * 2]))
    if channels > 1:
        samples = samples[::channels]

    # Gentle peak normalization to -1 dBFS (~0.89 of full scale) for consistent VITS loudness
    peak = max((abs(s) for s in samples), default=0)
    if peak > 0:
        gain = min(2.5, (32767.0 * 0.89) / peak)
        samples = [max(-32768, min(32767, int(round(s * gain)))) for s in samples]

    # Simple linear resample to 22050 Hz when source is 24000 Hz (avoids external deps)
    if sample_rate != target_rate and len(samples) > 1:
        ratio = sample_rate / float(target_rate)
        out_len = int(round(len(samples) / ratio))
        resampled: List[int] = []
        last_idx = len(samples) - 1
        for i in range(out_len):
            pos = i * ratio
            idx = int(pos)
            frac = pos - idx
            s0 = samples[min(idx, last_idx)]
            s1 = samples[min(idx + 1, last_idx)]
            resampled.append(int(round(s0 + (s1 - s0) * frac)))
        samples = resampled
        sample_rate = target_rate

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack(f"<{len(samples)}h", *samples))
    return buf.getvalue()


def _build_gemini_tts_payload(
    text: str,
    voice_name: str,
    style_prompt: str,
    bare_voice_id: bool = False,
) -> dict:
    is_custom_voice = voice_name.startswith("voice_") or voice_name.startswith("voices/")
    if is_custom_voice:
        if bare_voice_id:
            voice_value = voice_name.removeprefix("voices/")
        else:
            voice_value = voice_name if voice_name.startswith("voices/") else f"voices/{voice_name}"
        voice_config: dict = {"voice": voice_value}
    else:
        voice_config = {"prebuiltVoiceConfig": {"voiceName": voice_name}}

    part: dict = {"text": text}
    if style_prompt:
        part["speechMetadata"] = {"style": style_prompt}

    return {
        "contents": [{"role": "user", "parts": [part]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": voice_config},
        },
    }


def _call_gemini_tts_http(url: str, api_key: str, payload: dict) -> dict:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _extract_retry_seconds(err_body: str, default_sec: float) -> float:
    match = re.search(r'"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"', err_body)
    if match:
        return max(default_sec, min(90.0, float(match.group(1)) + 1.5))
    return default_sec


def synthesize_gemini_tts(
    text: str,
    api_key: str,
    model: str,
    voice_name: str,
    style_prompt: str,
) -> bytes:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = _build_gemini_tts_payload(text, voice_name, style_prompt, bare_voice_id=False)
    retry_delays = (6.0, 15.0, 32.0, 62.0)
    data = None

    for attempt in range(len(retry_delays) + 1):
        try:
            data = _call_gemini_tts_http(url, api_key, payload)
            break
        except urllib.error.HTTPError as err:
            err_body = err.read().decode("utf-8", errors="replace")
            if err.code == 400 and (voice_name.startswith("voice_") or voice_name.startswith("voices/")):
                fallback_style = "" if "speechMetadata" in err_body else style_prompt
                fallback_payload = _build_gemini_tts_payload(
                    text, voice_name, fallback_style, bare_voice_id=True
                )
                try:
                    data = _call_gemini_tts_http(url, api_key, fallback_payload)
                    break
                except urllib.error.HTTPError as err2:
                    err2_body = err2.read().decode("utf-8", errors="replace")
                    raise RuntimeError(f"HTTP {err2.code}: {err2_body[:320]}") from err2
            if err.code in (429, 500, 502, 503, 504) and attempt < len(retry_delays):
                wait_sec = _extract_retry_seconds(err_body, retry_delays[attempt])
                print(
                    f"    [RETRY {attempt+1}/{len(retry_delays)}] HTTP {err.code}, waiting {wait_sec:.1f}s...",
                    flush=True,
                )
                time.sleep(wait_sec)
                continue
            raise RuntimeError(f"HTTP {err.code}: {err_body[:320]}") from err
        except (urllib.error.URLError, TimeoutError) as net_err:
            if attempt < len(retry_delays):
                wait_sec = retry_delays[attempt]
                print(
                    f"    [RETRY {attempt+1}/{len(retry_delays)}] network error ({net_err}), waiting {wait_sec:.1f}s...",
                    flush=True,
                )
                time.sleep(wait_sec)
                continue
            raise RuntimeError(f"Network error: {net_err}") from net_err

    if data is None:
        raise RuntimeError("Gemini TTS returned empty response after retries")

    parts = data["candidates"][0]["content"]["parts"]
    inline = next((p["inlineData"] for p in parts if "inlineData" in p), None)
    if not inline or not inline.get("data"):
        raise RuntimeError(f"Gemini TTS returned no inlineData audio: {data}")
    raw = base64.b64decode(inline["data"])
    mime = inline.get("mimeType", "")
    if raw[:4] == b"RIFF":
        return raw
    sr_match = re.search(r"rate=(\d+)", mime)
    sample_rate = int(sr_match.group(1)) if sr_match else 24000
    return pcm16_to_wav_bytes(raw, sample_rate=sample_rate)


def synthesize_custom_tts(
    text: str,
    endpoint: str,
    api_key: str,
    voice_id: str,
) -> bytes:
    payload = {
        "voice_id": voice_id,
        "text": text,
        "language": "es-ES",
        "format": "wav",
        "sample_rate": 24000,
    }
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read()
    if raw[:4] == b"RIFF":
        return raw
    return pcm16_to_wav_bytes(raw, sample_rate=24000)


def validate_wav(wav_path: Path) -> Tuple[bool, float]:
    try:
        with wave.open(str(wav_path), "rb") as wf:
            dur = wf.getnframes() / float(wf.getframerate())
            return (0.45 <= dur <= 14.0), dur
    except Exception:
        return False, 0.0


def extract_clean_v2_wavs(
    archive_path: Path,
    keep_ids: set[str],
    wavs_dir: Path,
) -> int:
    if not archive_path.exists():
        return 0
    extracted = 0
    with tarfile.open(archive_path, "r:gz") as tf:
        for member in tf.getmembers():
            base = os.path.basename(member.name)
            if not base.endswith(".wav") or base.startswith("._"):
                continue
            clip_id = base[:-4]
            if clip_id not in keep_ids:
                continue
            out_path = wavs_dir / base
            if not out_path.exists():
                out_path.write_bytes(tf.extractfile(member).read())
            extracted += 1
    return extracted


def package_clean_tar(dataset_root: Path, out_archive: Path, valid_ids: set[str]) -> None:
    """Create a clean tar.gz with exact metadata-matched WAVs and zero macOS ._ files."""
    with tarfile.open(out_archive, "w:gz") as tf:
        meta = dataset_root / "metadata.csv"
        tf.add(meta, arcname="nhiko_dataset/metadata.csv")
        wavs_dir = dataset_root / "wavs"
        for wav_file in sorted(wavs_dir.glob("*.wav")):
            if wav_file.name.startswith("._") or wav_file.stem not in valid_ids:
                continue
            tf.add(wav_file, arcname=f"nhiko_dataset/wavs/{wav_file.name}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build Nivel 2 conversational Piper dataset for Nhiko.")
    parser.add_argument("--v2-archive", type=Path, default=DEFAULT_V2_ARCHIVE)
    parser.add_argument("--v3-corpus", type=Path, default=DEFAULT_V3_CORPUS)
    parser.add_argument("--work-dir", type=Path, default=DEFAULT_WORK_DIR)
    parser.add_argument("--out-archive", type=Path, default=DEFAULT_OUT_ARCHIVE)
    parser.add_argument("--keep-all-v2", action="store_true", help="Keep formal v2 rows instead of filtering them.")
    parser.add_argument("--max-v2-words", type=int, default=20)
    parser.add_argument("--dry-run", action="store_true", help="Audit corpus balance and exit without synthesizing.")
    parser.add_argument("--synthesize", action="store_true", help="Synthesize missing v3 WAVs via TTS API.")
    parser.add_argument("--test-one", action="store_true", help="Synthesize only 1 sample clip to verify voice/API before full batch.")
    parser.add_argument("--provider", choices=("gemini", "custom"), default="gemini")
    parser.add_argument("--gemini-model", default="gemini-3.8-flash-tts")
    parser.add_argument("--voice-name", default="voice_phaeni8ms2tg", help="Google Labs/Gemini custom voice_... ID or prebuilt voice.")
    parser.add_argument("--voice-id", default="voice_phaeni8ms2tg", help="Custom voice ID for --provider custom.")
    parser.add_argument(
        "--style-prompt",
        default=(
            "Warm, natural, relaxed Castilian Spanish baritone speaking conversationally to a friend; "
            "clear consonant articulation, lively natural intonation, and clean sentence endings without vocal fry"
        ),
    )
    parser.add_argument("--delay-sec", type=float, default=0.35, help="Throttle between TTS requests.")
    parser.add_argument("--limit", type=int, default=0, help="Optional cap on new clips to synthesize (0 = all).")
    args = parser.parse_args()
    if args.test_one:
        args.synthesize = True
        args.limit = 1

    v2_all = load_v2_metadata(args.v2_archive)
    v2_kept = (
        v2_all
        if args.keep_all_v2
        else [(cid, txt) for cid, txt in v2_all if is_clean_conversational_v2(txt, args.max_v2_words)]
    )
    v3_rows = load_v3_corpus(args.v3_corpus)
    v3_pairs = [(cid, txt) for cid, _, txt in v3_rows]

    summarize_rows("v2 original (nhiko_dataset.tar.gz)", v2_all)
    summarize_rows("v2 filtered conversational", v2_kept)
    summarize_rows("v3 new colloquial corpus (nhiko_v3_corpus.csv)", v3_pairs)
    combined = v2_kept + v3_pairs
    summarize_rows("COMBINED Nivel 2 dataset (v2 filtered + v3)", combined)

    if args.dry_run or not args.synthesize:
        print("\n[dry-run] No audio synthesized. Run with --synthesize to generate WAVs and package tar.gz.")
        return 0

    wavs_dir = args.work_dir / "wavs"
    wavs_dir.mkdir(parents=True, exist_ok=True)

    keep_v2_ids = {cid for cid, _ in v2_kept}
    v2_extracted = extract_clean_v2_wavs(args.v2_archive, keep_v2_ids, wavs_dir)
    print(f"\nExtracted {v2_extracted} clean v2 WAVs into {wavs_dir}")

    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("NHIKO_TTS_API_KEY") or ""
    endpoint = os.environ.get("NHIKO_TTS_ENDPOINT") or ""
    if args.provider == "gemini" and not api_key:
        print("ERROR: Set GEMINI_API_KEY to synthesize with --provider gemini.", file=sys.stderr)
        return 1
    if args.provider == "custom" and not endpoint:
        print("ERROR: Set NHIKO_TTS_ENDPOINT (and NHIKO_TTS_API_KEY) for --provider custom.", file=sys.stderr)
        return 1

    synthesized = 0
    skipped_existing = 0
    failed = 0
    consecutive_429 = 0
    started_at = time.time()
    for idx, (clip_id, _cat, text) in enumerate(v3_rows, start=1):
        wav_path = wavs_dir / f"{clip_id}.wav"
        if wav_path.exists():
            ok, _ = validate_wav(wav_path)
            if ok:
                skipped_existing += 1
                continue
        if args.limit and (synthesized + failed) >= args.limit:
            break
        try:
            if args.provider == "gemini":
                wav_bytes = synthesize_gemini_tts(
                    text, api_key, args.gemini_model, args.voice_name, args.style_prompt
                )
            else:
                wav_bytes = synthesize_custom_tts(text, endpoint, api_key, args.voice_id)
            wav_path.write_bytes(wav_bytes)
            ok, dur = validate_wav(wav_path)
            if not ok:
                wav_path.unlink(missing_ok=True)
                failed += 1
                print(f"  [WARN] {clip_id}: invalid duration ({dur:.2f}s), skipped", flush=True)
            else:
                synthesized += 1
                consecutive_429 = 0
                if synthesized % 10 == 0 or synthesized <= 5:
                    elapsed = max(0.1, time.time() - started_at)
                    rate = synthesized / elapsed
                    remaining = max(0, len(v3_rows) - idx)
                    eta_min = (remaining / rate) / 60.0 if rate > 0 else 0.0
                    print(
                        f"  [{idx}/{len(v3_rows)}] {clip_id} OK ({dur:.2f}s) | new={synthesized} skip={skipped_existing} fail={failed} | ETA ~{eta_min:.1f}m",
                        flush=True,
                    )
        except (urllib.error.URLError, RuntimeError, KeyError) as exc:
            failed += 1
            msg = str(exc)
            print(f"  [ERR] {clip_id}: {msg}", flush=True)
            if "HTTP 401" in msg or "HTTP 403" in msg or "PERMISSION_DENIED" in msg:
                print("Aborting early on authentication/permission error.", file=sys.stderr, flush=True)
                break
            if "HTTP 429" in msg or "RESOURCE_EXHAUSTED" in msg:
                consecutive_429 += 1
                if consecutive_429 >= 2:
                    print(
                        "Daily quota likely reached (2 consecutive 429 after full backoff). Saving progress so you can resume later.",
                        file=sys.stderr,
                        flush=True,
                    )
                    break
        if args.delay_sec > 0:
            time.sleep(args.delay_sec)

    if args.test_one:
        sample_path = wavs_dir / f"{v3_rows[0][0]}.wav"
        print(f"\n[test-one] Done (synthesized={synthesized}, failed={failed}). Listen with:\n  afplay {sample_path}", flush=True)
        return 0 if synthesized > 0 else 1

    # Write metadata.csv containing ONLY rows with validated WAVs
    valid_rows: List[Tuple[str, str]] = []
    for clip_id, text in combined:
        wav_path = wavs_dir / f"{clip_id}.wav"
        if wav_path.exists():
            ok, _ = validate_wav(wav_path)
            if ok:
                valid_rows.append((clip_id, text))

    meta_path = args.work_dir / "metadata.csv"
    meta_path.write_text(
        "\n".join(f"{cid}|{txt}" for cid, txt in valid_rows) + "\n",
        encoding="utf-8",
    )
    print(
        f"\nWrote {len(valid_rows)} validated rows to {meta_path} (v3_new={synthesized}, v3_existing={skipped_existing}, failed={failed})",
        flush=True,
    )
    package_clean_tar(args.work_dir, args.out_archive, {cid for cid, _ in valid_rows})
    size_mb = args.out_archive.stat().st_size / (1024 * 1024)
    print(f"Packaged clean archive: {args.out_archive} ({size_mb:.1f} MB, 0 ._ AppleDouble files)", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

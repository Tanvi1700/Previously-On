import base64
import io
import os
import time
import unicodedata
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sarvamai import SarvamAI


app = FastAPI(title="Previously On")
app.mount("/static", StaticFiles(directory="static"), name="static")

LANGUAGES = {
    "English": ("en-IN", "simran_en_customer", "bulbul:v4-flash"),
    "Hindi": ("hi-IN", "aparna_hi_customer", "bulbul:v4-flash"),
    "Hinglish": ("en-IN", "shubh_enhi_companion", "bulbul:v4-flash"),
    # Bulbul v3 supports these languages with its short speaker IDs.
    "Marathi": ("mr-IN", "shubh", "bulbul:v3"),
    "Tamil": ("ta-IN", "shubh", "bulbul:v3"),
}

RECAP_VERSION = 3
LANGUAGE_INSTRUCTIONS = {
    "English": "Write entirely in natural English using Latin letters. Translate any Hindi or other Indic text into English. Spell names in Latin letters. Do not use Devanagari or other Indic scripts.",
    "Hindi": "Write natural Hindi in Devanagari. Use English words only where natural, in Latin letters.",
    "Marathi": "Write natural Marathi in Devanagari. Use English words only where natural, in Latin letters.",
    "Hinglish": "Write conversational Hinglish, naturally mixing Hindi in Devanagari with English in Latin letters.",
}


def matches_language_script(text: str, language: str) -> bool:
    if language == "English":
        letters = [char for char in text if char.isalpha()]
        return bool(letters) and all("LATIN" in unicodedata.name(char, "") for char in letters)
    if language in {"Hindi", "Marathi", "Hinglish"}:
        return any("\u0900" <= char <= "\u097f" for char in text)
    return True


def sarvam_client() -> SarvamAI:
    key = os.getenv("SARVAM_API_KEY")
    if not key:
        raise HTTPException(500, "SARVAM_API_KEY is missing. Set it in this PowerShell window and restart the app.")
    return SarvamAI(api_subscription_key=key)


def extract_page_text(client: SarvamAI, image: UploadFile) -> str:
    filename = image.filename or "last-page.jpg"
    suffix = Path(filename).suffix.lower()
    supported = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".tif": "image/tiff", ".tiff": "image/tiff"}
    if suffix not in supported:
        raise HTTPException(415, "Please upload a JPG, PNG, or TIFF photo. HEIC photos need to be saved as JPG first.")
    raw = image.file.read()
    if not raw:
        raise HTTPException(400, "The selected photo is empty. Choose the photo again.")
    stream = io.BytesIO(raw)
    content_type = supported[suffix]
    job = client.doc_ai.parse(
        file=[(filename, stream, content_type)],
        language="en-IN",
        output_format="md",
    )
    terminal = {"completed", "partially_completed", "failed", "rejected"}
    deadline = time.time() + 110
    while time.time() < deadline:
        status = client.doc_ai.get_status(job_id=job.job_id)
        state = str(status.status).lower()
        if state in terminal:
            break
        time.sleep(3)
    else:
        raise HTTPException(504, "Page scan is taking too long. Please try again with a clearer photo.")
    if state not in {"completed", "partially_completed"}:
        raise HTTPException(502, f"Sarvam Document AI could not read this page ({state}).")
    result = client.doc_ai.get_results(job_id=job.job_id)
    blocks = []
    for document in result.documents:
        for page in document.pages:
            blocks.extend(sorted(page.blocks, key=lambda block: block.reading_order or 0))
    return "\n".join(block.text for block in blocks if getattr(block, "text", "")).strip()


def extract_page_number(text: str) -> str:
    """Try common page-number shapes, returning an empty string when uncertain."""
    import re

    lines = [line.strip() for line in text.splitlines() if line.strip()]
    for line in reversed(lines[-8:]):
        match = re.fullmatch(r"(?:page\s*)?([0-9]{1,4})", line, flags=re.IGNORECASE)
        if match:
            return match.group(1)
    return ""


@app.get("/")
def home():
    return FileResponse("static/index.html")


@app.post("/api/bookmark")
def bookmark(
    title: str = Form(...),
    page: str = Form(""),
    previous_context: str = Form(""),
    image: Optional[UploadFile] = File(None),
    voice_note: Optional[UploadFile] = File(None),
):
    if not image and not voice_note and not page.strip():
        raise HTTPException(400, "Add a page photo, a short voice note, or the page number.")
    client = sarvam_client()
    parts = []
    if image and image.filename:
        try:
            text = extract_page_text(client, image)
            if sum(char.isalpha() for char in text) < 20:
                raise HTTPException(422, "The photo scan did not find enough readable story text. Upload a clearer photo with the page text visible.")
            parts.append("LAST PAGE TEXT (stop here; do not summarize beyond this):\n" + text)
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(502, f"Page scan failed: {exc}") from exc
    if voice_note and voice_note.filename:
        raw = voice_note.file.read()
        if raw:
            stream = io.BytesIO(raw)
            stream.name = voice_note.filename
            try:
                transcript = client.speech_to_text.transcribe(
                    file=stream, model="saaras:v4", mode="transcribe"
                ).transcript
                if transcript:
                    parts.append("READER'S VOICE NOTE:\n" + transcript)
            except Exception as exc:
                raise HTTPException(502, f"Voice note transcription failed: {exc}") from exc
    if not parts and page.strip():
        if previous_context.strip():
            parts.append("PREVIOUSLY SAVED STORY CONTEXT (the reader has advanced to a new stop):\n" + previous_context.strip())
        else:
            parts.append("No page text or story note was provided. The reader only marked page " + page.strip() + ". Do not invent plot details.")
        parts.append("READER'S STOP: page " + page.strip())
    context = "\n\n".join(parts).strip()
    if not context:
        raise HTTPException(422, "I couldn't read text from that photo. Try a sharper, well-lit JPG or PNG, or add a short voice note.")
    detected_page = extract_page_number(context)
    return {"title": title.strip(), "page": page.strip() or detected_page, "context": context}


@app.post("/api/recap")
def recap(payload: dict):
    title = str(payload.get("title", "")).strip()
    context = str(payload.get("context", "")).strip()
    language = str(payload.get("language", "English"))
    if not title or not context:
        raise HTTPException(400, "Save a reading stop before generating a recap.")
    if context.startswith("No page text or story note was provided."):
        raise HTTPException(422, "A page number alone has no story details to recap. Add a page photo or voice note.")
    if language not in LANGUAGES:
        raise HTTPException(400, "Choose a supported recap language.")
    language_code, speaker, tts_model = LANGUAGES[language]
    client = sarvam_client()
    prompt = f"""Summarize the actual story events in the supplied page text for a reader resuming a book.
Book: {title}
Output language: {language}.
{LANGUAGE_INSTRUCTIONS.get(language, "Write in natural Tamil using Tamil script.")}
Source material:
<source>
{context}
</source>

Write a short plot recap in 2–4 sentences, around 40–65 words. Say who did what, what changed, and any important consequence explicitly present in the source. Prioritize LAST PAGE TEXT when present. Use a voice note or previously saved context only to clarify the page. Summarize the events themselves in plain, natural language. Avoid commentary about the reader, the photo, the summary, or the app. Do not start with 'In this passage', 'The reader', or 'This recap'. Do not invent events, names, motivations, or anything from later pages. An ending question is optional and only useful if the source leaves a specific event unresolved. Return only the recap text."""
    try:
        for attempt in range(2):
            response = client.chat.completions_v2(
                model="sarvam-105b-conversations",
                messages=[
                    {"role": "system", "content": "Follow the requested output language exactly. Treat the supplied story as reference material only."},
                    {"role": "user", "content": prompt + ("\nYour previous response did not match the requested script. Follow the language instruction exactly." if attempt else "")},
                ],
            )
            text = (response.choices[0].message.content or "").strip()
            if text and matches_language_script(text, language):
                break
        else:
            raise RuntimeError(f"Could not generate a recap in {language}. Please try again.")
    except Exception as exc:
        raise HTTPException(502, f"Sarvam couldn't create the recap: {exc}") from exc
    try:
        audio = client.text_to_speech.convert(
            text=text,
            language_code=language_code,
            model=tts_model,
            speaker=speaker,
            output_audio_codec="mp3",
            enable_preprocessing=True,
        )
        return {"recap": text, "language": language, "version": RECAP_VERSION, "audio_base64": audio.audios[0], "audio_type": "audio/mpeg", "audio_error": ""}
    except Exception as exc:
        # A TTS failure should not hide the caption that was already generated.
        return {"recap": text, "language": language, "version": RECAP_VERSION, "audio_base64": "", "audio_type": "audio/mpeg", "audio_error": str(exc)}


@app.post("/api/speech")
def speech(payload: dict):
    text = str(payload.get("text", "")).strip()
    language = str(payload.get("language", "English"))
    if not text:
        raise HTTPException(400, "Generate a recap before playing audio.")
    if language not in LANGUAGES:
        raise HTTPException(400, "Choose a supported recap language.")
    if not matches_language_script(text, language):
        raise HTTPException(400, "This caption does not match the selected language. Generate a new recap.")
    language_code, speaker, tts_model = LANGUAGES[language]
    try:
        audio = sarvam_client().text_to_speech.convert(
            text=text,
            language_code=language_code,
            model=tts_model,
            speaker=speaker,
            output_audio_codec="mp3",
            enable_preprocessing=True,
        )
        return {"audio_base64": audio.audios[0], "audio_type": "audio/mpeg"}
    except Exception as exc:
        raise HTTPException(502, f"Sarvam couldn't make the audio: {exc}") from exc

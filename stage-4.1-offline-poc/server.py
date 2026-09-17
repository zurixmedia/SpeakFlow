import base64
import json
import threading
import time
import uuid
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from vosk import KaldiRecognizer, Model, SetLogLevel

ROOT = Path(__file__).parent
MODEL_PATH = ROOT / "vosk-model-small-en-us-0.15"
PORT = 8765

SetLogLevel(-1)
model = Model(str(MODEL_PATH))
recognition_sessions = {}
recognition_sessions_lock = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "http://localhost:8765")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "http://localhost:8765")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        if self.path not in ("/", "/index.html"):
            self.send_error(404)
            return
        page = (ROOT / "index.html").read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(page)))
        self.end_headers()
        self.wfile.write(page)

    def do_POST(self):
        if self.path not in ("/transcribe", "/transcribe-chunk"):
            self.send_error(404)
            return

        started = time.perf_counter()
        length = int(self.headers.get("Content-Length", "0"))
        audio = self.rfile.read(length)
        try:
            if self.path == "/transcribe-chunk":
                request = json.loads(audio.decode("utf-8"))
                session_id = request.get("sessionId")
                if not session_id:
                    session_id = str(uuid.uuid4())
                sample_rate = int(request.get("sampleRate", 44100))
                pcm = base64.b64decode(request.get("pcm16", ""))
                with recognition_sessions_lock:
                    recognizer = recognition_sessions.get(session_id)
                    if recognizer is None:
                        recognizer = KaldiRecognizer(model, sample_rate)
                        recognition_sessions[session_id] = recognizer
                    accepted = recognizer.AcceptWaveform(pcm)
                    result = json.loads(
                        recognizer.Result() if accepted else recognizer.PartialResult()
                    )
                    if request.get("final"):
                        result = json.loads(recognizer.FinalResult())
                        recognition_sessions.pop(session_id, None)
                self._send_json(200, {
                    "sessionId": session_id,
                    "text": result.get("text", ""),
                    "partial": result.get("partial", ""),
                    "final": bool(request.get("final")),
                    "accepted": accepted,
                    "processingSeconds": round(time.perf_counter() - started, 3),
                })
                return

            with wave.open(__import__("io").BytesIO(audio), "rb") as wav_file:
                if wav_file.getnchannels() != 1 or wav_file.getsampwidth() != 2:
                    raise ValueError("Expected mono 16-bit PCM audio")
                recognizer = KaldiRecognizer(model, wav_file.getframerate())
                while chunk := wav_file.readframes(4000):
                    recognizer.AcceptWaveform(chunk)
                result = json.loads(recognizer.FinalResult())
            self._send_json(200, {
                "text": result.get("text", ""),
                "processingSeconds": round(time.perf_counter() - started, 3),
                "audioBytes": len(audio),
            })
        except Exception as error:
            self._send_json(400, {"error": str(error)})

    def log_message(self, format_string, *args):
        print(format_string % args)


if __name__ == "__main__":
    if not MODEL_PATH.exists():
        raise SystemExit(f"Missing model directory: {MODEL_PATH}")
    server = ThreadingHTTPServer(("localhost", PORT), Handler)
    print(f"Offline Speech Test: http://localhost:{PORT}")
    print(f"Local model: {MODEL_PATH.name}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()

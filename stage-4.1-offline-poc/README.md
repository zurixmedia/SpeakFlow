# Stage 4.1 Offline Speech POC

This is isolated from SpeakFlow. It tests only microphone capture -> local Vosk model -> transcript.

## Run

From this directory, run:

```powershell
C:/Users/USER/AppData/Local/Python/pythoncore-3.14-64/python.exe server.py
```

Open `http://localhost:8765`, allow microphone access, record, and stop. The browser sends a WAV file only to the local server. Vosk loads `vosk-model-small-en-us-0.15` from this directory and performs transcription locally.

## Dependency

- Python package: `vosk`
- Model: Vosk small English model, approximately 40 MB compressed and approximately 65 MB extracted
- No SpeakFlow files are imported or modified.

## Measurement notes

The page reports audio duration, processing duration, and processing/audio realtime factor after every recording. Record short, 10-15 second, normal-speed, fast, and naturally punctuated samples and record transcript quality, browser responsiveness, and any errors here after manual testing.

The current implementation processes after recording stops, not incrementally. Once Python, Vosk, and the model are installed, inference does not require a remote speech service. The localhost page/server still must be running; that is local transport, not a cloud dependency.

# Camino Spanish tutor

Spoken Spanish lessons with a hands-free driving mode. 

- `ears.js`: opens the mic and recognizes speech on the device. On iPhone no audio is uploaded; in Chrome, the browser's own recognizer (Google) is used alongside it.
- `vosk.js`: speech engine, [vosk-browser](https://github.com/ccoreilly/vosk-browser) 0.0.8 (Apache 2.0).
- `model/`: Vosk small Spanish model 0.3 (Apache 2.0).
- `audio/`, `audio.js`: recorded phrases, made with Piper voices.
- `course.js`: the lessons. `app.js`: everything else.

# Consonance

An incremental game about bell polyrhythms. Plain HTML, CSS and JavaScript with no build step: open `index.html`.

- `core.js`: rules, economy and melodies (all in the public domain). `text.js`: all text. `scenes.js`: backgrounds. `game.js`: interface, drawing and sound
- `galaxy.js`: galaxy.click cloud saves (slot 0)
- `node tools/balance.js 0.5`: a bot plays the game and prints its pace. The number from 0 to 1 sets its average swing. `node tools/balance.js 0.3 20 trials` plays 20 drops and every trial

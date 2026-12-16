/* =========================================================
   EULCHENS KEKSNACHT – Weihnachts-Fangspiel
   Basis: Prototyp "Fangspiel" (touchmove, spawnItem, moveItem)
   ========================================================= */

const game = document.getElementById("game");
const player = document.getElementById("player");

// Anzeigen
const hud = document.getElementById("hud");
const scoreEl = document.getElementById("score");
const hearts = document.querySelectorAll(".heart");
const boosterEl = document.getElementById("booster");
const boosterFill = document.getElementById("booster-fill");
const toastEl = document.getElementById("toast");

// Screens
const startScreen = document.getElementById("start-screen");
const gameoverScreen = document.getElementById("gameover-screen");
const finalScoreEl = document.getElementById("final-score");
const highscoreEl = document.getElementById("highscore");
const goFigure = document.getElementById("go-figure");

/* ---------- Einstellungen ---------- */
const MAX_LIVES = 3;
const BOOSTER_TIME = 5000;   // Sternschnuppe: 5 Sekunden doppelte Punkte
const LEVEL_TIME = 12000;    // alle 12 Sekunden wird es schneller
const MAX_LEVEL = 9;

// Welche Objekte gibt es? (Punkte, Klasse für CSS)
const ITEM_TYPES = {
    lebkuchen: { points: 1 },
    kipferl:   { points: 3 },
    stern:     { points: 0 },   // Booster
    kohle:     { points: 0 }    // kostet ein Leben
};

/* ---------- Spielzustand ---------- */
let score = 0;
let lives = MAX_LIVES;
let level = 0;
let running = false;
let multiplier = 1;
let figure = "eule";

let spawnTimer = null;
let levelTimer = null;
let boosterTimer = null;
let boosterEnd = 0;
const itemIntervals = new Set();   // alle laufenden setInterval() der Items

/* =========================================================
   STEUERUNG – die Spielfigur folgt dem Finger
   ========================================================= */
let playerX = 0;

function movePlayerTo(clientX) {
    // Position relativ zum Spielfeld (wichtig, wenn das Spielfeld zentriert ist)
    const gameLeft = game.getBoundingClientRect().left;
    playerX = clientX - gameLeft;

    // Mittige Positionierung
    const maxX = game.offsetWidth - player.offsetWidth;
    let x = playerX - player.offsetWidth / 2;

    // Grenzen-Check
    if (x < 0) x = 0;
    if (x > maxX) x = maxX;

    // Aktualisiere Spieler-Position
    player.style.left = x + "px";
}

game.addEventListener("touchmove", (event) => {
    if (!running) return;
    event.preventDefault();
    movePlayerTo(event.touches[0].clientX);
}, { passive: false });

game.addEventListener("touchstart", (event) => {
    if (!running) return;
    movePlayerTo(event.touches[0].clientX);
}, { passive: true });

// Zusätzlich: Maus-Steuerung zum Testen am Computer
game.addEventListener("mousemove", (event) => {
    if (!running) return;
    movePlayerTo(event.clientX);
});

function centerPlayer() {
    player.style.left = (game.offsetWidth - player.offsetWidth) / 2 + "px";
}

/* =========================================================
   OBJEKTE ERZEUGEN
   ========================================================= */
function chooseItemType() {
    const r = Math.random();
    const coalChance = Math.min(0.16 + level * 0.03, 0.42);   // mehr Kohle bei höherem Level
    const goldChance = 0.08;
    const starChance = multiplier > 1 ? 0 : 0.045;             // kein zweiter Stern während Booster

    if (r < coalChance) return "kohle";
    if (r < coalChance + goldChance) return "kipferl";
    if (r < coalChance + goldChance + starChance) return "stern";
    return "lebkuchen";
}

function spawnItem() {
    if (!running) return;

    const type = chooseItemType();
    const item = document.createElement("div");
    item.classList.add("item", type);
    item.dataset.type = type;
    item.style.left = Math.random() * (game.offsetWidth - 50) + "px";
    item.style.top = "-50px";
    game.appendChild(item);
    moveItem(item);

    // Im Prototyp: setInterval(spawnItem, 1000).
    // Hier mit setTimeout, damit die Kekse mit steigendem Level immer öfter kommen.
    spawnTimer = setTimeout(spawnItem, getSpawnDelay());
}

function getSpawnDelay() {
    return Math.max(380, 1000 - level * 75);
}

function getFallSpeed() {
    // Pixel pro Schritt (alle 20 ms). Start wie im Prototyp mit 5.
    return 5 + level * 0.9;
}

/* =========================================================
   OBJEKTE BEWEGEN + FANGEN
   ========================================================= */
function moveItem(item) {
    let y = -50;
    const speed = getFallSpeed() * (0.9 + Math.random() * 0.25);

    const interval = setInterval(() => {
        if (!running) return;

        y += speed;
        item.style.top = y + "px";

        const itemRect = item.getBoundingClientRect();
        const p = player.getBoundingClientRect();

        // Trefferzone = Teller-Bereich der Figur (etwas kleiner als das Bild)
        const hit = {
            left: p.left + p.width * 0.16,
            right: p.right - p.width * 0.16,
            top: p.top + p.height * 0.3,
            bottom: p.bottom - p.height * 0.1
        };

        if (
            itemRect.left < hit.right &&
            itemRect.right > hit.left &&
            itemRect.top < hit.bottom &&
            itemRect.bottom > hit.top
        ) {
            // >>> GEFANGEN <<<
            removeItem(item, interval);
            caught(item.dataset.type, itemRect);
            return;
        }

        if (y > game.offsetHeight) {
            // >>> UNTEN HINAUSGEFALLEN <<< (kein Leben-Abzug, nur Kohle ist gefährlich)
            removeItem(item, interval);
        }
    }, 20);

    itemIntervals.add(interval);
}

function removeItem(item, interval) {
    clearInterval(interval);
    itemIntervals.delete(interval);
    item.remove();
}

/* Was passiert beim Fangen? */
function caught(type, rect) {
    const gameRect = game.getBoundingClientRect();
    const x = rect.left - gameRect.left + rect.width / 2;
    const y = rect.top - gameRect.top;

    if (type === "kohle") {
        loseLife();
        showPopup("-1 ♥", x, y, "bad");
        sparks(x, y, "#ff5a1a", 12);
        return;
    }

    if (type === "stern") {
        startBooster();
        showPopup("x2!", x, y, "star");
        sparks(x, y, "#fff6b0", 16);
        sound.star();
        return;
    }

    // Kekse: Punkte zählen
    const points = ITEM_TYPES[type].points * multiplier;
    addScore(points);
    showPopup("+" + points, x, y);
    sparks(x, y, type === "kipferl" ? "#ffcf4a" : "#ffffff", type === "kipferl" ? 14 : 8);
    retrigger(player, "catch");
    if (type === "kipferl") sound.gold(); else sound.catch();
}

function addScore(points) {
    score += points;
    scoreEl.textContent = score;
    retrigger(scoreEl, "bump");
}

function loseLife() {
    lives--;
    updateHearts(true);
    retrigger(player, "hurt");
    retrigger(game, "shake");
    retrigger(game, "flash");
    sound.coal();
    if (navigator.vibrate) navigator.vibrate(120);

    if (lives <= 0) endGame();
}

function updateHearts(animate) {
    hearts.forEach((heart, i) => {
        const full = i < lives;
        heart.src = full ? "img/ui-herz-voll.png" : "img/ui-herz-leer.png";
        if (animate && i === lives) retrigger(heart, "lost");
    });
}

/* =========================================================
   BOOSTER – Sternschnuppe = doppelte Punkte
   ========================================================= */
function startBooster() {
    multiplier = 2;
    boosterEnd = Date.now() + BOOSTER_TIME;
    boosterEl.classList.add("visible");
    player.classList.add("boosted");

    clearInterval(boosterTimer);
    boosterTimer = setInterval(() => {
        const left = boosterEnd - Date.now();
        boosterFill.style.width = Math.max(0, left / BOOSTER_TIME * 100) + "%";
        if (left <= 0) stopBooster();
    }, 50);
}

function stopBooster() {
    multiplier = 1;
    clearInterval(boosterTimer);
    boosterEl.classList.remove("visible");
    player.classList.remove("boosted");
}

/* =========================================================
   STEIGENDE SCHWIERIGKEIT
   ========================================================= */
function levelUp() {
    if (!running || level >= MAX_LEVEL) return;
    level++;
    showToast(level === MAX_LEVEL ? "Keks-Sturm!" : "Schneller!");
    sound.level();
}

/* =========================================================
   EFFEKTE
   ========================================================= */
// CSS-Animation neu starten (Klasse entfernen und wieder setzen)
function retrigger(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
}

function showPopup(text, x, y, extra) {
    const pop = document.createElement("div");
    pop.className = "popup" + (extra ? " " + extra : "");
    pop.textContent = text;
    pop.style.left = x + "px";
    pop.style.top = y + "px";
    game.appendChild(pop);
    setTimeout(() => pop.remove(), 800);
}

function sparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const s = document.createElement("div");
        s.className = "spark";
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const dist = 30 + Math.random() * 40;
        s.style.left = x + "px";
        s.style.top = y + 20 + "px";
        s.style.setProperty("--dx", Math.cos(angle) * dist + "px");
        s.style.setProperty("--dy", Math.sin(angle) * dist + "px");
        s.style.setProperty("--spark-color", color);
        game.appendChild(s);
        setTimeout(() => s.remove(), 600);
    }
}

function showToast(text) {
    toastEl.textContent = text;
    retrigger(toastEl, "show");
}

// Schneefall erzeugen
function createSnow() {
    const snow = document.getElementById("snow");
    for (let i = 0; i < 45; i++) {
        const flake = document.createElement("div");
        flake.className = "flake";
        const size = 2 + Math.random() * 4;
        flake.style.width = size + "px";
        flake.style.height = size + "px";
        flake.style.left = Math.random() * 100 + "%";
        flake.style.opacity = 0.4 + Math.random() * 0.5;
        flake.style.animationDuration = 7 + Math.random() * 8 + "s";
        flake.style.animationDelay = -Math.random() * 15 + "s";
        flake.style.setProperty("--sway", (Math.random() * 60 - 30) + "px");
        snow.appendChild(flake);
    }
}

/* =========================================================
   SOUND – Musik und Effekte mit der Web Audio API
   (keine Audiodateien nötig)
   ========================================================= */
let soundOn = loadSetting("keksnacht-sound", "on") === "on";

const sound = (() => {
    let ctx = null, master, musicGain, sfxGain, noiseBuffer;
    let musicTimer = null, nextNoteTime = 0, noteIndex = 0;

    const N = { C3: 130.81, F3: 174.61, G3: 196.0, C4: 261.63, D5: 587.33, E5: 659.25,
                F5: 698.46, G5: 783.99, C5: 523.25, C6: 1046.5, E6: 1318.5, G6: 1568, C7: 2093 };

    // "Jingle Bells" Refrain (Volkslied, gemeinfrei) – [Ton, Dauer in Schlägen]
    const melody = [
        ["E5",1],["E5",1],["E5",2], ["E5",1],["E5",1],["E5",2], ["E5",1],["G5",1],["C5",1.5],["D5",0.5], ["E5",4],
        ["F5",1],["F5",1],["F5",1.5],["F5",0.5], ["F5",1],["E5",1],["E5",1],["E5",0.5],["E5",0.5],
        ["E5",1],["D5",1],["D5",1],["E5",1], ["D5",2],["G5",2],
        ["E5",1],["E5",1],["E5",2], ["E5",1],["E5",1],["E5",2], ["E5",1],["G5",1],["C5",1.5],["D5",0.5], ["E5",4],
        ["F5",1],["F5",1],["F5",1.5],["F5",0.5], ["F5",1],["E5",1],["E5",1],["E5",0.5],["E5",0.5],
        ["G5",1],["G5",1],["F5",1],["D5",1], ["C5",4]
    ];
    const bassLine = ["C3","C3","C3","C3","F3","C3","G3","G3","C3","C3","C3","C3","F3","C3","G3","C3"];
    const BEAT = 0.3; // Sekunden pro Schlag

    function init() {
        if (ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = soundOn ? 1 : 0;
        master.connect(ctx.destination);
        musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
        sfxGain = ctx.createGain();   sfxGain.gain.value = 0.5;    sfxGain.connect(master);

        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }

    function resume() {
        init();
        if (ctx && ctx.state === "suspended") ctx.resume();
    }

    // Ein einzelner Ton mit Hüllkurve
    function tone(freq, start, dur, type, vol, out, freqEnd) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(g); g.connect(out);
        osc.start(start); osc.stop(start + dur + 0.05);
    }

    function noise(start, dur, vol, filterFreq, out) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = "bandpass"; f.frequency.value = filterFreq; f.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, start);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        src.connect(f); f.connect(g); g.connect(out);
        src.start(start); src.stop(start + dur + 0.02);
    }

    // Musik-Scheduler: plant Töne kurz im Voraus
    let beatInBar = 0, barIndex = 0, beatTime = 0;
    function scheduleMusic() {
        while (nextNoteTime < ctx.currentTime + 0.25) {
            const [note, beats] = melody[noteIndex];
            const dur = beats * BEAT;
            // Spieluhr-Klang: Grundton + leiser Oberton
            tone(N[note], nextNoteTime, Math.max(0.35, dur * 1.2), "triangle", 0.5, musicGain);
            tone(N[note] * 2, nextNoteTime, 0.25, "sine", 0.12, musicGain);

            // Bass + Schellen auf jedem Schlag innerhalb der Note
            for (let b = 0; b < beats; b += 0.5) {
                const t = nextNoteTime + b * BEAT;
                if (beatTime % 1 === 0) {
                    if (beatInBar % 2 === 0) tone(N[bassLine[barIndex % bassLine.length]], t, BEAT * 1.6, "sine", 0.45, musicGain);
                    noise(t, 0.08, 0.12, 7000, musicGain);   // Schlittenglöckchen
                    beatInBar++;
                    if (beatInBar === 4) { beatInBar = 0; barIndex++; }
                }
                beatTime += 0.5;
            }

            nextNoteTime += dur;
            noteIndex = (noteIndex + 1) % melody.length;
            if (noteIndex === 0) { barIndex = 0; beatInBar = 0; beatTime = 0; }
        }
    }

    return {
        unlock: resume,
        setOn(on) {
            resume();
            if (master) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
        },
        startMusic() {
            resume();
            if (!ctx || musicTimer) return;
            noteIndex = 0; barIndex = 0; beatInBar = 0; beatTime = 0;
            nextNoteTime = ctx.currentTime + 0.1;
            musicTimer = setInterval(scheduleMusic, 80);
        },
        stopMusic() {
            clearInterval(musicTimer);
            musicTimer = null;
        },
        catch() {
            if (!ctx) return; const t = ctx.currentTime;
            tone(880, t, 0.12, "square", 0.18, sfxGain, 1500);
        },
        gold() {
            if (!ctx) return; const t = ctx.currentTime;
            [N.C6, N.E6, N.G6, N.C7].forEach((f, i) => tone(f, t + i * 0.06, 0.25, "triangle", 0.35, sfxGain));
        },
        star() {
            if (!ctx) return; const t = ctx.currentTime;
            for (let i = 0; i < 8; i++) tone(900 + i * 180, t + i * 0.04, 0.3, "sine", 0.25, sfxGain);
            tone(400, t, 0.5, "triangle", 0.2, sfxGain, 1600);
        },
        coal() {
            if (!ctx) return; const t = ctx.currentTime;
            noise(t, 0.35, 0.9, 300, sfxGain);
            tone(160, t, 0.4, "sawtooth", 0.35, sfxGain, 50);
        },
        level() {
            if (!ctx) return; const t = ctx.currentTime;
            tone(N.G5, t, 0.15, "square", 0.15, sfxGain);
            tone(N.C6, t + 0.12, 0.25, "square", 0.15, sfxGain);
        },
        start() {
            if (!ctx) return; const t = ctx.currentTime;
            [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, t + i * 0.08, 0.2, "triangle", 0.35, sfxGain));
        },
        gameOver() {
            if (!ctx) return; const t = ctx.currentTime;
            [N.G5, N.E5, N.C5, N.C4].forEach((f, i) => tone(f, t + i * 0.22, 0.4, "triangle", 0.4, sfxGain));
        },
        suspend() { if (ctx && ctx.state === "running") ctx.suspend(); },
        resumeIfOn() { if (ctx && ctx.state === "suspended") ctx.resume(); }
    };
})();

// Ton-Buttons (im Startscreen und im Spiel)
const soundButtons = document.querySelectorAll(".sound-btn");
function updateSoundButtons() {
    soundButtons.forEach((btn) => {
        btn.querySelector("img").src = soundOn ? "img/ui-ton-an.png" : "img/ui-ton-aus.png";
        btn.setAttribute("aria-label", soundOn ? "Ton ausschalten" : "Ton einschalten");
    });
}
soundButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        soundOn = !soundOn;
        saveSetting("keksnacht-sound", soundOn ? "on" : "off");
        sound.setOn(soundOn);
        updateSoundButtons();
    });
});

// Wenn die App in den Hintergrund geht: Ton pausieren
document.addEventListener("visibilitychange", () => {
    if (document.hidden) sound.suspend(); else sound.resumeIfOn();
});

/* =========================================================
   SPEICHERN (Figur, Ton, Rekord)
   ========================================================= */
function loadSetting(key, fallback) {
    try { return localStorage.getItem(key) ?? fallback; } catch (e) { return fallback; }
}
function saveSetting(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* egal */ }
}

/* =========================================================
   FIGUR WÄHLEN
   ========================================================= */
const figureButtons = document.querySelectorAll(".figure");
function selectFigure(name) {
    figure = name;
    figureButtons.forEach((b) => b.classList.toggle("selected", b.dataset.figure === name));
    player.style.backgroundImage = `url("img/figur-${name}.png")`;
    goFigure.src = `img/figur-${name}.png`;
    saveSetting("keksnacht-figur", name);
}
figureButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        selectFigure(btn.dataset.figure);
        sound.unlock();
        sound.catch();
    });
});

/* =========================================================
   SPIELABLAUF: Start – Spiel – Game Over
   ========================================================= */
function startGame() {
    // Zurücksetzen
    score = 0;
    lives = MAX_LIVES;
    level = 0;
    multiplier = 1;
    scoreEl.textContent = "0";
    updateHearts(false);
    stopBooster();
    clearAllItems();

    startScreen.classList.remove("visible");
    gameoverScreen.classList.remove("visible");
    hud.classList.add("visible");
    player.classList.add("visible");
    player.classList.remove("hurt", "catch");
    centerPlayer();

    running = true;
    sound.start();
    sound.startMusic();
    showToast("Fang die Kekse!");

    spawnTimer = setTimeout(spawnItem, 700);
    levelTimer = setInterval(levelUp, LEVEL_TIME);
}

function endGame() {
    running = false;
    clearTimeout(spawnTimer);
    clearInterval(levelTimer);
    stopBooster();
    sound.stopMusic();
    sound.gameOver();

    // Rekord prüfen
    const best = parseInt(loadSetting("keksnacht-rekord", "0"), 10) || 0;
    const isNew = score > best;
    if (isNew) saveSetting("keksnacht-rekord", String(score));

    setTimeout(() => {
        clearAllItems();
        hud.classList.remove("visible");
        player.classList.remove("visible");
        finalScoreEl.textContent = score;
        highscoreEl.textContent = isNew && score > 0 ? "Neuer Rekord!" : "Rekord: " + Math.max(best, score);
        highscoreEl.classList.toggle("new", isNew && score > 0);
        gameoverScreen.classList.add("visible");
    }, 900);
}

function clearAllItems() {
    itemIntervals.forEach((id) => clearInterval(id));
    itemIntervals.clear();
    game.querySelectorAll(".item, .popup, .spark").forEach((el) => el.remove());
}

function showStart() {
    gameoverScreen.classList.remove("visible");
    startScreen.classList.add("visible");
}

document.getElementById("start-btn").addEventListener("click", startGame);
document.getElementById("restart-btn").addEventListener("click", startGame);
document.getElementById("menu-btn").addEventListener("click", showStart);

/* ---------- Los! ---------- */
createSnow();
selectFigure(loadSetting("keksnacht-figur", "eule"));
updateSoundButtons();

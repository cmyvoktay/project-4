const {
    ACHIEVEMENTS,
    MAX_SCORE,
    OBJECTS,
    achievementToUnlock,
    advanceGame,
    createGameState,
    difficultyForTime,
    movePlayer,
    resizeGame
} = window.ServerCatcherEngine;

const canvas = document.querySelector('#game-canvas');
const context = canvas.getContext('2d');
const field = canvas.parentElement;
const elements = {
    score: document.querySelector('#score'),
    lives: document.querySelector('#lives'),
    time: document.querySelector('#survival-time'),
    difficulty: document.querySelector('#difficulty'),
    highScore: document.querySelector('#high-score'),
    startOverlay: document.querySelector('#start-overlay'),
    pauseOverlay: document.querySelector('#pause-overlay'),
    rewardOverlay: document.querySelector('#reward-overlay'),
    gameoverOverlay: document.querySelector('#gameover-overlay'),
    startButton: document.querySelector('#start-button'),
    pauseButton: document.querySelector('#pause-button'),
    resumeButton: document.querySelector('#resume-button'),
    soundButton: document.querySelector('#sound-button'),
    lootChest: document.querySelector('#loot-chest'),
    lootCard: document.querySelector('#loot-card'),
    lootTitle: document.querySelector('#loot-title'),
    lootDetail: document.querySelector('#loot-detail'),
    rewardPrompt: document.querySelector('#reward-prompt'),
    rewardKicker: document.querySelector('#reward-kicker'),
    rewardContinue: document.querySelector('#reward-continue'),
    powerups: document.querySelector('#powerup-status'),
    finalScore: document.querySelector('#final-score'),
    finalTime: document.querySelector('#final-time'),
    finalBest: document.querySelector('#final-best'),
    finalUnlocks: document.querySelector('#final-unlocks'),
    gameoverKicker: document.querySelector('#gameover-kicker'),
    gameoverTitle: document.querySelector('#gameover-title'),
    congratulationsTitle: document.querySelector('#congratulations-title'),
    completionMessage: document.querySelector('#completion-message'),
    gameoverPanel: document.querySelector('.gameover-panel'),
    playAgain: document.querySelector('#play-again'),
    viewAchievements: document.querySelector('#view-achievements'),
    archiveToggle: document.querySelector('#archive-toggle'),
    archive: document.querySelector('#achievement-archive'),
    archiveGrid: document.querySelector('#archive-grid'),
    archiveCount: document.querySelector('#archive-count'),
    notice: document.querySelector('#game-notice')
};
const STORAGE_KEY = 'server-catcher-v1';
const heldKeys = new Set();
const particles = [];
let state;
let mode = 'ready';
let lastFrame = 0;
let width = 0;
let height = 0;
let pixelRatio = 1;
let highScore = 0;
let unlocked = new Set();
let activeAchievement = null;
let chestOpened = false;
let soundEnabled = false;
let audioContext = null;
let lastNotice = '';
let hudClock = 0;
let animationScheduled = false;

function showNotice(message) {
    elements.notice.textContent = message;
    elements.notice.hidden = false;
    lastNotice = message;
}

function loadProgress() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        highScore = Number.isFinite(saved.highScore) && saved.highScore >= 0
            ? Math.min(MAX_SCORE, saved.highScore)
            : 0;
    } catch (error) {
        showNotice('Saved progress could not be read. You can still play, but progress may not persist.');
        highScore = 0;
    }
    unlocked = new Set();
    saveProgress();
}

function saveProgress() {
    try {
        highScore = Math.min(MAX_SCORE, highScore);
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ highScore }));
        if (lastNotice.includes('progress may not persist')) {
            elements.notice.hidden = true;
            lastNotice = '';
        }
    } catch (error) {
        showNotice('Progress could not be saved in this browser. You can keep playing this run.');
    }
}

function formatTime(seconds) {
    const wholeSeconds = Math.floor(seconds);
    return `${String(Math.floor(wholeSeconds / 60)).padStart(2, '0')}:${String(wholeSeconds % 60).padStart(2, '0')}`;
}

function renderArchive() {
    elements.archiveGrid.replaceChildren();
    const earned = ACHIEVEMENTS.filter((achievement) => unlocked.has(achievement.id));
    elements.archiveCount.textContent = `${earned.length} / ${ACHIEVEMENTS.length} UNLOCKED`;

    ACHIEVEMENTS.forEach((achievement) => {
        const card = document.createElement('article');
        card.className = `archive-card${unlocked.has(achievement.id) ? ' is-unlocked' : ''}`;
        const threshold = document.createElement('span');
        threshold.textContent = `${String(achievement.score).padStart(4, '0')} POINTS`;
        const title = document.createElement('h3');
        title.textContent = unlocked.has(achievement.id) ? achievement.title : 'LOCKED ENTRY';
        const detail = document.createElement('p');
        detail.textContent = unlocked.has(achievement.id) ? achievement.detail : 'Keep the database alive to recover this data.';
        card.append(threshold, title, detail);
        elements.archiveGrid.append(card);
    });
}

function updateHud() {
    if (!state) return;
    elements.score.textContent = String(state.score).padStart(4, '0');
    elements.time.textContent = formatTime(state.elapsed);
    const difficulty = difficultyForTime(state.elapsed);
    elements.difficulty.innerHTML = `${String(difficulty.level).padStart(2, '0')} <small>${difficulty.label}</small>`;
    elements.highScore.textContent = String(highScore).padStart(4, '0');
    Array.from(elements.lives.children).forEach((heart, index) => {
        heart.classList.toggle('is-lost', index >= state.lives);
    });
    elements.lives.setAttribute('aria-label', `${state.lives} ${state.lives === 1 ? 'life' : 'lives'}`);

    const activePowers = [];
    if (state.magnetTime > 0) activePowers.push(`<span class="powerup-chip">⌁ <b>MAGNET</b> ${Math.ceil(state.magnetTime)}s</span>`);
    if (state.shieldTime > 0) activePowers.push(`<span class="powerup-chip">⬡ <b>SHIELD</b> ${Math.ceil(state.shieldTime)}s</span>`);
    if (state.doubleTime > 0) activePowers.push(`<span class="powerup-chip">×2 <b>DOUBLE POINTS</b> ${Math.ceil(state.doubleTime)}s</span>`);
    elements.powerups.innerHTML = activePowers.length
        ? activePowers.join('')
        : '<span class="powerup-empty">CATCH A POWER-UP TO ACTIVATE IT</span>';
    elements.pauseButton.disabled = mode !== 'playing' && mode !== 'paused';
    elements.pauseButton.setAttribute('aria-label', mode === 'paused' ? 'Resume game' : 'Pause game');
    elements.pauseButton.title = mode === 'paused' ? 'Resume game' : 'Pause game';
    elements.pauseButton.querySelector('span').textContent = mode === 'paused' ? 'RESUME' : 'PAUSE';
}

function setCanvasSize() {
    const rect = field.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    if (state) resizeGame(state, width, height);
}

function startGame() {
    state = createGameState(width, height);
    mode = 'playing';
    particles.length = 0;
    lastFrame = 0;
    unlocked = new Set();
    renderArchive();
    activeAchievement = null;
    chestOpened = false;
    heldKeys.clear();
    elements.startOverlay.hidden = true;
    elements.pauseOverlay.hidden = true;
    elements.rewardOverlay.hidden = true;
    elements.gameoverOverlay.hidden = true;
    elements.lootChest.classList.remove('is-opening');
    elements.lootCard.hidden = true;
    elements.lootTitle.textContent = '';
    elements.lootDetail.textContent = '';
    elements.rewardContinue.hidden = true;
    elements.finalUnlocks.replaceChildren();
    elements.gameoverPanel.classList.remove('is-complete');
    elements.gameoverKicker.textContent = 'CONNECTION LOST / SESSION COMPLETE';
    elements.gameoverTitle.hidden = false;
    elements.congratulationsTitle.hidden = true;
    elements.completionMessage.hidden = true;
    elements.startButton.innerHTML = 'START CATCHING <span>→</span>';
    elements.pauseButton.disabled = false;
    updateHud();
    scheduleFrame();
    playTone(440, 0.08);
}

function setMode(nextMode) {
    mode = nextMode;
    elements.pauseOverlay.hidden = nextMode !== 'paused';
    updateHud();
}

function togglePause() {
    if (mode === 'playing') {
        setMode('paused');
    } else if (mode === 'paused') {
        setMode('playing');
    }
}

function getUnclaimedAchievement() {
    return achievementToUnlock(state.score, unlocked);
}

function showReward(achievement) {
    activeAchievement = achievement;
    chestOpened = false;
    unlocked.add(achievement.id);
    renderArchive();
    elements.rewardKicker.textContent = `PERSONAL ARCHIVE / ${achievement.score} POINTS`;
    elements.rewardPrompt.textContent = 'A recovered data chest is ready to open.';
    elements.lootCard.hidden = true;
    elements.rewardContinue.hidden = true;
    elements.lootChest.classList.remove('is-opening');
    elements.rewardOverlay.hidden = false;
    mode = 'reward';
    updateHud();
    addBurst(width / 2, height / 2, '#c69aff', 42);
    window.setTimeout(() => {
        if (mode === 'reward' && activeAchievement === achievement) openChest();
    }, 650);
}

function openChest() {
    if (mode !== 'reward' || chestOpened || !activeAchievement) return;
    chestOpened = true;
    elements.lootChest.classList.add('is-opening');
    window.setTimeout(() => {
        if (mode !== 'reward' || !activeAchievement) return;
        elements.lootTitle.textContent = activeAchievement.title;
        elements.lootDetail.textContent = activeAchievement.detail;
        elements.lootCard.hidden = false;
        elements.rewardPrompt.textContent = 'Achievement recovered. Your run is ready when you are.';
        elements.rewardContinue.hidden = false;
        playTone(720, 0.16);
    }, 430);
}

function continueAfterReward() {
    elements.rewardOverlay.hidden = true;
    activeAchievement = null;
    chestOpened = false;
    if (state.over) {
        showGameOver();
    } else {
        setMode('playing');
    }
}

function showGameOver() {
    mode = 'gameover';
    particles.length = 0;
    elements.pauseOverlay.hidden = true;
    elements.rewardOverlay.hidden = true;
    const reachedScoreLimit = state.score >= MAX_SCORE;
    elements.finalScore.textContent = reachedScoreLimit
        ? `${MAX_SCORE} / ${MAX_SCORE}`
        : String(state.score);
    elements.finalTime.textContent = formatTime(state.elapsed);
    elements.finalBest.textContent = String(highScore);
    const earned = ACHIEVEMENTS.filter((achievement) => unlocked.has(achievement.id));
    const completed = reachedScoreLimit || earned.length === ACHIEVEMENTS.length;
    elements.gameoverPanel.classList.toggle('is-complete', completed);
    elements.gameoverKicker.textContent = reachedScoreLimit
        ? 'TARGET SCORE REACHED / SESSION COMPLETE'
        : completed
            ? 'ACHIEVEMENT ARCHIVE COMPLETE / SESSION COMPLETE'
            : 'CONNECTION LOST / SESSION COMPLETE';
    elements.gameoverTitle.hidden = completed;
    elements.congratulationsTitle.hidden = !completed;
    elements.completionMessage.hidden = !completed;
    elements.finalUnlocks.replaceChildren();
    if (!earned.length) {
        const empty = document.createElement('span');
        empty.className = 'final-empty';
        empty.textContent = 'No archive entries recovered this run yet.';
        elements.finalUnlocks.append(empty);
    } else {
        earned.forEach((achievement) => {
            const chip = document.createElement('span');
            chip.className = 'final-unlock-chip';
            chip.textContent = achievement.title;
            elements.finalUnlocks.append(chip);
        });
    }
    elements.gameoverOverlay.hidden = false;
    updateHud();
    elements.playAgain.focus();
}

function handleEvents(events) {
    events.forEach((event) => {
        if (event.type === 'score') {
            if (state.score > highScore) {
                highScore = state.score;
                saveProgress();
            }
            addBurst(state.player.x, state.player.y, OBJECTS[event.object].color, 9);
            playTone(540 + Math.min(300, event.points * 8), 0.07);
            updateHud();
        } else if (event.type === 'powerup') {
            addBurst(state.player.x, state.player.y, OBJECTS[event.power === 'doublePoints' ? 'doublePoints' : event.power].color, 23);
            playTone(680, 0.12);
            updateHud();
        } else if (event.type === 'life-lost') {
            addBurst(state.player.x, state.player.y, '#ff537d', 20);
            playTone(150, 0.18);
            updateHud();
        } else if (event.type === 'shield-block') {
            addBurst(state.player.x, state.player.y, '#62d8ff', 22);
            playTone(780, 0.1);
        }
    });

    if (mode === 'playing') {
        if (state.over) {
            showGameOver();
        } else {
            const achievement = getUnclaimedAchievement();
            if (achievement) showReward(achievement);
        }
    }
}

function handleKeyboard(event) {
    const key = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', ' ', 'a', 'd'].includes(key)) event.preventDefault();
    if (key === 'escape' && (mode === 'playing' || mode === 'paused')) togglePause();
    if (key === 'arrowleft' || key === 'arrowright' || key === 'a' || key === 'd') heldKeys.add(key);
    if (key === ' ' && mode === 'playing') togglePause();
    if (key === 'enter' && mode === 'ready') startGame();
}

function handleKeyUp(event) {
    heldKeys.delete(event.key.toLowerCase());
}

function moveFromPointer(event) {
    if (mode !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    movePlayer(state, event.clientX - rect.left);
}

function moveByControl(direction) {
    if (mode !== 'playing') return;
    movePlayer(state, state.player.x + direction * width * 0.2);
}

function update(deltaSeconds) {
    if (mode !== 'playing') return;
    let direction = 0;
    if (heldKeys.has('arrowleft') || heldKeys.has('a')) direction -= 1;
    if (heldKeys.has('arrowright') || heldKeys.has('d')) direction += 1;
    if (direction) movePlayer(state, state.player.x + direction * 360 * deltaSeconds);
    handleEvents(advanceGame(state, deltaSeconds));
    hudClock += deltaSeconds;
    if (hudClock >= 0.1) {
        hudClock %= 0.1;
        updateHud();
    }
}

function frame(timestamp) {
    animationScheduled = false;
    const delta = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.05) : 0;
    lastFrame = timestamp;
    update(delta);
    render(delta);
    if (mode !== 'gameover') scheduleFrame();
}

function scheduleFrame() {
    if (animationScheduled || mode === 'gameover') return;
    animationScheduled = true;
    requestAnimationFrame(frame);
}

function render(delta) {
    if (!context) return;
    context.clearRect(0, 0, width, height);
    drawBackground();
    if (state) {
        state.objects.forEach(drawObject);
        if (mode !== 'ready') drawBasket(state.player);
    } else {
        drawBasket({ x: width / 2, y: height - 74, width: 118, height: 48 });
    }
    updateParticles(delta);
}

function drawBackground() {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#0c1025');
    gradient.addColorStop(0.52, '#091225');
    gradient.addColorStop(1, '#07151f');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);

    const glow = context.createRadialGradient(width * 0.5, height * 0.62, 15, width * 0.5, height * 0.62, height * 0.76);
    glow.addColorStop(0, 'rgba(77, 78, 177, .19)');
    glow.addColorStop(0.62, 'rgba(25, 115, 145, .06)');
    glow.addColorStop(1, 'rgba(4, 8, 20, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);

    context.save();
    context.strokeStyle = 'rgba(104, 151, 221, .07)';
    context.lineWidth = 1;
    const gridSize = 42;
    for (let x = (width % gridSize) / 2; x < width; x += gridSize) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, height);
        context.stroke();
    }
    for (let y = 16; y < height; y += gridSize) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width, y);
        context.stroke();
    }
    context.strokeStyle = 'rgba(80, 196, 226, .12)';
    for (let lane = 0; lane < 5; lane += 1) {
        const x = width * (0.08 + lane * 0.21);
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, height * 0.57);
        context.stroke();
        context.fillStyle = 'rgba(104, 225, 238, .28)';
        context.fillRect(x - 1, height * (0.12 + (lane % 3) * 0.13), 2, 2);
    }

    for (let index = 0; index < 38; index += 1) {
        const x = ((index * 97 + 31) % 997) / 997 * width;
        const y = ((index * 67 + 13) % 991) / 991 * height;
        const pulse = 0.28 + ((index * 17) % 55) / 100;
        context.fillStyle = index % 4 === 0
            ? `rgba(115, 229, 245, ${pulse})`
            : `rgba(173, 151, 255, ${pulse * 0.7})`;
        context.fillRect(x, y, index % 5 === 0 ? 2 : 1, index % 5 === 0 ? 2 : 1);
    }
    context.restore();

    const floor = context.createLinearGradient(0, height - 95, 0, height);
    floor.addColorStop(0, 'rgba(32, 90, 114, 0)');
    floor.addColorStop(1, 'rgba(29, 100, 133, .2)');
    context.fillStyle = floor;
    context.fillRect(0, height - 95, width, 95);
}

function drawObject(object) {
    const definition = OBJECTS[object.type];
    const pulse = 1 + Math.sin(object.phase) * 0.045;
    context.save();
    context.translate(object.x, object.y);
    context.rotate(Math.sin(object.rotation) * 0.12);
    context.scale(pulse, pulse);
    context.shadowColor = definition.color;
    context.shadowBlur = object.kind === 'power' ? 23 : 15;
    const fill = context.createLinearGradient(-object.radius, -object.radius, object.radius, object.radius);
    fill.addColorStop(0, `${definition.color}55`);
    fill.addColorStop(1, 'rgba(10, 17, 38, .94)');
    context.fillStyle = fill;
    context.strokeStyle = `${definition.color}d9`;
    context.lineWidth = object.kind === 'power' ? 2 : 1.4;
    roundedRect(context, -object.radius, -object.radius, object.radius * 2, object.radius * 2, object.kind === 'bad' ? 9 : 11);
    context.fill();
    context.stroke();
    context.shadowBlur = 0;
    context.fillStyle = definition.color;
    context.font = `700 ${object.type === 'doublePoints' ? 15 : 19}px "Segoe UI Symbol", "Segoe UI Emoji", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(definition.icon, 0, 0);
    const labelFont = '700 11px ui-monospace, "SFMono-Regular", Consolas, monospace';
    context.font = labelFont;
    const labelWidth = Math.ceil(context.measureText(definition.label).width) + 14;
    const labelHeight = 20;
    const labelY = object.radius + 5;
    context.fillStyle = 'rgba(5, 10, 23, .96)';
    context.strokeStyle = `${definition.color}d9`;
    context.lineWidth = 1;
    context.shadowColor = definition.color;
    context.shadowBlur = 7;
    roundedRect(context, -labelWidth / 2, labelY, labelWidth, labelHeight, 5);
    context.fill();
    context.stroke();
    context.shadowBlur = 0;
    context.fillStyle = '#f2f6ff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(definition.label, 0, labelY + labelHeight / 2);
    context.restore();
}

function drawBasket(player) {
    const x = player.x;
    const y = player.y;
    const left = x - player.width / 2;
    context.save();
    context.shadowColor = state && state.shieldTime > 0 ? '#62d8ff' : '#55c9ff';
    context.shadowBlur = state && state.shieldTime > 0 ? 28 : 17;
    context.fillStyle = 'rgba(70, 193, 230, .16)';
    context.beginPath();
    context.ellipse(x, y + player.height + 5, player.width * 0.47, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;

    const body = context.createLinearGradient(left, y, left + player.width, y + player.height);
    body.addColorStop(0, '#344e83');
    body.addColorStop(0.45, '#172b50');
    body.addColorStop(1, '#144a61');
    context.beginPath();
    context.moveTo(left + 8, y + 7);
    context.lineTo(left + player.width - 8, y + 7);
    context.lineTo(left + player.width - 16, y + player.height);
    context.lineTo(left + 16, y + player.height);
    context.closePath();
    context.fillStyle = body;
    context.fill();
    context.strokeStyle = 'rgba(130, 225, 255, .82)';
    context.lineWidth = 1.2;
    context.stroke();

    const top = context.createLinearGradient(left, y, left, y + 13);
    top.addColorStop(0, '#91f4ff');
    top.addColorStop(0.35, '#4e9fdb');
    top.addColorStop(1, '#263c71');
    context.fillStyle = top;
    roundedRect(context, left + 2, y, player.width - 4, 14, 5);
    context.fill();
    context.strokeStyle = 'rgba(197, 250, 255, .76)';
    context.stroke();

    context.fillStyle = 'rgba(140, 212, 245, .3)';
    context.fillRect(left + 13, y + 22, player.width - 26, 2);
    context.fillRect(left + 18, y + 29, player.width - 36, 1);
    context.fillStyle = '#b7fbff';
    context.font = '700 10px ui-monospace, monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('DATABASE', x, y + 19);
    context.fillStyle = '#64f5d2';
    context.shadowColor = '#64f5d2';
    context.shadowBlur = 8;
    context.beginPath();
    context.arc(left + 15, y + 39, 2, 0, Math.PI * 2);
    context.arc(left + player.width - 15, y + 39, 2, 0, Math.PI * 2);
    context.fill();
    context.restore();

    if (state && state.shieldTime > 0) {
        context.save();
        context.strokeStyle = `rgba(101, 218, 255, ${0.38 + Math.sin(performance.now() / 170) * 0.12})`;
        context.lineWidth = 2;
        context.beginPath();
        context.ellipse(x, y + 20, player.width * 0.66, 42, 0, Math.PI, Math.PI * 2);
        context.stroke();
        context.restore();
    }
}

function roundedRect(ctx, x, y, rectWidth, rectHeight, radius) {
    const r = Math.min(radius, rectWidth / 2, rectHeight / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rectWidth, y, x + rectWidth, y + rectHeight, r);
    ctx.arcTo(x + rectWidth, y + rectHeight, x, y + rectHeight, r);
    ctx.arcTo(x, y + rectHeight, x, y, r);
    ctx.arcTo(x, y, x + rectWidth, y, r);
    ctx.closePath();
}

function addBurst(x, y, color, count) {
    for (let index = 0; index < count; index += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 28 + Math.random() * 130;
        particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 20,
            life: 0.4 + Math.random() * 0.55,
            maxLife: 0.4 + Math.random() * 0.55,
            color,
            size: 1.3 + Math.random() * 2.4
        });
    }
}

function updateParticles(delta) {
    for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index];
        particle.life -= delta;
        if (particle.life <= 0) {
            particles.splice(index, 1);
            continue;
        }
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vy += 36 * delta;
        context.globalAlpha = Math.min(1, particle.life / particle.maxLife);
        context.fillStyle = particle.color;
        context.shadowColor = particle.color;
        context.shadowBlur = 9;
        context.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    context.globalAlpha = 1;
    context.shadowBlur = 0;
}

function playTone(frequency, duration) {
    if (!soundEnabled) return;
    try {
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextConstructor) return;
        audioContext = audioContext || new AudioContextConstructor();
        if (audioContext.state === 'suspended') audioContext.resume();
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.035, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
        showNotice('Audio is unavailable in this browser. The game remains fully playable.');
    }
}

elements.startButton.addEventListener('click', startGame);
elements.playAgain.addEventListener('click', startGame);
elements.pauseButton.addEventListener('click', togglePause);
elements.resumeButton.addEventListener('click', togglePause);
elements.soundButton.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    elements.soundButton.setAttribute('aria-pressed', String(soundEnabled));
    elements.soundButton.setAttribute('aria-label', soundEnabled ? 'Turn sound off' : 'Turn sound on');
    elements.soundButton.title = soundEnabled ? 'Turn sound off' : 'Turn sound on';
    elements.soundButton.querySelector('span').textContent = soundEnabled ? 'SOUND ON' : 'SOUND OFF';
    if (soundEnabled) playTone(520, 0.08);
});
elements.lootChest.addEventListener('click', openChest);
elements.rewardContinue.addEventListener('click', continueAfterReward);
elements.archiveToggle.addEventListener('click', () => {
    const expanded = elements.archiveToggle.getAttribute('aria-expanded') === 'true';
    elements.archiveToggle.setAttribute('aria-expanded', String(!expanded));
    elements.archive.hidden = expanded;
    elements.archiveToggle.querySelector('span').textContent = expanded ? '＋' : '−';
    if (!expanded) renderArchive();
});
elements.viewAchievements.addEventListener('click', () => {
    elements.gameoverOverlay.hidden = true;
    elements.startOverlay.hidden = false;
    elements.startButton.innerHTML = 'PLAY AGAIN <span>↻</span>';
    elements.archive.hidden = false;
    elements.archiveToggle.setAttribute('aria-expanded', 'true');
    elements.archiveToggle.querySelector('span').textContent = '−';
    renderArchive();
    elements.archive.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
document.querySelectorAll('[data-move]').forEach((button) => {
    button.addEventListener('click', () => moveByControl(Number(button.dataset.move)));
});
canvas.addEventListener('pointermove', moveFromPointer);
canvas.addEventListener('pointerdown', (event) => {
    if (mode === 'playing') {
        canvas.setPointerCapture(event.pointerId);
        moveFromPointer(event);
    }
});
document.addEventListener('keydown', handleKeyboard);
document.addEventListener('keyup', handleKeyUp);
window.addEventListener('blur', () => {
    heldKeys.clear();
    if (mode === 'playing') setMode('paused');
});

loadProgress();
renderArchive();
elements.highScore.textContent = String(highScore).padStart(4, '0');
elements.pauseButton.disabled = true;
setCanvasSize();
if ('ResizeObserver' in window) {
    new ResizeObserver(setCanvasSize).observe(field);
} else {
    window.addEventListener('resize', setCanvasSize);
}
scheduleFrame();

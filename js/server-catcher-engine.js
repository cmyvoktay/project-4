(function () {
const MAX_SCORE = 1000;
const ACHIEVEMENTS = [
    { id: 'profile', score: 200, title: 'Ogtay Jamiyev', detail: 'Student at ADA University · Information Technologies, 2nd Year' },
    { id: 'dim', score: 450, title: 'DİM Achievement', detail: '670/700' },
    { id: 'eapp', score: 700, title: 'EAPP', detail: 'Successfully Completed EAPP' },
    { id: 'interests', score: 950, title: 'My Interests', detail: 'UFC, Movies, Video Games, Football, Chess' }
];

const OBJECTS = {
    userData: { label: 'USER DATA', icon: '▦', kind: 'good', points: 10, color: '#62e6bd' },
    backup: { label: 'BACKUP', icon: '⟳', kind: 'good', points: 15, color: '#69dff0' },
    encryptionKey: { label: 'ENCRYPTION KEY', icon: '⚿', kind: 'good', points: 20, color: '#ae9aff' },
    firewall: { label: 'FIREWALL', icon: '⬡', kind: 'good', points: 25, color: '#72aaff' },
    virus: { label: 'VIRUS', icon: '☣', kind: 'bad', points: 0, color: '#ff537d' },
    corruptedFile: { label: 'CORRUPTED FILE', icon: '▧', kind: 'bad', points: 0, color: '#ff805b' },
    malware: { label: 'MALWARE', icon: '◉', kind: 'bad', points: 0, color: '#d664ff' },
    magnet: { label: 'MAGNET', icon: '⌁', kind: 'power', points: 0, color: '#f5bc63' },
    shield: { label: 'SHIELD', icon: '⬡', kind: 'power', points: 0, color: '#62d8ff' },
    doublePoints: { label: 'DOUBLE POINTS', icon: '×2', kind: 'power', points: 0, color: '#e496ff' }
};

const GOOD_TYPES = ['userData', 'backup', 'encryptionKey', 'firewall'];
const BAD_TYPES = ['virus', 'corruptedFile', 'malware'];
const POWER_TYPES = ['magnet', 'shield', 'doublePoints'];
const THREAT_LABELS = ['ROOKIE', 'WARM', 'ELEVATED', 'CRITICAL', 'OVERRIDE'];

function achievementToUnlock(score, unlockedIds = []) {
    const earned = unlockedIds instanceof Set ? unlockedIds : new Set(unlockedIds);
    return ACHIEVEMENTS.find((achievement) => score >= achievement.score && !earned.has(achievement.id)) || null;
}

function createGameState(width, height) {
    const player = { x: width / 2, y: height - 74, width: 118, height: 48 };
    return {
        width,
        height,
        player,
        objects: [],
        elapsed: 0,
        score: 0,
        lives: 3,
        level: 1,
        spawnClock: 0,
        magnetTime: 0,
        shieldTime: 0,
        doubleTime: 0,
        over: false
    };
}

function resizeGame(state, width, height) {
    state.width = width;
    state.height = height;
    state.player.y = height - 74;
    state.player.x = clamp(state.player.x, state.player.width / 2 + 8, width - state.player.width / 2 - 8);
}

function movePlayer(state, x) {
    state.player.x = clamp(x, state.player.width / 2 + 8, state.width - state.player.width / 2 - 8);
    return state.player.x;
}

function difficultyForTime(seconds) {
    const level = Math.floor(Math.max(0, seconds) / 20) + 1;
    return {
        level,
        label: THREAT_LABELS[Math.min(THREAT_LABELS.length - 1, Math.floor((level - 1) / 2))],
        spawnInterval: Math.max(0.34, 0.94 - (level - 1) * 0.065),
        speedMultiplier: Math.min(2.8, 1 + (level - 1) * 0.13),
        badChance: Math.min(0.39, 0.2 + (level - 1) * 0.022)
    };
}

function createFallingObject(state, random = Math.random) {
    const difficulty = difficultyForTime(state.elapsed);
    const roll = random();
    let type;
    if (roll < 0.065) {
        type = POWER_TYPES[Math.floor(random() * POWER_TYPES.length)];
    } else if (roll < 0.065 + difficulty.badChance) {
        type = BAD_TYPES[Math.floor(random() * BAD_TYPES.length)];
    } else {
        type = GOOD_TYPES[Math.floor(random() * GOOD_TYPES.length)];
    }

    const definition = OBJECTS[type];
    const radius = 20 + random() * 8;
    const labelMargin = Math.min(56, state.width / 2);
    const speedFactor = 0.82 + random() * 0.42;
    return {
        type,
        kind: definition.kind,
        x: labelMargin + random() * Math.max(1, state.width - labelMargin * 2),
        y: -radius,
        radius,
        vy: (112 + random() * 35) * difficulty.speedMultiplier * speedFactor,
        rotation: (random() - 0.5) * 0.5,
        phase: random() * Math.PI * 2
    };
}

function advanceGame(state, deltaSeconds, random = Math.random) {
    if (state.over) return [];
    if (state.score >= MAX_SCORE) {
        state.score = MAX_SCORE;
        state.over = true;
        state.objects = [];
        return [{ type: 'gameover', reason: 'score-limit' }];
    }
    if (deltaSeconds <= 0) return [];
    const dt = Math.min(deltaSeconds, 0.05);
    state.elapsed += dt;
    const difficulty = difficultyForTime(state.elapsed);
    state.level = difficulty.level;
    state.magnetTime = Math.max(0, state.magnetTime - dt);
    state.shieldTime = Math.max(0, state.shieldTime - dt);
    state.doubleTime = Math.max(0, state.doubleTime - dt);
    state.spawnClock += dt;

    while (state.spawnClock >= difficulty.spawnInterval) {
        state.spawnClock -= difficulty.spawnInterval;
        state.objects.push(createFallingObject(state, random));
    }

    const events = [];
    const basket = state.player;
    state.objects = state.objects.filter((object) => {
        if (state.over) return false;
        object.y += object.vy * dt;
        object.rotation += dt * (object.kind === 'bad' ? 1.4 : 0.65);
        object.phase += dt * 3;

        if (state.magnetTime > 0 && object.kind === 'good' && object.y > state.height * 0.28) {
            const pull = Math.min(1, dt * 2.6);
            object.x += (basket.x - object.x) * pull;
            object.y += (basket.y - object.y) * pull * 0.3;
        }

        if (collidesWithBasket(object, basket)) {
            collectObject(state, object, events);
            return false;
        }
        return object.y - object.radius <= state.height + 4;
    });

    if (state.score >= MAX_SCORE) {
        state.score = MAX_SCORE;
        state.over = true;
    }
    if (state.over) {
        state.objects = [];
        events.push({ type: 'gameover', reason: state.score >= MAX_SCORE ? 'score-limit' : 'lives' });
        return events;
    }

    if (state.lives <= 0) {
        state.lives = 0;
        state.over = true;
        events.push({ type: 'gameover' });
    }
    return events;
}

function collectObject(state, object, events = []) {
    if (object.kind === 'good') {
        const points = Math.min(
            OBJECTS[object.type].points * (state.doubleTime > 0 ? 2 : 1),
            MAX_SCORE - state.score
        );
        state.score += points;
        events.push({ type: 'score', points, object: object.type, total: state.score });
        if (state.score >= MAX_SCORE) state.over = true;
    } else if (object.kind === 'bad') {
        if (state.shieldTime > 0) {
            state.shieldTime = 0;
            events.push({ type: 'shield-block', object: object.type });
        } else {
            state.lives -= 1;
            events.push({ type: 'life-lost', object: object.type, lives: Math.max(0, state.lives) });
        }
    } else if (object.type === 'magnet') {
        state.magnetTime = 7;
        events.push({ type: 'powerup', power: 'magnet', duration: state.magnetTime });
    } else if (object.type === 'shield') {
        state.shieldTime = 10;
        events.push({ type: 'powerup', power: 'shield', duration: state.shieldTime });
    } else if (object.type === 'doublePoints') {
        state.doubleTime = 9;
        events.push({ type: 'powerup', power: 'doublePoints', duration: state.doubleTime });
    }
    return events;
}

function collidesWithBasket(object, basket) {
    return object.y + object.radius >= basket.y
        && object.y - object.radius <= basket.y + basket.height
        && Math.abs(object.x - basket.x) <= basket.width / 2 + object.radius * 0.45;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

window.ServerCatcherEngine = Object.freeze({
    ACHIEVEMENTS,
    MAX_SCORE,
    OBJECTS,
    achievementToUnlock,
    advanceGame,
    createGameState,
    difficultyForTime,
    movePlayer,
    resizeGame
});
})();

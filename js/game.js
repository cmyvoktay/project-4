(() => {
    const root = document.querySelector('#penalty-master');
    if (!root) return;

    const STORAGE_KEY = 'ogtay-penalty-master-v1';
    const rewardCards = [
        { title: 'Ogtay Jamiyev', detail: 'Student at ADA University', icon: '01' },
        { title: 'Information Technologies', detail: '2nd Year Student', icon: '02' },
        { title: '670 / 700', detail: 'DİM Entrance Examination Achievement', icon: '03' },
        { title: 'Successfully Completed', detail: 'English for Academic Purposes Program (EAPP)', icon: '04' },
        { title: 'My Interests', detail: 'UFC | Movies | Video Games | Football | Chess', icon: '05' }
    ];
    const skillDefaults = { curve: 2, power: 2, fake: 2 };
    const startScreen = root.querySelector('#start-screen');
    const gameScreen = root.querySelector('#game-screen');
    const goalMouth = root.querySelector('#goal-mouth');
    const goalkeeper = root.querySelector('#goalkeeper');
    const stadium = root.querySelector('#stadium-view');
    const ball = root.querySelector('#match-ball');
    const flightPath = root.querySelector('#flight-path');
    const flightGuide = root.querySelector('#flight-guide');
    const aimMarker = root.querySelector('#aim-marker');
    const powerFill = root.querySelector('#power-fill');
    const powerMeter = root.querySelector('#power-meter');
    const matchMessage = root.querySelector('#match-message');
    const rewardOverlay = root.querySelector('#reward-overlay');
    const pauseOverlay = root.querySelector('#pause-overlay');
    const achievementOverlay = root.querySelector('#achievement-overlay');
    const endOverlay = root.querySelector('#end-overlay');
    const storageWarning = root.querySelector('#storage-warning');

    let saved = loadSaved();
    let phase = 'start';
    let phaseBeforeModal = 'aiming';
    let shotsTaken = 0;
    let goals = 0;
    let uses = { ...skillDefaults };
    let activeSkills = { curve: false, power: false, fake: false };
    let aim = { x: 0.5, y: 0.55 };
    let chargeStarted = 0;
    let chargeTimer = null;
    let chargeSource = null;
    let chargedPower = 0;
    let shotPending = false;
    let pendingReward = -1;
    let diveCommit = null;
    let aimHistory = [];
    let pausedOverlay = '';
    let audioContext = null;

    function loadSaved() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return { unlocked: [], muted: false };
            const parsed = JSON.parse(raw);
            if (!parsed || !Array.isArray(parsed.unlocked)) throw new Error('Invalid Penalty Master save data.');
            return {
                unlocked: [...new Set(parsed.unlocked.filter((index) => Number.isInteger(index) && index >= 0 && index < rewardCards.length))],
                muted: parsed.muted === true
            };
        } catch (error) {
            console.error('Unable to load Penalty Master achievements:', error);
            storageWarning.hidden = false;
            return { unlocked: [], muted: false };
        }
    }

    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
            storageWarning.hidden = true;
        } catch (error) {
            console.error('Unable to save Penalty Master achievements:', error);
            storageWarning.hidden = false;
        }
    }

    function playSound(kind) {
        if (saved.muted) return;
        try {
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) return;
            audioContext = audioContext || new Context();
            if (audioContext.state === 'suspended') {
                audioContext.resume().catch((error) => console.error('Unable to resume Penalty Master sound:', error));
            }
            const notes = kind === 'goal' ? [523, 659, 784] : kind === 'reward' ? [440, 660, 880] : kind === 'save' ? [240, 180] : [330, 440];
            const start = audioContext.currentTime;
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            oscillator.type = kind === 'save' ? 'triangle' : 'sine';
            notes.forEach((note, index) => oscillator.frequency.setValueAtTime(note, start + index * 0.09));
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.045, start + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + notes.length * 0.1);
            oscillator.connect(gain);
            gain.connect(audioContext.destination);
            oscillator.start(start);
            oscillator.stop(start + notes.length * 0.1);
        } catch (error) {
            console.error('Unable to play Penalty Master sound:', error);
        }
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function zoneFor(x, y) {
        if (x < 0.34) return y < 0.5 ? 0 : 1;
        if (x > 0.66) return y < 0.5 ? 3 : 4;
        return 2;
    }

    function zoneLabel(zone) {
        return ['top left', 'bottom left', 'center', 'top right', 'bottom right'][zone];
    }

    function aimAt(x, y) {
        aim.x = clamp(x, 0.015, 0.985);
        aim.y = clamp(y, 0.025, 0.975);
        const zone = zoneFor(aim.x, aim.y);
        aimMarker.style.left = `${aim.x * 100}%`;
        aimMarker.style.top = `${aim.y * 100}%`;
        aimMarker.classList.add('is-visible');
        goalMouth.dataset.aimZone = String(zone);
        goalMouth.setAttribute('aria-label', `Aiming ${zoneLabel(zone)}. Hold to charge and release to shoot.`);
        updateFlightGuide();
        if (phase === 'aiming' && !activeSkills.fake) {
            matchMessage.textContent = `Aiming ${zoneLabel(zone)}. Hold to build power.`;
        }
    }

    function updateFlightGuide() {
        const stadiumRect = stadium.getBoundingClientRect();
        const mouthRect = goalMouth.getBoundingClientRect();
        if (!stadiumRect.width || !mouthRect.width) return;
        const startX = stadiumRect.width * 0.5;
        const startY = stadiumRect.height * 0.9;
        const endX = mouthRect.left - stadiumRect.left + mouthRect.width * aim.x;
        const endY = mouthRect.top - stadiumRect.top + mouthRect.height * aim.y;
        flightGuide.setAttribute('viewBox', `0 0 ${stadiumRect.width} ${stadiumRect.height}`);
        if (activeSkills.curve) {
            const bend = aim.x < 0.5 ? 75 : -75;
            flightPath.setAttribute('d', `M ${startX} ${startY} Q ${(startX + endX) / 2 + bend} ${(startY + endY) / 2} ${endX} ${endY}`);
            flightGuide.classList.add('is-curved');
        } else {
            flightPath.setAttribute('d', `M ${startX} ${startY} L ${endX} ${endY}`);
            flightGuide.classList.remove('is-curved');
        }
        flightGuide.classList.add('is-visible');
    }

    function pointForZone(zone) {
        const points = [
            { x: 0.15, y: 0.2 },
            { x: 0.15, y: 0.8 },
            { x: 0.5, y: 0.55 },
            { x: 0.85, y: 0.2 },
            { x: 0.85, y: 0.8 }
        ];
        return points[zone];
    }

    function updateHud() {
        const nextKick = Math.min(shotsTaken + 1, 5);
        root.querySelector('#hud-round').innerHTML = `KICK ${String(nextKick).padStart(2, '0')} <i>/ 05</i>`;
        root.querySelector('#hud-goals').textContent = String(goals);
        root.querySelector('#hud-remaining').textContent = String(5 - shotsTaken);
        root.querySelector('#hud-rewards').textContent = `${saved.unlocked.length} / 5`;
        root.querySelector('#stadium-goals').textContent = String(goals);
        root.querySelector('#stadium-kicks').textContent = `${shotsTaken} / 5`;
        root.querySelector('#start-reward-count').textContent = `${saved.unlocked.length} / 5`;
        root.querySelector('#footer-round').textContent = `KICK ${String(nextKick).padStart(2, '0')} OF 05`;
        root.querySelector('#match-progress-bar').style.width = `${shotsTaken / 5 * 100}%`;
        const soundButton = root.querySelector('[data-action="sound"]');
        soundButton.setAttribute('aria-label', saved.muted ? 'Turn sound on' : 'Turn sound off');
        soundButton.classList.toggle('is-muted', saved.muted);
    }

    function setCharge(value) {
        chargedPower = clamp(value, 0, 100);
        powerFill.style.width = `${chargedPower}%`;
        powerMeter.setAttribute('aria-valuenow', String(Math.round(chargedPower)));
        root.querySelector('#power-value').textContent = `${Math.round(chargedPower)}%`;
        powerMeter.classList.toggle('is-hot', chargedPower > 75);
    }

    function resetSkills() {
        uses = { ...skillDefaults };
        activeSkills = { curve: false, power: false, fake: false };
        diveCommit = null;
        updateSkills();
    }

    function updateSkills() {
        Object.keys(skillDefaults).forEach((skill) => {
            const button = root.querySelector(`[data-skill="${skill}"]`);
            button.setAttribute('aria-pressed', String(activeSkills[skill]));
            button.classList.toggle('is-armed', activeSkills[skill]);
            button.disabled = phase !== 'aiming' || uses[skill] === 0;
            root.querySelector(`#${skill}-uses`).textContent = String(uses[skill]);
        });
        updateFlightGuide();
    }

    function resetKeeper() {
        goalkeeper.dataset.dive = 'center';
        goalkeeper.style.left = '';
        goalkeeper.style.top = '';
        goalkeeper.classList.remove('is-diving', 'is-precommitted');
        diveCommit = null;
    }

    function setKeeperDive(direction, height, precommitted) {
        goalkeeper.dataset.dive = `${direction}-${height}`;
        goalkeeper.style.left = direction === 'left' ? '8%' : direction === 'right' ? '66%' : '37%';
        goalkeeper.style.top = height === 'high' ? '-7%' : height === 'low' ? '9%' : '0';
        goalkeeper.classList.add('is-diving');
        goalkeeper.classList.toggle('is-precommitted', Boolean(precommitted));
    }

    function sideForX(x) {
        return x < 0.34 ? 'left' : x > 0.66 ? 'right' : 'center';
    }

    function trailingStreak(side) {
        let streak = 0;
        for (let index = aimHistory.length - 1; index >= 0; index -= 1) {
            if (aimHistory[index] !== side) break;
            streak += 1;
        }
        return streak;
    }

    function mostFrequentSide() {
        if (!aimHistory.length) return sideForX(aim.x);
        const counts = { left: 0, center: 0, right: 0 };
        aimHistory.slice(-5).forEach((side) => { counts[side] += 1; });
        return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    }

    function otherSide(side) {
        const options = ['left', 'center', 'right'].filter((item) => item !== side);
        return options[Math.floor(Math.random() * options.length)];
    }

    function chooseKeeperSide(targetSide) {
        const previousSide = aimHistory[aimHistory.length - 1];
        const streak = previousSide === targetSide ? trailingStreak(targetSide) : 0;
        const patternSide = aimHistory.length >= 2 && streak >= 1 ? previousSide : targetSide;
        const readChance = Math.min(0.9, 0.67 + streak * 0.08);
        return Math.random() < readChance ? patternSide : otherSide(patternSide);
    }

    function chooseKeeperHeight(targetY) {
        if (targetY < 0.39) return 'high';
        if (targetY > 0.69) return 'low';
        return 'center';
    }

    function startMatch() {
        shotsTaken = 0;
        goals = 0;
        aimHistory = [];
        phase = 'aiming';
        setCharge(0);
        resetSkills();
        resetKeeper();
        ball.style.opacity = '1';
        ball.style.visibility = 'visible';
        flightGuide.classList.remove('is-visible');
        rewardOverlay.hidden = true;
        pauseOverlay.hidden = true;
        achievementOverlay.hidden = true;
        endOverlay.hidden = true;
        startScreen.hidden = true;
        gameScreen.hidden = false;
        root.querySelector('#next-kick').hidden = true;
        root.querySelector('#skill-feedback').textContent = 'Select a skill before taking your kick.';
        matchMessage.textContent = 'Move your pointer to aim. Hold to build power.';
        aimAt(0.5, 0.55);
        updateHud();
        updateSkills();
        goalMouth.focus();
    }

    function startCharging(source) {
        if (phase !== 'aiming' || shotPending) return;
        phase = 'charging';
        chargeSource = source;
        chargeStarted = performance.now();
        setCharge(0);
        root.classList.add('is-charging');
        chargeTimer = window.setInterval(() => {
            const elapsed = performance.now() - chargeStarted;
            setCharge(elapsed / 15);
        }, 20);
        matchMessage.textContent = 'Power building — release to strike.';
        updateSkills();
    }

    function stopCharging() {
        if (chargeTimer !== null) {
            window.clearInterval(chargeTimer);
            chargeTimer = null;
        }
        root.classList.remove('is-charging');
        chargeSource = null;
    }

    function getPowerSkillAccuracy() {
        const zone = zoneFor(aim.x, aim.y);
        const point = pointForZone(zone);
        return Math.hypot((aim.x - point.x) * 1.2, aim.y - point.y);
    }

    function useSkill(skill) {
        if (phase !== 'aiming' || uses[skill] < 1) return;
        if (activeSkills[skill]) {
            activeSkills[skill] = false;
            updateSkills();
            root.querySelector('#skill-feedback').textContent = `${skill.toUpperCase()} SHOT cancelled.`;
            return;
        }
        if (skill === 'power' && getPowerSkillAccuracy() > 0.22) {
            root.querySelector('#skill-feedback').textContent = 'POWER SHOT needs a tighter aim. Center your target first.';
            playSound('save');
            return;
        }
        uses[skill] -= 1;
        activeSkills[skill] = true;
        const feedback = root.querySelector('#skill-feedback');
        if (skill === 'curve') {
            feedback.textContent = `CURVE SHOT armed — the ball will bend toward ${aim.x < 0.5 ? 'the right' : 'the left'} late.`;
            updateFlightGuide();
        } else if (skill === 'power') {
            feedback.textContent = 'POWER SHOT armed — charge it and keep your aim centered.';
        } else {
            const predicted = aimHistory.length >= 2 ? mostFrequentSide() : sideForX(aim.x);
            const height = chooseKeeperHeight(aim.y);
            diveCommit = { direction: predicted, height };
            setKeeperDive(predicted, height, true);
            root.querySelector('#fake-flash').classList.remove('is-active');
            void root.querySelector('#fake-flash').offsetWidth;
            root.querySelector('#fake-flash').classList.add('is-active');
            feedback.textContent = `Keeper committed ${predicted.toUpperCase()} — aim elsewhere before release.`;
            playSound('save');
        }
        updateSkills();
        updateFlightGuide();
    }

    function makeImpact(power, curve, powerShot) {
        const spread = 0.018 + Math.max(0, power - 72) * 0.00115 + (powerShot ? 0.015 : 0);
        const curveCompensation = curve ? (aim.x < 0.5 ? 0.018 : -0.018) : 0;
        return {
            x: clamp(aim.x + (Math.random() - 0.5) * spread + curveCompensation, 0.01, 0.99),
            y: clamp(aim.y + (Math.random() - 0.5) * spread, 0.01, 0.99)
        };
    }

    function animateBall(impact, power, curve) {
        const stadiumRect = stadium.getBoundingClientRect();
        const mouthRect = goalMouth.getBoundingClientRect();
        const ballRect = ball.getBoundingClientRect();
        const originX = stadiumRect.width / 2;
        const originY = stadiumRect.height * 0.9;
        const targetX = mouthRect.left - stadiumRect.left + mouthRect.width * impact.x;
        const targetY = mouthRect.top - stadiumRect.top + mouthRect.height * impact.y;
        const dx = targetX - originX;
        const dy = targetY - originY;
        const curveBend = curve ? (impact.x < 0.5 ? 86 : -86) : 0;
        const toTransform = (x, y, scale, rotation) => `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${scale}) rotate(${rotation}deg)`;
        const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 140 : 1060 - power * 5.2;
        ball.style.opacity = '1';
        ball.style.visibility = 'visible';
        const animation = ball.animate([
            { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)' },
            { transform: toTransform(dx * 0.55 + curveBend, dy * 0.55, 0.52, 220), offset: 0.58 },
            { transform: toTransform(dx, dy, 0.2, 540) }
        ], { duration: clamp(duration, 440, 1060), easing: 'cubic-bezier(.22,.62,.34,1)', fill: 'forwards' });
        return new Promise((resolve) => {
            animation.onfinish = () => {
                ball.style.opacity = '0';
                animation.cancel();
                ball.style.opacity = '1';
                ball.style.visibility = 'visible';
                resolve();
            };
        });
    }

    function kick() {
        if (phase !== 'charging' && phase !== 'aiming') return;
        stopCharging();
        const charge = phase === 'charging' ? chargedPower : 0;
        const curve = activeSkills.curve;
        let powerShot = activeSkills.power;
        if (powerShot && getPowerSkillAccuracy() > 0.22) {
            powerShot = false;
            activeSkills.power = false;
            uses.power += 1;
            root.querySelector('#skill-feedback').textContent = 'POWER SHOT cancelled: center your aim and arm it again.';
        }
        const fakeShot = activeSkills.fake;
        const power = clamp(charge + (powerShot ? 24 : 0), 0, 100);
        const targetSide = sideForX(aim.x);
        const targetZone = zoneFor(aim.x, aim.y);
        const direction = fakeShot && diveCommit ? diveCommit.direction : chooseKeeperSide(targetSide);
        const height = fakeShot && diveCommit ? diveCommit.height : chooseKeeperHeight(aim.y);
        const impact = makeImpact(power, curve, powerShot);
        aimHistory.push(targetSide);
        aimHistory = aimHistory.slice(-8);
        activeSkills = { curve: false, power: false, fake: false };
        diveCommit = null;
        phase = 'flying';
        shotPending = true;
        shotsTaken += 1;
        setCharge(power);
        updateHud();
        updateSkills();
        root.querySelector('#next-kick').hidden = true;
        matchMessage.textContent = `Strike away — ${Math.round(power)}% power to ${zoneLabel(targetZone)}.`;
        setKeeperDive(direction, height, false);
        playSound('kick');
        animateBall(impact, power, curve).then(() => finishShot({
            impact,
            power,
            curve,
            powerShot,
            targetSide,
            keeperSide: direction,
            keeperHeight: height
        }));
    }

    function isKeeperSave(shot) {
        const keeperX = shot.keeperSide === 'left' ? 0.22 : shot.keeperSide === 'right' ? 0.78 : 0.5;
        const keeperY = shot.keeperHeight === 'high' ? 0.23 : shot.keeperHeight === 'low' ? 0.76 : 0.5;
        const distance = Math.hypot((shot.impact.x - keeperX) * 1.25, shot.impact.y - keeperY);
        let reach = 0.265;
        if (shot.power < 28) reach += 0.16;
        else if (shot.power < 48) reach += 0.08;
        if (shot.curve) reach -= 0.055;
        if (shot.powerShot) reach -= 0.025;
        const placementBeatsKeeper = shot.impact.x < 0.075 || shot.impact.x > 0.925;
        return !placementBeatsKeeper && shot.keeperSide === shot.targetSide && distance <= reach;
    }

    function finishShot(shot) {
        const scored = !isKeeperSave(shot);
        shotPending = false;
        resetSkillButtonsAfterKick();
        if (scored) {
            goals += 1;
            pendingReward = goals - 1;
            matchMessage.textContent = 'GOAL! The keeper was beaten.';
            playSound('goal');
            updateHud();
            showReward();
        } else {
            phase = 'between';
            matchMessage.textContent = shot.keeperSide === shot.targetSide
                ? 'SAVED! The keeper read your placement.'
                : 'The keeper guessed wrong — but the shot drifted wide of reach.';
            playSound('save');
            if (shotsTaken >= 5) endMatch();
            else root.querySelector('#next-kick').hidden = false;
        }
    }

    function resetSkillButtonsAfterKick() {
        root.querySelectorAll('.skill-card').forEach((button) => {
            button.disabled = true;
            button.setAttribute('aria-pressed', 'false');
            button.classList.remove('is-armed');
        });
    }

    function showReward() {
        phase = 'reward';
        const card = rewardCards[pendingReward];
        root.querySelector('#reward-overline').textContent = `GOAL SCORED / REWARD ${String(pendingReward + 1).padStart(2, '0')}`;
        root.querySelector('#reward-heading').textContent = pendingReward === 4 ? 'Five out of five!' : 'The crowd erupts.';
        root.querySelector('#reward-intro').textContent = 'Open the reward chest to reveal your next personal achievement.';
        root.querySelector('#reward-card').hidden = true;
        root.querySelector('#reward-continue').hidden = true;
        root.querySelector('#chest-prompt').hidden = false;
        root.querySelector('[data-action="open-reward"]').hidden = false;
        const chest = root.querySelector('.reward-chest');
        chest.disabled = false;
        chest.classList.remove('is-opening', 'is-open');
        rewardOverlay.hidden = false;
        chest.focus();
    }

    function openReward() {
        if (phase !== 'reward' || pendingReward < 0) return;
        const chest = root.querySelector('.reward-chest');
        if (chest.classList.contains('is-opening') || chest.classList.contains('is-open')) return;
        chest.disabled = true;
        chest.classList.add('is-opening');
        root.querySelector('#chest-prompt').hidden = true;
        addRewardParticles();
        playSound('reward');
        window.setTimeout(() => {
            chest.classList.remove('is-opening');
            chest.classList.add('is-open');
            const card = rewardCards[pendingReward];
            saved.unlocked = [...new Set([...saved.unlocked, pendingReward])].sort((a, b) => a - b);
            save();
            updateHud();
            root.querySelector('#reward-icon').textContent = card.icon;
            root.querySelector('#reward-title').textContent = card.title;
            root.querySelector('#reward-detail').textContent = card.detail;
            root.querySelector('#reward-card').hidden = false;
            root.querySelector('#reward-continue').hidden = false;
            root.querySelector('#reward-continue').textContent = shotsTaken >= 5 ? 'VIEW FINAL SCORE →' : 'CONTINUE SHOOTOUT →';
            renderAchievements();
            root.querySelector('#reward-continue').focus();
        }, 760);
    }

    function addRewardParticles() {
        root.querySelectorAll('.reward-particle').forEach((particle) => particle.remove());
        const dialog = root.querySelector('.reward-dialog');
        for (let index = 0; index < 18; index += 1) {
            const particle = document.createElement('i');
            particle.className = 'reward-particle';
            particle.style.setProperty('--particle-angle', `${index * 20}deg`);
            particle.style.setProperty('--particle-delay', `${index % 6 * 35}ms`);
            dialog.appendChild(particle);
        }
    }

    function continueAfterReward() {
        rewardOverlay.hidden = true;
        pendingReward = -1;
        if (shotsTaken >= 5) {
            endMatch();
            return;
        }
        nextKick();
    }

    function nextKick() {
        root.querySelector('#next-kick').hidden = true;
        phase = 'aiming';
        resetKeeper();
        setCharge(0);
        resetSkills();
        matchMessage.textContent = 'Keeper back on the line. Pick your next corner.';
        aimAt(aim.x, aim.y);
        updateHud();
        goalMouth.focus();
    }

    function endMatch() {
        phase = 'ended';
        shotPending = false;
        stopCharging();
        root.querySelector('#next-kick').hidden = true;
        rewardOverlay.hidden = true;
        const earned = saved.unlocked.length;
        const trophy = earned === rewardCards.length;
        root.querySelector('#end-trophy').hidden = !trophy;
        root.querySelector('#end-overline').textContent = trophy ? 'PERFECT SHOOTOUT / FIVE REWARDS UNLOCKED' : 'FULL TIME';
        root.querySelector('#end-heading').textContent = trophy ? 'A perfect performance.' : 'Shootout complete.';
        root.querySelector('#final-score').textContent = `${goals} ${goals === 1 ? 'goal' : 'goals'} from 5 kicks`;
        root.querySelector('#end-message').textContent = trophy
            ? 'Every reward is yours. The stadium belongs to you tonight.'
            : 'Take another run at the keeper to score more goals and unlock the full player profile.';
        root.querySelector('#final-unlocks').innerHTML = saved.unlocked.length
            ? saved.unlocked.map((index) => `<span class="final-unlock"><b>${rewardCards[index].icon}</b><strong>${rewardCards[index].title}</strong></span>`).join('')
            : '<span class="no-unlocks">No rewards unlocked yet. Only goals count.</span>';
        endOverlay.hidden = false;
        updateHud();
        root.querySelector('[data-action="play-again"]').focus();
    }

    function renderAchievements() {
        root.querySelector('#achievement-list').innerHTML = rewardCards.map((card, index) => {
            const unlocked = saved.unlocked.includes(index);
            return `<article class="achievement-entry${unlocked ? ' is-unlocked' : ' is-locked'}"><span class="achievement-number">${String(index + 1).padStart(2, '0')}</span><span class="achievement-mark">${unlocked ? card.icon : '×'}</span><span class="achievement-description"><strong>${unlocked ? card.title : 'Locked reward'}</strong><small>${unlocked ? card.detail : 'Score goal ' + (index + 1) + ' to unlock this information.'}</small></span><span class="achievement-state">${unlocked ? 'UNLOCKED' : 'LOCKED'}</span></article>`;
        }).join('');
    }

    function openAchievements() {
        phaseBeforeModal = phase === 'charging' ? 'aiming' : phase;
        if (phase === 'charging') {
            stopCharging();
            setCharge(0);
        }
        phase = 'achievements';
        endOverlay.hidden = true;
        renderAchievements();
        achievementOverlay.hidden = false;
        root.querySelector('[data-action="close-achievements"]').focus();
    }

    function closeAchievements() {
        achievementOverlay.hidden = true;
        phase = phaseBeforeModal;
        if (phase === 'ended') endOverlay.hidden = false;
        updateSkills();
    }

    function pauseMatch() {
        if (!['aiming', 'charging', 'between'].includes(phase)) return;
        phaseBeforeModal = phase === 'charging' ? 'aiming' : phase;
        if (phase === 'charging') {
            stopCharging();
            setCharge(0);
        }
        phase = 'paused';
        pauseOverlay.hidden = false;
        root.querySelector('[data-action="resume"]').focus();
    }

    function resumeMatch() {
        pauseOverlay.hidden = true;
        phase = phaseBeforeModal;
        if (phase === 'charging') startCharging('keyboard');
        updateSkills();
        goalMouth.focus();
    }

    function activateSkill(button) {
        useSkill(button.dataset.skill);
    }

    function handleAction(action, button) {
        if (action === 'start-game' || action === 'play-again') startMatch();
        if (action === 'open-reward') openReward();
        if (action === 'continue-after-reward') continueAfterReward();
        if (action === 'next-kick' && phase === 'between' && !shotPending) nextKick();
        if (action === 'pause') pauseMatch();
        if (action === 'resume') resumeMatch();
        if (action === 'achievements') openAchievements();
        if (action === 'close-achievements') closeAchievements();
        if (action === 'sound') {
            saved.muted = !saved.muted;
            save();
            updateHud();
            if (!saved.muted) playSound('goal');
        }
        if (action === 'open-reward' && button) button.blur();
    }

    root.addEventListener('click', (event) => {
        const skill = event.target.closest('[data-skill]');
        if (skill && root.contains(skill)) {
            activateSkill(skill);
            return;
        }
        const button = event.target.closest('[data-action]');
        if (button && root.contains(button)) handleAction(button.dataset.action, button);
    });

    goalMouth.addEventListener('pointermove', (event) => {
        if (!['aiming', 'charging'].includes(phase)) return;
        const rect = goalMouth.getBoundingClientRect();
        aimAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    });

    goalMouth.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !['aiming', 'charging'].includes(phase)) return;
        event.preventDefault();
        const rect = goalMouth.getBoundingClientRect();
        aimAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
        try {
            goalMouth.setPointerCapture(event.pointerId);
        } catch (error) {
            console.warn('Pointer capture is unavailable; release-to-shoot remains enabled.', error);
        }
        startCharging('pointer');
    });

    window.addEventListener('pointerup', (event) => {
        if (phase === 'charging' && chargeSource === 'pointer') kick();
    });

    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            if (!achievementOverlay.hidden) closeAchievements();
            else if (!pauseOverlay.hidden) resumeMatch();
            else pauseMatch();
            return;
        }
        if (event.code === 'Space' && !gameScreen.hidden && ['aiming', 'charging'].includes(phase)) {
            event.preventDefault();
            if (phase === 'aiming' && !event.repeat) startCharging('keyboard');
            return;
        }
        if (gameScreen.hidden || phase !== 'aiming') return;
        if (event.key === 'Enter' && document.activeElement === goalMouth) {
            event.preventDefault();
            setCharge(62);
            phase = 'charging';
            kick();
            return;
        }
        if (/^[1-5]$/.test(event.key)) {
            const point = pointForZone(Number(event.key) - 1);
            aimAt(point.x, point.y);
            goalMouth.focus();
            event.preventDefault();
            return;
        }
        const movement = {
            ArrowLeft: [-0.065, 0],
            ArrowRight: [0.065, 0],
            ArrowUp: [0, -0.065],
            ArrowDown: [0, 0.065]
        }[event.key];
        if (movement) {
            event.preventDefault();
            aimAt(aim.x + movement[0], aim.y + movement[1]);
            goalMouth.focus();
        }
    });

    window.addEventListener('keyup', (event) => {
        if (event.code === 'Space' && phase === 'charging' && chargeSource === 'keyboard') {
            event.preventDefault();
            kick();
        }
    });

    window.addEventListener('resize', updateFlightGuide);

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && ['aiming', 'charging'].includes(phase)) pauseMatch();
    });

    updateHud();
    renderAchievements();
})();

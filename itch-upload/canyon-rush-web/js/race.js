/* 경기 진행: 시작, 관문, 추월, 실패, 완주와 엔딩 */
const Race = (() => {
    const { sectionLength, sectionTimes, gateRepair, ringsForBonus, runTimes } = CONFIG.race;
    const { hullRegen, hullRegenDelay, boostRegen } = CONFIG.physics;
    const { LENGTH, DROPS } = Track;
    const COUNTDOWN = 3.6,
        TITLE_START = 500,
        TITLE_END = 930,
        DROP_WARNING = 34,
        FALL_WARNING = 190;
    const best = loadBest();
    let countdownNumber = 0,
        phaseBeforePause,
        resultsShown = false;

    function loadBest() {
        try {
            return { value: JSON.parse(localStorage.getItem(CONFIG.storage.best)) };
        } catch (e) {
            return { value: null };
        }
    }
    function saveBest(value) {
        best.value = value;
        try {
            localStorage.setItem(CONFIG.storage.best, JSON.stringify(value));
        } catch (e) {
            /* 저장이 막힌 환경 */
        }
    }

    /* ---------- 화면 전환 ---------- */
    function resetScene(s, speed) {
        placeRacers(s, speed);
        GameCamera.reset();
        Object.assign(game, { timeScale: 1, phaseTime: 0, outside: false, landed: false });
        Terrain.uniforms.uExit.value = 0;
        Stage.setCheer(0, 0);
        UI.hideResults();
    }

    // section 0은 처음부터, 1과 2는 그 관문부터
    function begin(section) {
        resetScene(section * sectionLength + 8, section ? 18 : 0);
        game.checkpoint = section;
        game.timeLeft = sectionTimes[section];
        game.autopilot = false;
        if (section === 0) {
            game.runTime = 0;
            game.stats = { rings: 0, closeCalls: 0, airTime: 0, hits: 0, topSpeed: 0 };
        }
        Props.resetOrbs(section * sectionLength);
        game.countdown = COUNTDOWN;
        countdownNumber = Infinity;
        game.phase = Phase.COUNTDOWN;
        Music.setMode('race');
        UI.showScreen(null);
        UI.showHud(true);
    }

    function toTitle() {
        resetScene(TITLE_START, 24);
        game.autopilot = true;
        game.phase = Phase.TITLE;
        Music.setMode('title');
        UI.showBest(best.value);
        UI.showScreen('title');
        UI.showHud(false);
    }

    function togglePause() {
        if (game.phase === Phase.PAUSED) {
            game.phase = phaseBeforePause;
            UI.showScreen(null);
            Sound.resume();
            return;
        }
        if (game.phase !== Phase.PLAYING && game.phase !== Phase.COUNTDOWN) return;
        phaseBeforePause = game.phase;
        game.phase = Phase.PAUSED;
        Sound.suspend();
        UI.showMenu({ title: () => I18n.t('pause'), action: () => I18n.t('continue'), onAction: togglePause, canRestart: true });
    }

    // reason: 'hull' 선체 파손, 'time' 시간 초과
    function fail(reason) {
        if (game.phase !== Phase.PLAYING) return;
        game.phase = Phase.FAILED;
        game.phaseTime = 0;
        player.crashed = true;
        Music.setMode('off');
        Sound.fail();
        UI.showHud(false);
        const byHull = reason === 'hull',
            section = game.checkpoint,
            percent = Math.floor((player.s / LENGTH) * 100);
        setTimeout(() => {
            if (game.phase !== Phase.FAILED) return;
            UI.showMenu({
                title: () => I18n.t(byHull ? 'hullBroken' : 'timeUp'),
                body: () => `${I18n.t(byHull ? 'hullTip' : 'boostTip')} ${I18n.t('progress', { percent })}`,
                action: () => (section ? I18n.t('restartCheckpoint', { number: section + 1 }) : I18n.t('tryAgain')),
                onAction: () => begin(section),
                canRestart: section > 0,
            });
        }, 1500);
    }

    /* ---------- 경기 규칙 ---------- */
    function updateCountdown(realDt) {
        game.countdown -= realDt;
        const number = Math.ceil(game.countdown - 0.6);
        if (number === countdownNumber || number > 3) return;
        countdownNumber = number;
        if (number > 0) {
            UI.message(number, 'big');
            Sound.countdown(false);
            return;
        }
        UI.message(I18n.t('launch'), 'big');
        Sound.countdown(true);
        Sound.boost();
        game.phase = Phase.PLAYING;
    }

    function updateClock(dt) {
        game.runTime += dt;
        const before = game.timeLeft;
        game.timeLeft -= dt;
        const secondPassed = Math.floor(before) !== Math.floor(game.timeLeft);
        if (secondPassed && game.timeLeft < 5 && game.timeLeft > 0) Sound.countdown(false);
        if (game.timeLeft <= 0) fail('time');
    }

    function passGate() {
        const section = Math.floor(player.s / sectionLength);
        if (section <= game.checkpoint || section >= sectionTimes.length) return;
        game.checkpoint = section;
        game.timeLeft += sectionTimes[section];
        repairHull(gateRepair);
        screenFx.flash = 0.35;
        UI.message(I18n.t('gate', { number: section, seconds: sectionTimes[section] }));
        Sound.fanfare();
    }

    function announceLead() {
        const leading = player.s > rival.s;
        if (leading === player.leading) return;
        player.leading = leading;
        UI.message(I18n.t(leading ? 'rivalOvertaken' : 'rivalAhead'), leading ? '' : 'warn');
        if (leading) Sound.fanfare();
    }

    function warnAhead(dt) {
        const travelled = player.speed * dt;
        for (const [at] of DROPS) {
            const past = player.s - (at - DROP_WARNING);
            if (past < 0 && past > -travelled * 1.5 - 0.3) UI.message(I18n.t('dropAhead'), 'warn');
        }
        const pastFallSign = player.s - (LENGTH - FALL_WARNING);
        if (pastFallSign > 0 && pastFallSign <= travelled) UI.message(I18n.t('waterfall'));
    }

    function updateRules(dt) {
        game.stats.topSpeed = Math.max(game.stats.topSpeed, player.speed);
        addBoost(dt * boostRegen);
        if (game.clock - player.lastHitAt > hullRegenDelay) repairHull(dt * hullRegen);
        updateClock(dt);
        if (game.phase !== Phase.PLAYING) return;
        passGate();
        announceLead();
        warnAhead(dt);
        if (player.s > LENGTH + 0.5) finish();
    }

    /* ---------- 엔딩 ---------- */
    function finish() {
        game.phase = Phase.ENDING;
        game.phaseTime = 0;
        game.won = player.s > rival.s;
        resultsShown = false;
        Terrain.uniforms.uExit.value = 1;
        screenFx.flash = 0.55;
        input.boost = input.brake = input.analog = 0;
        Music.setMode('off');
        Sound.greatLeap();
        UI.showHud(false);
    }

    function splashDown() {
        game.landed = true;
        game.landedAt = game.phaseTime;
        screenFx.flash = 0.22;
        screenFx.shake = 1;
        Sound.splash(1.6);
        Sound.splash(1);
        Sound.fanfare();
        Music.setMode('ending');
        Particles.burst(player.x, Lagoon.exit.seaLevel, player.z, {
            count: 320,
            speed: 15,
            vx: player.vx * 0.35,
            vz: player.vz * 0.35,
            size: 2.6,
        });
    }

    function updateEnding(realDt) {
        const { seaLevel } = Lagoon.exit;
        game.outside = game.phaseTime > 0.55;
        if (player.s < LENGTH + 400) player.boost = 0;
        if (!game.landed && game.phaseTime > 0.6 && player.y < seaLevel + 0.35) splashDown();
        if (!game.landed) return;
        const elapsed = game.phaseTime - game.landedAt,
            handsDown = 1 - smoothstep(7, 7.8, elapsed);
        Stage.setCheer(game.won ? smoothstep(1.4, 2, elapsed) * handsDown : 0, smoothstep(3, 3.6, elapsed) * handsDown);
        input.analog = elapsed > 1.2 && elapsed < 200 ? 0.16 : 0; // 천천히 원을 그리며 돈다
        if (elapsed > 1 && elapsed < 12 && Math.random() < realDt * 2.4) {
            Fireworks.launch(player.x + spread(50), seaLevel + 16 + Math.random() * 12, player.z - 26 - Math.random() * 20);
            Sound.firework();
        }
        if (elapsed > 3.4 && !resultsShown) showResults();
    }

    function calculateRank() {
        const [fast, good] = runTimes,
            { runTime, stats, won } = game;
        const score =
            (won ? 2 : 0) +
            (runTime < fast ? 2 : runTime < good ? 1 : 0) +
            (player.hull > 70 ? 1 : 0) +
            (stats.rings >= ringsForBonus ? 1 : 0);
        return score >= 6 ? 'S' : score >= 4 ? 'A' : score >= 2 ? 'B' : 'C';
    }

    function showResults() {
        resultsShown = true;
        const { runTime, won, stats } = game,
            rank = calculateRank();
        const isNewBest = !best.value || runTime < best.value.t;
        if (isNewBest) saveBest({ t: runTime, r: rank });
        UI.showResults({ rank, won, isNewBest, time: runTime, stats, ringTotal: World.orbs.length, hull: player.hull });
    }

    /* ---------- 매 프레임 ---------- */
    // 실제 시간을 게임 시간으로 바꾼다. 실패와 폭포 낙하는 슬로모션이다.
    function scaleTime(realDt) {
        game.timeScale = nextTimeScale(realDt);
        return realDt * game.timeScale;
    }
    function nextTimeScale(realDt) {
        if (game.phase === Phase.FAILED) {
            game.phaseTime += realDt;
            return Math.max(0.25, 1 - game.phaseTime * 0.8);
        }
        if (game.phase !== Phase.ENDING) return 1;
        game.phaseTime += realDt;
        if (game.landed) return Math.min(1, game.timeScale + realDt * 0.5);
        return game.phaseTime < 0.35 ? 0.8 : 0.5;
    }

    // 타이틀 배경은 어두워졌다가 앞 구간에서 다시 시작한다
    function updateTitleLoop(realDt) {
        if (game.phase !== Phase.TITLE || player.s <= TITLE_END) {
            screenFx.fade = Math.max(0, screenFx.fade - realDt * 1.2);
            return;
        }
        raise('fade', realDt * 1.6);
        if (screenFx.fade < 1) return;
        placeRacers(120, 24);
        GameCamera.reset();
    }

    // 물리를 계산하기 전의 규칙
    function update(dt, realDt) {
        if (game.phase === Phase.COUNTDOWN) updateCountdown(realDt);
        if (game.phase === Phase.PLAYING || game.phase === Phase.TITLE) Physics.rescueIfStuck(dt);
        if (game.phase === Phase.PLAYING) updateRules(dt);
        updateTitleLoop(realDt);
    }

    // 물리를 계산한 뒤의 연출
    function updateAfterPhysics(realDt) {
        if (game.phase === Phase.ENDING) updateEnding(realDt);
    }

    return { begin, toTitle, togglePause, fail, scaleTime, update, updateAfterPhysics };
})();

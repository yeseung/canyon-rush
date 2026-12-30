/* 화면 위 글자와 메뉴 */
const UI = (() => {
    const $ = (id) => document.getElementById(id);
    const SCREENS = ['title', 'menu', 'end'];
    const HUD_INTERVAL = 0.08,
        LOW_TIME = 8,
        LOW_HULL = 35;
    let hudTimer = 0,
        dash,
        dashTexture;

    const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
    // id가 없으면 모든 화면을 닫는다
    const showScreen = (id) => SCREENS.forEach((name) => $(name).classList.toggle('on', name === id));
    const showHud = (visible) => $('hud').classList.toggle('on', visible);

    // style: 'warn' 경고, 'big' 카운트다운
    function message(text, style = '') {
        const element = $('msg');
        element.textContent = text;
        element.className = `num ${style}`;
        void element.offsetWidth; // 애니메이션을 처음부터 다시 시작시킨다
        element.classList.add('a');
    }

    function showMenu({ title, body = () => '', action, onAction, canRestart }) {
        I18n.bind($('mt'), title);
        I18n.bind($('mp'), body);
        I18n.bind($('m1'), action);
        $('m1').onclick = onAction;
        $('m2').style.display = canRestart ? '' : 'none';
        showScreen('menu');
    }

    function showBest(best) {
        I18n.bind($('best'), () => (best ? I18n.t('best', { time: formatTime(best.t), rank: best.r }) : ''));
    }

    function showResults({ rank, won, isNewBest, time, stats, ringTotal, hull }) {
        const t = I18n.t,
            label = document.createElement('small');
        label.textContent = t('rank');
        $('rank').replaceChildren(rank, label);
        $('et').textContent = t(won ? 'canyonLegend' : 'madeItOut');
        $('ep').textContent = t(won ? 'rivalLegend' : 'rivalWait');
        const rows = [
            ['record', formatTime(time) + (isNewBest ? t('bestSuffix') : '')],
            ['rival', t(won ? 'victory' : 'defeat')],
            ['topSpeed', `${Math.round(stats.topSpeed * 3.6)} km/h`],
            ['rings', `${stats.rings} / ${ringTotal}`],
            ['closeCalls', t('countNear', { count: stats.closeCalls })],
            ['remainingHull', `${Math.round(hull)}%`],
        ];
        $('ed').replaceChildren(
            ...rows.flatMap(([key, value]) => {
                const term = document.createElement('dt'),
                    detail = document.createElement('dd');
                term.textContent = t(key);
                detail.textContent = value;
                return [term, detail];
            }),
        );
        showScreen('end');
        requestAnimationFrame(() => $('end').classList.add('show'));
    }

    function hideResults() {
        $('end').classList.remove('show');
    }

    /* ---------- 불러오기 ---------- */
    function showLoading(progress) {
        $('lb').style.width = `${progress * 96}%`;
    }

    function showReady() {
        $('load').style.display = 'none';
        $('start').disabled = false;
        I18n.bind($('start'), () => I18n.t('start'));
    }

    /* ---------- 주행 정보 ---------- */
    // 제트스키 계기판에 붙일, 살아 있는 텍스처
    function createDashTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 124;
        dash = canvas.getContext('2d');
        dashTexture = new THREE.CanvasTexture(canvas);
        dashTexture.colorSpace = THREE.SRGBColorSpace;
        return dashTexture;
    }

    function drawDash(kmh, rpm, boosting) {
        const g = dash;
        g.fillStyle = '#0a0206';
        g.fillRect(0, 0, 256, 124);
        g.textAlign = 'right';
        g.font = 'italic 900 84px Arial';
        g.fillStyle = '#2a0a10'; // 꺼져 있는 액정 칸
        g.fillText('188', 182, 90);
        g.fillStyle = '#ff4252';
        g.shadowColor = '#ff2030';
        g.shadowBlur = 14;
        g.fillText(kmh, 182, 90);
        g.shadowBlur = 0;
        g.font = '700 20px Arial';
        g.fillText('km/h', 240, 88);
        g.fillStyle = '#4aa8ff';
        for (let i = 0; i < 14; i++) {
            g.globalAlpha = i / 14 < rpm ? 1 : 0.18;
            g.fillRect(12 + i * 17, 104, 13, 11);
        }
        g.globalAlpha = 1;
        g.fillStyle = boosting ? '#fff' : '#ff4252';
        g.font = '900 20px Arial';
        g.fillText(boosting ? 'MAX' : 'ECO', 240, 40);
        dashTexture.needsUpdate = true;
    }

    function updateHud(dt, rpm) {
        hudTimer -= dt;
        if (hudTimer > 0) return;
        hudTimer = HUD_INTERVAL;
        const kmh = Math.round(player.speed * 3.6);
        const progress = (s) => `${clamp((s / Track.LENGTH) * 100, 0, 100)}%`;
        const section = Math.min(2, Math.floor(player.s / CONFIG.race.sectionLength));
        $('sv').textContent = kmh;
        $('time').textContent = Math.max(0, game.timeLeft).toFixed(1);
        $('time').classList.toggle('low', game.timeLeft < LOW_TIME);
        $('me').style.left = progress(player.s);
        $('rv').style.left = progress(rival.s);
        $('hu').style.transform = `scaleX(${player.hull / 100})`;
        $('hu').style.background = player.hull < LOW_HULL ? 'var(--red)' : '';
        $('bo').style.transform = `scaleX(${player.boost})`;
        $('zone').textContent = I18n.t('canyonNames')[section];
        drawDash(kmh, rpm, player.boosting);
    }

    return {
        $,
        showScreen,
        showHud,
        message,
        showMenu,
        showBest,
        showResults,
        hideResults,
        showLoading,
        showReady,
        createDashTexture,
        updateHud,
    };
})();

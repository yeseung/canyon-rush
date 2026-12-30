/* 한국어·영어 문구와 언어 전환 */
const I18n = (() => {
    const TEXT = {
        ko: {
            gameTitle: '협곡 질주',
            gameCanvas: '제트스키 게임 화면',
            languageToggle: '언어 전환',
            tagline: '붉은 제트스키를 쫓아 3km 밀림 협곡을 빠져나가라. 끝에는 30m 폭포와 바다가 기다린다.',
            loading: '협곡 만드는 중',
            start: '출발',
            webglError: 'WebGL2를 켜야 실행됩니다',
            steer: '방향',
            boost: '부스트',
            brake: '감속',
            brakeSteer: '감속·급선회',
            pause: '멈춤',
            touchSteer: '왼쪽 화면을 좌우로 밀어 방향 전환',
            autoAccelerate: '가속은 자동',
            clearCondition: '클리어 조건: 제한 시간 안에, 선체가 부서지기 전에 폭포에 도착하기',
            hull: '선체',
            mute: '소리 끄기',
            unmute: '소리 켜기',
            fromStart: '처음부터',
            tryAgain: '다시 도전',
            home: '처음 화면',
            continue: '계속하기',
            best: '최고 기록 {time} ({rank}등급)',
            rank: '등급',
            collision: '충돌!',
            jump: '점프 {seconds}초',
            swept: '물살에 밀려났다',
            closeCall: '아슬아슬!',
            hullBroken: '선체 파손',
            timeUp: '시간 초과',
            hullTip: '바위와 벽을 정면으로 받으면 크게 부서집니다. 비스듬히 스치면 버틸 수 있어요.',
            boostTip: '파란 링을 모아 부스트를 자주 쓰면 시간을 벌 수 있어요.',
            progress: '진행 {percent}%',
            restartCheckpoint: '{number}구간부터 다시',
            launch: '출발!',
            canyonNames: ['초록 협곡', '어둠의 급류', '빛의 출구'],
            canyonLegend: '협곡의 새 전설',
            madeItOut: '협곡을 빠져나왔다',
            rivalLegend: '한 번도 추월당한 적 없던 붉은 라이더가 처음으로 손을 들어 인사한다.',
            rivalWait: '붉은 라이더가 먼저 도착해 기다리고 있다. 추월하면 진짜 엔딩을 볼 수 있다.',
            record: '기록',
            bestSuffix: ' 최고 기록',
            rival: '라이벌',
            victory: '승리',
            defeat: '패배',
            topSpeed: '최고 속도',
            rings: '링',
            closeCalls: '아슬아슬',
            remainingHull: '남은 선체',
            countNear: '{count}회',
            gate: '{number}번 관문 통과 +{seconds}초',
            rivalOvertaken: '라이벌 추월!',
            rivalAhead: '라이벌이 앞섰다',
            dropAhead: '급류 낙하 주의',
            waterfall: '폭포다. 그대로 뛰어라!',
        },
        en: {
            gameTitle: 'Canyon Rush',
            gameCanvas: 'Jet ski game screen',
            languageToggle: 'Switch language',
            tagline: 'Chase the red jet ski through 3 km of jungle canyon. A 30 m waterfall and the sea await at the end.',
            loading: 'Building the canyon...',
            start: 'Start',
            webglError: 'Enable WebGL2 to play',
            steer: 'Steer',
            boost: 'Boost',
            brake: 'Brake',
            brakeSteer: 'Brake / sharp turn',
            pause: 'Pause',
            touchSteer: 'Swipe left or right on the left side to steer',
            autoAccelerate: 'Acceleration is automatic',
            clearCondition: 'Goal: reach the waterfall before time runs out or your hull breaks.',
            hull: 'Hull',
            mute: 'Mute sound',
            unmute: 'Turn sound on',
            fromStart: 'From the start',
            tryAgain: 'Try again',
            home: 'Main menu',
            continue: 'Resume',
            best: 'Best time {time} ({rank})',
            rank: 'Rank',
            collision: 'CRASH!',
            jump: 'Jump: {seconds}s',
            swept: 'Swept away by the current',
            closeCall: 'Close call!',
            hullBroken: 'Hull destroyed',
            timeUp: 'Time is up',
            hullTip: 'Head-on hits with rocks and walls cause heavy damage. Skim past them at an angle.',
            boostTip: 'Collect blue rings and use boost often to save time.',
            progress: 'Progress: {percent}%',
            restartCheckpoint: 'Retry from section {number}',
            launch: 'GO!',
            canyonNames: ['Green Canyon', 'Dark Rapids', 'Into the Light'],
            canyonLegend: 'Canyon legend',
            madeItOut: 'You made it out',
            rivalLegend: 'The red rider, never overtaken before, raises a hand to greet you for the first time.',
            rivalWait: 'The red rider got here first and is waiting. Overtake them to see the true ending.',
            record: 'Time',
            bestSuffix: ' New best!',
            rival: 'Rival',
            victory: 'Won',
            defeat: 'Lost',
            topSpeed: 'Top speed',
            rings: 'Rings',
            closeCalls: 'Close calls',
            remainingHull: 'Hull remaining',
            countNear: '{count}',
            gate: 'Checkpoint {number} cleared +{seconds}s',
            rivalOvertaken: 'Rival overtaken!',
            rivalAhead: 'The rival is ahead',
            dropAhead: 'Drop ahead',
            waterfall: 'Waterfall ahead. Keep going!',
        },
    };

    const bound = new Map(); // 요소 → 지금 보여 줄 문구를 만드는 함수
    let language = read(CONFIG.storage.language) === 'ko' ? 'ko' : 'en';

    function read(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }
    function write(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (e) {
            /* 저장이 막힌 환경 */
        }
    }

    // {name} 자리에 vars.name을 채운 문구
    function t(key, vars = {}) {
        const value = TEXT[language][key] || key;
        return typeof value === 'string' ? value.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '') : value;
    }

    // 상황에 따라 바뀌는 문구. 언어를 바꾸면 render를 다시 불러 새 언어로 보여 준다.
    function bind(element, render) {
        bound.set(element, render);
        element.textContent = render();
    }

    function apply() {
        document.documentElement.lang = language;
        document.title = t('gameTitle');
        document.querySelectorAll('[data-i18n]').forEach((el) => {
            el.textContent = t(el.dataset.i18n);
        });
        document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
            el.setAttribute('aria-label', t(el.dataset.i18nAria));
        });
        document.querySelectorAll('[data-language-toggle]').forEach((el) => {
            el.textContent = language === 'ko' ? 'English' : '한국어';
        });
        bound.forEach((render, el) => {
            el.textContent = render();
        });
    }

    function toggle() {
        language = language === 'ko' ? 'en' : 'ko';
        write(CONFIG.storage.language, language);
        apply();
    }

    return { t, bind, apply, toggle };
})();

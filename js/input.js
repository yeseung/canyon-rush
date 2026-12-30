/* 키보드·터치·버튼 입력 */
const input = { left: 0, right: 0, boost: 0, brake: 0, analog: 0 }; // analog: 터치로 민 정도 -1~1

const Input = (() => {
    const { $ } = UI;
    const KEYS = {
        ArrowLeft: 'left',
        KeyA: 'left',
        ArrowRight: 'right',
        KeyD: 'right',
        Space: 'boost',
        ShiftLeft: 'boost',
        ShiftRight: 'boost',
        ArrowUp: 'boost',
        KeyW: 'boost',
        ArrowDown: 'brake',
        KeyS: 'brake',
    };
    const DRAG_RANGE = 70; // 끝까지 꺾는 데 필요한 손가락 이동(px)
    let dragPointer = null,
        dragOrigin = 0;

    const isDriving = () => game.phase === Phase.PLAYING || game.phase === Phase.COUNTDOWN;
    const release = () => {
        input.left = input.right = input.boost = input.brake = 0;
    };

    function toggleMute() {
        Sound.toggleMute();
        updateMuteLabel();
    }
    const updateMuteLabel = () => I18n.bind($('bm'), () => I18n.t(Sound.isEnabled() ? 'mute' : 'unmute'));

    function bindKeyboard() {
        addEventListener('keydown', (e) => {
            if (e.code === 'KeyP' || e.code === 'Escape') {
                if (!e.repeat) Race.togglePause();
                return;
            }
            if (e.code === 'KeyM') {
                if (!e.repeat) toggleMute();
                return;
            }
            const action = KEYS[e.code];
            if (!action || !(isDriving() || game.phase === Phase.ENDING)) return;
            input[action] = 1;
            e.preventDefault();
        });
        addEventListener('keyup', (e) => {
            if (KEYS[e.code]) input[KEYS[e.code]] = 0;
        });
    }

    // 화면 왼쪽을 좌우로 밀어 조향한다
    function bindTouchSteering() {
        addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch') document.body.classList.add('touch');
            const onSteerSide = e.clientX < innerWidth * 0.55 && !e.target.closest('button');
            if (!isDriving() || !onSteerSide || e.pointerType === 'mouse') return;
            dragPointer = e.pointerId;
            dragOrigin = e.clientX;
        });
        addEventListener('pointermove', (e) => {
            if (e.pointerId !== dragPointer) return;
            const moved = e.clientX - dragOrigin;
            input.analog = clamp(moved / DRAG_RANGE, -1, 1);
            // 한도를 넘으면 기준점이 따라와, 되돌릴 때 바로 반응한다
            if (Math.abs(moved) > DRAG_RANGE) dragOrigin = e.clientX - Math.sign(moved) * DRAG_RANGE;
            $('knob').style.transform = `translateX(${input.analog * DRAG_RANGE}px)`;
        });
        const endDrag = (e) => {
            if (e.pointerId !== dragPointer) return;
            dragPointer = null;
            input.analog = 0;
            $('knob').style.transform = '';
        };
        addEventListener('pointerup', endDrag);
        addEventListener('pointercancel', endDrag);
    }

    function bindHoldButton(id, action) {
        const button = $(id);
        button.onpointerdown = (e) => {
            input[action] = 1;
            button.setPointerCapture(e.pointerId);
        };
        button.onpointerup = button.onpointercancel = () => {
            input[action] = 0;
        };
    }

    // 누른 뒤 포커스를 풀어야 Space(부스트)가 버튼을 다시 누르지 않는다
    function bindClick(element, action) {
        element.addEventListener('click', () => {
            action();
            element.blur();
        });
    }

    function init() {
        bindKeyboard();
        bindTouchSteering();
        bindHoldButton('pb', 'boost');
        bindHoldButton('pk', 'brake');
        bindClick($('bm'), toggleMute);
        bindClick($('bp'), () => Race.togglePause());
        bindClick($('start'), () => {
            Sound.init();
            Race.begin(0);
        });
        bindClick($('m2'), () => {
            Sound.resume();
            Race.begin(0);
        });
        bindClick($('again'), () => Race.begin(0));
        bindClick($('home'), () => Race.toTitle());
        updateMuteLabel();
        addEventListener('contextmenu', (e) => e.preventDefault());
        const pauseWhenAway = () => {
            if (game.phase === Phase.PLAYING) Race.togglePause();
        };
        addEventListener('blur', () => {
            release();
            pauseWhenAway();
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) pauseWhenAway();
        });
    }

    // 언어 버튼은 WebGL이 없어도 동작해야 하므로 따로 연결한다
    function initLanguageButtons() {
        document.querySelectorAll('[data-language-toggle]').forEach((button) => bindClick(button, I18n.toggle));
    }

    return { init, initLanguageButtons };
})();

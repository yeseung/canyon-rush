/* 시작점: 렌더러를 만들고, 협곡을 불러오고, 매 프레임을 돌린다 */
(() => {
    const MAX_FRAME = 0.05; // 한 프레임이 길어져도 이 이상은 진행하지 않는다(초)
    const LOAD_BUDGET = 30; // 불러오는 동안 화면이 멈추지 않도록 한 번에 쓰는 시간(ms)
    let renderer,
        lastFrame = 0;

    function createRenderer() {
        const created = new THREE.WebGLRenderer({
            canvas: UI.$('c'),
            antialias: false,
            powerPreference: 'high-performance',
            stencil: false,
        });
        created.autoClear = false;
        created.toneMapping = THREE.NoToneMapping; // 톤 보정은 후처리에서 한다
        created.outputColorSpace = THREE.LinearSRGBColorSpace;
        return created;
    }

    function step(realDt) {
        if (game.phase === Phase.PAUSED) return;
        const dt = Race.scaleTime(realDt);
        game.clock += dt;
        Terrain.uniforms.uTime.value = game.clock;
        Race.update(dt, realDt);
        Physics.update(dt);
        Rival.update(Math.min(dt, MAX_FRAME));
        Props.update(dt);
        Race.updateAfterPhysics(realDt);
        const waterfall = Spray.update(dt);
        Fireworks.update(dt);
        Particles.update(dt);
        Stage.update(dt, realDt, waterfall);
    }

    function draw(realDt) {
        Quality.resize();
        if (game.phase !== Phase.PAUSED) WakeMap.render(renderer, Math.min(realDt, MAX_FRAME) * game.timeScale);
        PostFx.render(renderer, Stage.scene, GameCamera.camera);
    }

    function frame(now) {
        requestAnimationFrame(frame);
        const elapsed = (now - lastFrame) / 1000 || 0.016,
            dt = Math.min(MAX_FRAME, elapsed);
        lastFrame = now;
        if (debug.hold) return;
        step(dt);
        draw(dt);
        Quality.adapt(Math.min(elapsed, 0.12));
    }

    function load(index = 0) {
        const started = performance.now();
        while (index < World.CHUNK_COUNT && performance.now() - started < LOAD_BUDGET) World.buildChunk(index++);
        UI.showLoading(index / World.CHUNK_COUNT);
        if (index < World.CHUNK_COUNT) setTimeout(load, 0, index);
        else start();
    }

    function start() {
        World.buildLagoon();
        Quality.resize(true);
        Race.toTitle();
        step(0.016);
        draw(0.016); // 버튼이 켜지기 전에 배경을 먼저 보여 준다
        UI.showReady();
        requestAnimationFrame((now) => {
            lastFrame = now - 16;
            frame(now);
        });
    }

    // 주소 끝에 #debug를 붙이면 콘솔에서 canyonDebug로 상태를 보고 한 프레임씩 넘길 수 있다
    const debug = { hold: false, game, player, rival, input, step, draw, begin: Race.begin };
    if (location.hash === '#debug') window.canyonDebug = debug;

    function init() {
        I18n.apply();
        Input.initLanguageButtons();
        I18n.bind(UI.$('start'), () => I18n.t('loading'));
        try {
            renderer = createRenderer();
        } catch (e) {
            I18n.bind(UI.$('start'), () => I18n.t('webglError'));
            return;
        }
        if (Quality.isMobile) document.body.classList.add('touch');
        Quality.init(renderer);
        World.init(Stage.scene, { foliagePerChunk: Quality.foliagePerChunk });
        Particles.init(Stage.scene);
        WakeMap.init();
        PostFx.init({ antialias: !Quality.isMobile });
        Stage.init(renderer);
        Input.init();
        load();
    }
    init();
})();

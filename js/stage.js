/* 장면 구성: 조명과 안개, 두 대의 제트스키, 분위기와 소리의 변화 */
const Stage = (() => {
    const scene = new THREE.Scene();
    const { uniforms } = Terrain;
    const sun = new THREE.DirectionalLight(0xbfe0ff, 1.5),
        ambient = new THREE.HemisphereLight(0x9fd0ff, 0x17301f, 0.5);
    let renderer,
        playerSki,
        rivalSki,
        rpm = 0,
        wasBoosting = false;

    // 금속에 비칠 주변: 어두운 숲 벽과 푸른 하늘 틈
    function createEnvironment() {
        const room = new THREE.Scene();
        room.background = new THREE.Color(0.012, 0.03, 0.028);
        const panels = [
            // [위치, 크기, 색]
            [
                [0, 9, -2],
                [5, 0.1, 20],
                [2.6, 4.6, 7.5],
            ],
            [
                [-9, 2, -4],
                [0.1, 7, 9],
                [0.05, 0.2, 0.1],
            ],
            [
                [9, 3, -3],
                [0.1, 6, 6],
                [0.25, 0.5, 0.25],
            ],
            [
                [0, -6, 0],
                [30, 0.1, 30],
                [0.05, 0.09, 0.13],
            ],
            [
                [3.5, 5, -8],
                [1.2, 3, 0.1],
                [2, 3.2, 4.5],
            ],
            [
                [-4, 4, 7],
                [3, 2, 0.1],
                [1, 1.8, 2.8],
            ],
        ];
        for (const [position, size, color] of panels) {
            const panel = new THREE.Mesh(
                new THREE.BoxGeometry(...size),
                new THREE.MeshBasicMaterial({ color: new THREE.Color(...color) }),
            );
            panel.position.set(...position);
            room.add(panel);
        }
        return new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture;
    }

    function init(targetRenderer) {
        renderer = targetRenderer;
        scene.environment = createEnvironment();
        scene.fog = new THREE.FogExp2(0x000000, 0.009);
        scene.add(sun, sun.target, ambient);
        playerSki = SkiModel.create({ color: 0x1a5cff, vest: 0x1f6dff, helmet: 0xf2f6ff, screenTexture: UI.createDashTexture() });
        rivalSki = SkiModel.create({ color: 0xe3261a, vest: 0x111318, helmet: 0xe3261a });
        scene.add(playerSki.group, rivalSki.group);
        playerSki.group.traverse((node) => {
            if (!node.isMesh) return;
            node.material.fog = false;
            node.frustumCulled = false;
        });
        Props.init(scene);
        Fireworks.init(scene);
    }

    function poseSkis() {
        playerSki.group.position.set(player.x, player.y + 0.12, player.z);
        playerSki.group.rotation.set(player.pitch, -player.yaw, player.roll, 'YXZ');
        playerSki.pose(player.steer, !game.outside);
        rivalSki.group.position.set(rival.x, rival.y, rival.z);
        rivalSki.group.rotation.set(rival.pitch, -rival.yaw, rival.roll, 'YXZ');
        rivalSki.pose(clamp(-rival.roll * 1.4, -1, 1), false);
        playerSki.group.updateMatrixWorld(true);
    }

    // 어두운 구간, 햇빛, 출구의 노을에 따라 빛과 안개를 바꾼다
    function updateAtmosphere() {
        const { s } = player,
            { outside } = game,
            open = outside || s > Track.LENGTH;
        const dark = Track.darkness(s),
            sunny = Track.sunlight(s),
            exit = smoothstep(Track.LENGTH - 280, Track.LENGTH, s),
            warm = Math.max(sunny, exit);
        const fog = uniforms.uFog.value;
        fog.setRGB(
            lerp(0.035, 0.018, dark) + exit * 0.2,
            lerp(0.09, 0.05, dark) + exit * 0.12,
            lerp(0.075, 0.055, dark) + exit * 0.06,
        );
        uniforms.uFogD.value = open ? 0.0012 : lerp(lerp(0.0105, 0.0145, dark), 0.007, exit);
        scene.fog.color.copy(fog);
        scene.fog.density = open ? 0.0009 : 0.0095;

        sun.position.set(player.x + 4, player.y + 14, player.z + (outside ? -18 : 5));
        sun.target.position.set(player.x, player.y, player.z);
        const dapple = 0.65 + 0.35 * Math.sin(s * 0.9) * Math.sin(s * 0.37); // 나뭇잎 사이로 어른거리는 빛
        sun.intensity = outside ? 3.2 : 0.7 + sunny * 2.6 * dapple - dark * 0.35 + exit * 2;
        sun.color.setRGB(lerp(0.72, 1, warm), lerp(0.88, 0.92, sunny) - exit * 0.1, lerp(1, 0.75, warm));
        ambient.intensity = outside ? 1.1 : 0.45 - 0.2 * dark + sunny * 0.35;
        const spray = (shade, dim, lit, glow) => lerp(lerp(shade, dim, dark), lit, sunny * 0.6) + exit * glow;
        Particles.setLight(spray(0.42, 0.27, 0.85, 0.6), spray(0.62, 0.42, 0.95, 0.32), spray(0.88, 0.62, 1, 0.1));
        return exit;
    }

    function engineTarget() {
        if (game.phase === Phase.COUNTDOWN) return 0.18 + (game.countdown < 2 ? 0.25 + 0.2 * Math.sin(game.clock * 14) : 0); // 출발 전 공회전
        if (player.crashed) return 0.05;
        if (game.outside) return 0.3;
        if (!player.inWater) return 1;
        return clamp(player.speed / 40, 0.15, 0.92) + (player.boosting ? 0.12 : 0);
    }

    function updateSound(dt, realDt, waterfall) {
        const { speed } = player,
            dx = rival.x - player.x,
            dz = rival.z - player.z,
            distance = Math.hypot(dx, dz);
        rpm = follow(rpm, engineTarget(), 8, dt);
        Sound.update({
            rpm,
            waterfall,
            speed: Math.min(1.2, speed / 40),
            boosting: player.boosting,
            airborne: !player.inWater,
            carve: Math.min(1, player.carve),
            rapid: Track.roughAt(player.s) * Math.min(1, speed / 20),
            underwater: screenFx.underwater > 0,
            rivalNear: clamp(1 - distance / 70, 0, 1),
            rivalSpeed: rival.speed / 30,
            rivalPan: clamp((dx * Math.cos(player.yaw) + dz * Math.sin(player.yaw)) / (distance + 4), -1, 1),
        });
        const isCalm = game.phase === Phase.TITLE || game.phase === Phase.COUNTDOWN;
        const section = Math.floor(player.s / CONFIG.race.sectionLength);
        Music.update(isCalm ? 0 : Math.min(3, 1 + section + (game.timeLeft < 10 ? 1 : 0)));
        if (game.phase === Phase.TITLE && Math.random() < realDt * 0.5) Sound.bird();
        if (player.boosting && !wasBoosting) Sound.boost();
        wasBoosting = player.boosting;
    }

    function updateLook(exit) {
        const { outside, reduceMotion: calm, phase, clock } = game,
            fx = screenFx;
        const lowHull = player.hull < 30 && phase === Phase.PLAYING ? 0.25 + 0.15 * Math.sin(clock * 7) : 0;
        PostFx.setLook({
            time: clock % 50,
            aspect: GameCamera.camera.aspect,
            fade: fx.fade,
            hurt: fx.hurt + lowHull,
            motionBlur: calm || outside ? 0 : clamp(player.speed / 36, 0, 1.2) * (player.boosting ? 1.6 : 1) + 0.05,
            wet: outside ? fx.wet * 0.4 : fx.wet,
            flash: calm ? fx.flash * 0.3 : fx.flash,
            barrel: outside ? 0.03 : 0.2,
            bloom: outside ? 0.5 : lerp(1, 0.42, exit),
            underwater: Math.min(1, fx.underwater * 6),
            saturation: phase === Phase.FAILED ? Math.max(0.1, 1.12 - game.phaseTime * 0.8) : 1.14,
        });
        const origin = GameCamera.getRayOrigin();
        PostFx.setRayOrigin(origin.x, origin.y);
    }

    // dt는 게임 시간, realDt는 실제 시간
    function update(dt, realDt, waterfall) {
        poseSkis();
        GameCamera.update(dt, playerSki);
        World.updateVisibility(player.s, game.outside);
        const exit = updateAtmosphere();
        updateSound(dt, realDt, waterfall);
        decayScreenFx(realDt);
        updateLook(exit);
        UI.updateHud(realDt, rpm);
    }

    function setCheer(playerCheer, rivalCheer) {
        playerSki.cheer = playerCheer;
        rivalSki.cheer = rivalCheer;
    }

    return { scene, init, setCheer, update };
})();

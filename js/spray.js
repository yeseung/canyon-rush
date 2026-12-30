/* 달릴 때 생기는 물보라와 거품 */
const Spray = (() => {
    const { MIST, DROPLET } = Particles;
    const PLAYER_LIFT = 0.12;
    const spot = {};
    let playerDebt = 0,
        rivalDebt = 0; // 아직 내보내지 못한 입자 수
    const chance = (ratePerSecond, dt) => Math.random() < dt * ratePerSecond;
    const pickType = (mistShare) => (Math.random() < mistShare ? MIST : DROPLET);

    function sprayFromHull(dt, speed) {
        const sin = Math.sin(player.yaw),
            cos = Math.cos(player.yaw),
            { carve } = player;
        playerDebt += dt * (70 + carve * 330) * Math.min(1.4, speed / 30) * Particles.amount;
        while (playerDebt > 1) {
            playerDebt--;
            let side = randomSide();
            const isSheet = Math.random() < carve * 0.8; // 선회 바깥쪽으로 솟는 큰 물막
            if (isSheet) side = Math.sign(player.slip) || Math.sign(-player.steer) || 1;
            const forward = -0.2 + Math.random() * 1.5,
                power = isSheet ? 1 : 0.45;
            const outward = (2.5 + Math.random() * 5.5) * power * (1 + carve * 0.5),
                carry = 0.55 + Math.random() * 0.3,
                type = pickType(0.55);
            Particles.emit({
                x: player.x + sin * forward + cos * side * 0.62,
                y: player.y + PLAYER_LIFT,
                z: player.z - cos * forward + sin * side * 0.62,
                vx: player.vx * carry + cos * side * outward,
                vy: (1.5 + Math.random() * 4.2) * power * (1 + carve * 0.35),
                vz: player.vz * carry + sin * side * outward,
                size: type === DROPLET ? 0.35 + Math.random() * 0.7 * power + 0.2 : 0.55 + Math.random() * 0.9 * power,
                life: 0.35 + Math.random() * 0.55,
                alpha: type === DROPLET ? 0.75 : 0.34 * power + 0.1,
                type,
            });
        }
        for (const side of [-1, 1])
            if (chance(32, dt))
                WakeMap.addRipple(
                    player.s + 0.8,
                    player.lat + side * 0.75,
                    side * (0.8 + Math.random() * 0.5 + carve * 0.6),
                    0.95,
                );
        for (let i = 0; i < 4; i++) WakeMap.addSplat(player.s - 1 - i * 0.9, player.lat + spread(0.8), 1.8 + carve, 1.35);
        if (game.outside || player.boosting) sprayRoosterTail(sin, cos);
        if (!game.outside && chance(carve * 3 + speed * 0.02 + Track.roughAt(player.s), dt)) raise('wet', 0.055, 0.75);
    }

    function sprayRoosterTail(sin, cos) {
        for (let i = 0; i < 3; i++)
            Particles.emit({
                x: player.x - sin * 1.6,
                y: player.y + 0.1,
                z: player.z + cos * 1.6,
                vx: player.vx * 0.35 - sin * 3 + spread(3),
                vy: 3 + Math.random() * 5,
                vz: player.vz * 0.35 + cos * 3 + spread(3),
                size: 0.7 + Math.random(),
                life: 0.7,
                alpha: 0.5,
                type: Math.random() < 0.5 ? DROPLET : MIST,
            });
    }

    function sprayFromRival(dt) {
        const sin = Math.sin(rival.yaw),
            cos = Math.cos(rival.yaw),
            { speed } = rival,
            eye = GameCamera.camera.position;
        if (Math.hypot(rival.x - eye.x, rival.z - eye.z) < 150) {
            rivalDebt += dt * 150 * Particles.amount * Math.min(1, speed / 25);
            while (rivalDebt > 1) {
                rivalDebt--;
                const fromTail = Math.random() < 0.6,
                    side = randomSide(),
                    type = pickType(0.5);
                if (fromTail)
                    Particles.emit({
                        x: rival.x - sin * 1.6,
                        y: rival.y + 0.2,
                        z: rival.z + cos * 1.6,
                        vx: sin * speed * 0.45 + spread(3),
                        vy: 3 + Math.random() * 4.5,
                        vz: -cos * speed * 0.45 + spread(3),
                        size: 0.9 + Math.random() * 1.3,
                        life: 0.5 + Math.random() * 0.5,
                        alpha: 0.42,
                        type,
                    });
                else
                    Particles.emit({
                        x: rival.x + cos * side * 0.6,
                        y: rival.y + 0.1,
                        z: rival.z + sin * side * 0.6,
                        vx: sin * speed * 0.6 + cos * side * 5,
                        vy: 1.5 + Math.random() * 3,
                        vz: -cos * speed * 0.6 + sin * side * 5,
                        size: 0.7 + Math.random() * 0.9,
                        life: 0.5,
                        alpha: 0.42,
                        type,
                    });
            }
        }
        const lat = Rival.lateral();
        for (let i = 0; i < 5; i++) WakeMap.addSplat(rival.s - 0.8 - i, lat + spread(1), 2.7, 1.5);
        for (const side of [-1, 1])
            if (chance(38, dt)) WakeMap.addRipple(rival.s, lat + side * 0.7, side * (0.8 + Math.random() * 0.7), 1.15);
    }

    // 바위에 부딪혀 갈라지는 물
    function foamAroundRocks(dt) {
        for (const { s, lat, r, x, y, z } of World.rocks) {
            const ahead = s - player.s;
            if (ahead < -6 || ahead > 120) continue;
            WakeMap.addSplat(s - r * 0.7, lat, r * 2.2, 1.0 + Math.random() * 0.4);
            for (let i = 1; i < 7; i++)
                WakeMap.addSplat(
                    s + r * 0.6 + i * 1.1,
                    lat + Math.sin(game.clock * 3 + i) * 0.35 * i * 0.4,
                    r * 1.9 * (1 - i * 0.08),
                    1.15 - i * 0.13,
                );
            if (ahead >= 60 || !chance(14 * Particles.amount, dt)) continue;
            const heading = Track.headingAt(s);
            Particles.emit({
                x: x - Math.sin(heading) * r,
                y: y + 0.3,
                z: z + Math.cos(heading) * r,
                vx: spread(3),
                vy: 2 + Math.random() * 2.5,
                vz: spread(3),
                size: 0.8,
                life: 0.6,
                alpha: 0.4,
                type: DROPLET,
            });
        }
    }

    // 벽 폭포의 물안개. 가장 가까운 폭포의 소리 크기(0~1)를 돌려준다
    function mistFromWallFalls(dt) {
        let loudness = 0;
        for (const { s, lat, width, x, y, z } of World.falls) {
            const ahead = s - player.s;
            if (ahead < -25 || ahead > 90) continue;
            loudness = Math.max(loudness, 1 - Math.abs(ahead) / 45);
            WakeMap.addSplat(s + spread(width), lat + spread(2), 3.5, 1.6);
            if (chance(50 * Particles.amount, dt))
                Particles.emit({
                    x: x + spread(4),
                    y: y + 0.4,
                    z: z + spread(4),
                    vx: spread(4),
                    vy: 1.5 + Math.random() * 3,
                    vz: spread(4),
                    size: 1.6 + Math.random() * 2,
                    life: 1.1,
                    alpha: 0.2,
                    type: MIST,
                });
            const isUnder = Math.abs(ahead) < width * 0.6 && Math.abs(player.lat - lat) < 2.6;
            if (isUnder && player.s < Track.LENGTH) {
                raise('wet', dt * 4);
                screenFx.underwater = Math.max(screenFx.underwater, 0.06);
            }
        }
        return loudness;
    }

    function mistFromDrops(dt) {
        for (const [at] of Track.DROPS) {
            const ahead = at - player.s;
            if (ahead <= -5 || ahead >= 80 || !chance(45 * Particles.amount, dt)) continue;
            Track.toWorld(at + 3 + Math.random() * 3, spread(13), spot);
            Particles.emit({
                x: spot.x,
                y: spot.y + 0.4,
                z: spot.z,
                vx: spread(2),
                vy: 1.5 + Math.random() * 2.5,
                vz: spread(2),
                size: 1.2 + Math.random() * 1.4,
                life: 0.8,
                alpha: 0.26,
                type: Math.random() < 0.4 ? DROPLET : MIST,
            });
        }
    }

    // 마지막 대폭포. 소리 크기를 돌려준다
    function mistFromGreatFall() {
        const { LENGTH } = Track,
            { exit } = Lagoon;
        if (player.s <= LENGTH - 260) return 0;
        if (player.s > LENGTH - 30)
            for (let i = 0; i < 4 * Particles.amount; i++)
                Particles.emit({
                    x: exit.x + spread(22),
                    y: exit.seaLevel + 3 + Math.random() * 2,
                    z: exit.z - 10 - Math.random() * 5,
                    vx: spread(5),
                    vy: 3 + Math.random() * 6,
                    vz: -3 - Math.random() * 6,
                    size: 5 + Math.random() * 7,
                    life: 1.8,
                    alpha: 0.16,
                    type: MIST,
                    grow: 3,
                });
        return game.outside ? 0.8 * clamp(1 - (player.s - LENGTH) / 260, 0.12, 1) : smoothstep(LENGTH - 260, LENGTH, player.s);
    }

    // 들려야 할 폭포 소리의 크기(0~1)를 돌려준다
    function update(dt) {
        const speed = player.speed;
        if (player.inWater && speed > 4) sprayFromHull(dt, speed);
        if (rival.inWater && rival.speed > 5) sprayFromRival(dt);
        foamAroundRocks(dt);
        const wallFalls = mistFromWallFalls(dt);
        mistFromDrops(dt);
        return Math.max(wallFalls, mistFromGreatFall());
    }

    return { update };
})();

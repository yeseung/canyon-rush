/* 앞서가는 붉은 라이더 */
const Rival = (() => {
    const { cruise, targetGap, finalSprint } = CONFIG.rival;
    const LOOK_AHEAD = 16,
        GRAVITY = CONFIG.physics.gravity;
    const river = {},
        spot = {};

    // 거리를 두고 달리되, 뒤처지면 따라붙고 너무 앞서면 기다린다
    function chooseSpeed() {
        const gap = rival.s - player.s;
        if (game.phase === Phase.COUNTDOWN) return 0;
        if (game.phase === Phase.FAILED) return 26;
        if (game.phase === Phase.TITLE) return player.speed + (targetGap - gap) * 0.4;
        if (game.phase === Phase.PLAYING && rival.s > Track.LENGTH - 480) return finalSprint;
        return cruise + clamp((targetGap - gap) * 0.18, -7, 6.3);
    }

    function followRiver(dt) {
        rival.speed = follow(rival.speed, chooseSpeed(), 1.5, dt);
        let lat = Autopilot.chooseLat(rival.s, rival.lat, 34);
        const besidePlayer = Math.abs(player.s - rival.s) < 7 && Math.abs(player.lat - lat) < 2;
        if (besidePlayer) lat += player.lat > 0 ? -2.4 : 2.4;
        Track.at(rival.s, river);
        lat = clamp(lat, -river.left + 1.6, river.right - 1.6);
        const curvature = (Track.headingAt(rival.s + LOOK_AHEAD) - river.heading) / LOOK_AHEAD;
        const drift = clamp((lat - rival.lat) * 1.6, -7, 7);
        rival.lat += drift * dt;
        rival.latRate = lerp(rival.latRate, drift, dt * 5);
        rival.s += rival.speed * dt;
        rival.roll = lerp(rival.roll, clamp(-curvature * rival.speed * 0.55 - rival.latRate * 0.05, -0.65, 0.65), dt * 4);
        rival.yaw = Track.headingAt(rival.s) + Math.atan2(rival.latRate, Math.max(8, rival.speed));
        Track.toWorld(rival.s, rival.lat, spot);
        rival.x = spot.x;
        rival.z = spot.z;
    }

    // 폭포를 넘은 뒤에는 바다에서 천천히 돈다
    function cruiseAtSea(dt) {
        if (rival.timeAtSea === 0) rival.yaw = 0;
        rival.timeAtSea += dt;
        const isSettled = rival.timeAtSea > 3;
        rival.speed = lerp(rival.speed, rival.timeAtSea < 2 ? 30 : 9, dt * 0.9);
        if (isSettled) rival.yaw -= dt * 0.16;
        rival.x += Math.sin(rival.yaw) * rival.speed * dt;
        rival.z -= Math.cos(rival.yaw) * rival.speed * dt;
        rival.roll = lerp(rival.roll, isSettled ? 0.2 : 0, dt);
        rival.s = Track.LENGTH + (Lagoon.exit.z - rival.z);
    }

    function float(dt, atSea) {
        const lat = lateral(atSea),
            level = Track.waterHeight(rival.s, lat, game.clock);
        rival.vy -= GRAVITY * dt;
        rival.y += rival.vy * dt;
        rival.inWater = rival.y <= level + 0.02;
        if (rival.y < level) {
            if (rival.vy < -7 && rival.wasAirborne) Particles.burst(rival.x, level, rival.z, { count: 50, speed: 8, size: 1.4 });
            rival.vy = Math.max(rival.vy, (level - rival.y) * 9);
            rival.y = lerp(rival.y, level, 0.25);
        }
        rival.wasAirborne = !rival.inWater;
        const slope = (Track.waterHeight(rival.s + 1.2, lat, game.clock) - Track.waterHeight(rival.s - 1, lat, game.clock)) / 2.2;
        const pitch = atSea ? 0.05 : clamp(slope, -0.4, 0.4) + 0.05;
        rival.pitch = lerp(rival.pitch, rival.inWater ? pitch : -0.12, dt * 8);
    }

    // 강에서는 중심선, 바다에서는 폭포를 기준으로 한 옆 거리
    const lateral = (atSea = Track.isPastFall(rival.s)) => (atSea ? rival.x - Lagoon.exit.x : rival.lat);

    function update(dt) {
        const atSea = Track.isPastFall(rival.s);
        if (atSea) cruiseAtSea(dt);
        else followRiver(dt);
        float(dt, atSea);
    }

    return { update, lateral };
})();

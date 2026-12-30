/* 장애물을 피해 갈 길을 고른다. 라이벌과 타이틀 화면의 자동 주행이 쓴다. */
const Autopilot = (() => {
    const point = {},
        target = {};

    // s에서 distance 앞까지 살펴 가장 나은 lat을 고른다
    function chooseLat(s, lat, distance) {
        let best = 0,
            bestCost = Infinity;
        for (let candidate = -8; candidate <= 8; candidate += 0.8) {
            let cost = Math.abs(candidate - lat) * 0.12;
            for (let ahead = 6; ahead <= distance; ahead += 8) {
                Track.at(s + ahead, point);
                const outside = Math.max(0, candidate - (point.right - 2.4), -(point.left - 2.4) - candidate);
                cost += outside * (ahead < 26 ? 3 : 1.2) + Math.abs(candidate - Track.centerLat(point)) * 0.035;
            }
            const avoid = (obstacle, behind, clearance) => {
                const ahead = obstacle.s - s;
                if (ahead <= -behind || ahead >= distance + 8) return;
                const gap = Math.abs(obstacle.lat - candidate) - clearance;
                if (gap < 0) cost += 5 - gap * 4;
            };
            for (const rock of World.rocks) avoid(rock, 1.5, rock.r + 1.9);
            for (const log of World.logs) avoid(log, 2, log.length * 0.5 + 1.5);
            if (cost < bestCost) {
                bestCost = cost;
                best = candidate;
            }
        }
        return best;
    }

    // 플레이어를 대신한 조향값(-1~1)
    function steer() {
        const speed = player.speed,
            s = player.s + Math.max(8, speed * 0.42);
        const wanted = chooseLat(player.s, player.lat, speed * 1.35);
        Track.at(s, point);
        Track.toWorld(s, clamp(wanted, -point.left + 2, point.right - 2), target);
        const course = speed > 6 ? Math.atan2(player.vx, -player.vz) * 0.6 + player.yaw * 0.4 : player.yaw;
        return clamp(wrapAngle(Math.atan2(target.x - player.x, -(target.z - player.z)) - course) * 3, -1, 1);
    }

    return { chooseLat, steer };
})();

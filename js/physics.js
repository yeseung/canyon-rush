/* 플레이어 제트스키의 물리. 고정 간격(120Hz)으로 계산한다. */
const Physics = (() => {
    const P = CONFIG.physics;
    const HIT_COOLDOWN = 0.35,
        STUCK_SPEED = 4,
        STUCK_TIME = 0.9;
    const river = {},
        spot = {},
        near = {};
    let accumulator = 0,
        hitCooldown = 0,
        closeCallCooldown = 0,
        stuckTime = 0;

    /* ---------- 충돌 결과 ---------- */
    function takeHit(impact, damageScale) {
        player.lastHitAt = game.clock;
        if (hitCooldown > 0 || game.phase !== Phase.PLAYING) return;
        hitCooldown = HIT_COOLDOWN;
        const damage = Math.min(P.damage.max, Math.max(0, impact - 3.5) * damageScale * 0.75);
        player.hull = Math.max(0, player.hull - damage);
        game.stats.hits++;
        game.ringCombo = 0;
        raise('shake', impact * 0.06);
        raise('hurt', damage * 0.045);
        raise('wet', 0.3);
        Sound.crash(clamp(impact / 14, 0.25, 1));
        if (damage > 9) UI.message(I18n.t('collision'), 'warn');
        if (player.hull <= 0) Race.fail('hull');
    }

    function closeCall(cooldown) {
        closeCallCooldown = cooldown;
        game.stats.closeCalls++;
        addBoost(0.12);
        UI.message(I18n.t('closeCall'));
        Sound.closeCall();
    }
    const canCloseCall = () => closeCallCooldown <= 0 && game.phase === Phase.PLAYING;

    /* ---------- 물과 공기 ---------- */
    // 뱃머리·꼬리·좌우의 수면 높이
    function sampleWater(atSea) {
        const height = (forward, side) => Track.waterHeight(player.s + forward, player.lat + side, game.clock);
        const bow = height(1.25, 0),
            stern = height(-1.1, 0),
            left = height(0.1, -0.6),
            right = height(0.1, 0.6);
        return {
            bow,
            stern,
            left,
            right,
            level: (bow + stern + left + right) / 4,
            slope: atSea ? 0 : (height(0.7, 0) - height(-0.7, 0)) / 1.4,
        };
    }

    function chooseThrottle(atSea, braking) {
        if (game.phase === Phase.COUNTDOWN || player.crashed) return 0;
        if (atSea) return 0.28;
        return braking ? 0.12 : 1;
    }

    function updateBoost(dt, throttle, atSea) {
        const wanted = game.autopilot ? !atSea && player.boost > 0.3 : input.boost;
        player.boosting = Boolean(wanted) && player.boost > 0 && throttle === 1;
        if (player.boosting) player.boost = Math.max(0, player.boost - dt * P.boostDrain);
    }

    // 물길을 따라가도록 돕는 회전 속도. 플레이어가 꺾을수록 약해진다.
    function steeringAssist(forward, authority) {
        const toRiver = wrapAngle(Track.headingAt(player.s + 7) - player.yaw);
        const curvature = (Track.headingAt(player.s + 5) - Track.headingAt(player.s + 1)) / 4;
        return (clamp(toRiver, -0.8, 0.8) * 2.3 * (1 - Math.abs(player.steer) * 0.6) + forward * curvature * 0.45) * authority;
    }

    // motion = { forward, side }: 보트 방향으로 나눈 속도. 이 함수가 갱신한다.
    function driveOnWater(dt, motion, water, submersion, braking, atSea) {
        const speed = motion.speed,
            throttle = chooseThrottle(atSea, braking);
        updateBoost(dt, throttle, atSea);
        const thrust = player.boosting ? P.boostThrust : P.thrust * throttle,
            f = motion.forward;
        motion.forward +=
            (thrust - Math.sign(f) * f * f * P.drag - f * 0.05 - (braking ? f * 0.75 : 0) - water.slope * P.gravity) * dt;

        // 옆미끄러짐을 줄이고, 그 힘의 일부를 앞으로 돌린다
        const grip = braking ? 2.2 : P.grip + (player.boosting ? 0.8 : 0),
            lost = motion.side * (1 - Math.exp(-grip * dt));
        motion.side -= lost;
        motion.forward += Math.abs(lost) * 0.42;

        const authority = Math.min(1, speed / 9) * (braking ? 1.45 : 1) * (1 - 0.22 * Math.min(1, speed / 42));
        const assisted = !atSea && (game.phase === Phase.PLAYING || game.autopilot);
        const turn = player.steer * P.turnRate * authority + (assisted ? steeringAssist(motion.forward, authority) : 0);
        player.yawRate = follow(player.yawRate, turn, 7, dt);

        // 부력: 잠긴 만큼 밀어 올리고 수면의 움직임을 따라간다
        const surfaceSpeed = atSea
            ? 0
            : -Math.sin(player.s * 0.35 - game.clock * 1.7) * 0.2 * river.rough + water.slope * motion.forward;
        player.vy += (Math.min(46, submersion * 62) - P.gravity - (player.vy - surfaceSpeed) * 7.5) * dt;
        return surfaceSpeed;
    }

    function flyThroughAir(dt) {
        player.boosting = false;
        player.airTime += dt;
        player.vy -= P.gravity * dt;
        player.yawRate += (player.steer * 0.9 - player.yawRate) * dt * 2.2;
    }

    function land(surfaceSpeed, waterLevel, sin, cos) {
        const airTime = player.airTime;
        player.airTime = 0;
        if (airTime <= 0.22) return;
        const strength = clamp(Math.max(0, surfaceSpeed - player.vy) / 9, 0.15, 1.6);
        Sound.splash(strength);
        raise('shake', strength * 0.5);
        raise('wet', strength * 0.6);
        if (strength > 0.55) screenFx.underwater = 0.28 * Math.min(1, strength);
        Particles.burst(player.x + sin * 1.2, waterLevel + 0.1, player.z - cos * 1.2, {
            count: 90 * strength,
            speed: 7 * strength + 2,
            vx: player.vx * 0.75,
            vz: player.vz * 0.75,
            size: 1.3,
        });
        for (const side of [-1, 1])
            for (let i = 0; i < 8; i++) WakeMap.addRipple(player.s - i * 0.3, player.lat + side * 0.8, side * (1 + i * 0.12), 1);
        if (airTime > 0.5 && game.phase === Phase.PLAYING) {
            game.stats.airTime += airTime;
            addBoost(0.18);
            UI.message(I18n.t('jump', { seconds: airTime.toFixed(1) }));
        }
    }

    function tilt(dt, water, speed, braking) {
        const { inWater } = player;
        const pitchTarget = inWater
            ? clamp(Math.atan2(water.bow - water.stern, 2.35), -0.5, 0.5) +
              (player.boosting ? 0.12 : 0.045) -
              (braking ? 0.05 : 0)
            : clamp(player.vy * 0.028, -0.42, 0.25);
        player.pitchRate += ((pitchTarget - player.pitch) * (inWater ? 85 : 14) - player.pitchRate * (inWater ? 11 : 5)) * dt;
        player.pitch += player.pitchRate * dt;
        const rollTarget =
            (inWater ? Math.atan2(water.right - water.left, 1.2) * 0.8 : 0) -
            player.steer * 0.5 * Math.min(1, speed / 12) -
            player.yawRate * 0.1;
        player.rollRate += ((rollTarget - player.roll) * (inWater ? 70 : 20) - player.rollRate * (inWater ? 12 : 6)) * dt;
        player.roll += player.rollRate * dt;
    }

    /* ---------- 충돌 ---------- */
    function collideWithWalls(dt, speed) {
        Track.project(player.x, player.z, player.s, spot);
        Track.at(spot.s, near);
        const side = spot.lat < 0 ? -1 : 1,
            limit = (side < 0 ? near.left : near.right) - 0.95,
            room = limit - Math.abs(spot.lat);
        const outX = Math.cos(near.heading) * side,
            outZ = Math.sin(near.heading) * side; // 벽을 향하는 방향
        if (room < 0) {
            player.x += outX * room;
            player.z += outZ * room;
            const impact = player.vx * outX + player.vz * outZ;
            if (impact <= 0) return;
            player.vx = (player.vx - outX * impact * 1.38) * 0.985;
            player.vz = (player.vz - outZ * impact * 1.38) * 0.985;
            player.yaw += clamp(near.heading - player.yaw, -0.5, 0.5) * 0.22 - side * 0.04;
            player.yawRate = -side * 0.6;
            if (impact > 2.2) {
                takeHit(impact, P.damage.wall);
                Particles.burst(player.x + outX, player.y + 0.3, player.z + outZ, {
                    count: 26,
                    speed: 5,
                    vx: player.vx * 0.5,
                    vz: player.vz * 0.5,
                });
            }
            return;
        }
        if (!player.inWater) return;
        // 벽 가까이에서는 되밀리는 물살이 받쳐 준다
        if (room < 1.9) {
            const push = (1.9 - limit + Math.abs(spot.lat)) * 17 * dt * Math.min(1, speed / 20);
            player.vx -= outX * push;
            player.vz -= outZ * push;
            player.yawRate += clamp(near.heading - player.yaw, -0.4, 0.4) * dt * 9;
        }
        if (room < 0.75 && speed > 24 && canCloseCall()) closeCall(2.2);
    }

    // 원과 겹쳤으면 밀어내고 { nx, nz, impact }를, 아니면 null을 돌려준다
    function pushOut(x, z, radius) {
        const dx = player.x - x,
            dz = player.z - z,
            distance = Math.hypot(dx, dz);
        if (distance >= radius) return null;
        const nx = dx / distance,
            nz = dz / distance,
            impact = -(player.vx * nx + player.vz * nz);
        player.x += nx * (radius - distance);
        player.z += nz * (radius - distance);
        return { nx, nz, impact };
    }

    function collideWithRocks(speed) {
        for (const rock of World.rocks) {
            if (Math.abs(rock.s - player.s) > 5 || player.y > rock.y + rock.r * 1.05) continue;
            const radius = rock.r + 0.75,
                contact = pushOut(rock.x, rock.z, radius);
            if (!contact) {
                if (Math.hypot(player.x - rock.x, player.z - rock.z) < radius + 0.85 && speed > 22 && canCloseCall())
                    closeCall(1.6);
                continue;
            }
            const { nx, nz, impact } = contact;
            if (impact <= 0) continue;
            player.vx += nx * impact * 1.12;
            player.vz += nz * impact * 1.12;
            // 멈춰 서지 않고 넓은 쪽으로 미끄러지게 한다
            Track.at(rock.s, near);
            const openSide = rock.lat < Track.centerLat(near) ? 1 : -1,
                slide = Math.min(9, impact * 0.4) * openSide;
            const sin = Math.sin(near.heading),
                cos = Math.cos(near.heading);
            player.vx += cos * slide + sin * 2;
            player.vz += sin * slide - cos * 2;
            player.vy += impact * 0.12;
            player.yawRate += (player.lat > rock.lat ? 1 : -1) * impact * 0.08;
            if (impact > 2) {
                takeHit(impact, P.damage.rock);
                Particles.burst(player.x - nx * 0.6, player.y + 0.4, player.z - nz * 0.6, { count: 40, speed: 6 });
            }
        }
    }

    function collideWithLogs() {
        for (const log of World.logs) {
            if (Math.abs(log.s - player.s) > 7 || player.y > log.mesh.position.y + 0.6) continue;
            for (const k of [-0.4, -0.13, 0.13, 0.4]) {
                const contact = pushOut(
                    log.mesh.position.x + log.dirX * k * log.length,
                    log.mesh.position.z + log.dirZ * k * log.length,
                    1.15,
                );
                if (!contact || contact.impact <= 0) continue;
                const { nx, nz, impact } = contact;
                player.vx += nx * impact * 1.2;
                player.vz += nz * impact * 1.2;
                player.vy += impact * 0.16;
                log.spin += impact * 0.05;
                if (impact > 2) takeHit(impact, P.damage.log);
            }
        }
    }

    function collideWithRival() {
        const dx = player.x - rival.x,
            dz = player.z - rival.z,
            distance = Math.hypot(dx, dz),
            overlap = 1.6 - distance;
        if (overlap <= 0 || distance <= 0.01) return;
        player.x += (dx / distance) * overlap;
        player.z += (dz / distance) * overlap;
        player.vx += (dx / distance) * 2;
        player.vz += (dz / distance) * 2;
        rival.lat -= Math.sign(player.lat - rival.lat || 1) * overlap * 0.6;
        if (hitCooldown <= 0) {
            takeHit(3.2, P.damage.rival);
            Sound.bump();
        }
    }

    /* ---------- 한 단계 ---------- */
    function readSteering() {
        if (game.phase === Phase.COUNTDOWN || player.crashed) return 0;
        return game.autopilot ? Autopilot.steer() : clamp(input.right - input.left + input.analog, -1, 1);
    }

    function step(dt) {
        const wantedSteer = readSteering();
        player.steer = follow(player.steer, wantedSteer, Math.abs(wantedSteer) > 0.05 ? 8 : 10, dt);

        Track.project(player.x, player.z, player.s, spot);
        player.s = spot.s;
        player.lat = spot.lat;
        Track.at(player.s, river);
        const atSea = Track.isPastFall(player.s),
            braking = Boolean(input.brake) && !game.autopilot;
        const sin = Math.sin(player.yaw),
            cos = Math.cos(player.yaw);
        const motion = { forward: player.vx * sin - player.vz * cos, side: player.vx * cos + player.vz * sin };
        motion.speed = Math.hypot(motion.forward, motion.side);
        const speed = motion.speed;

        const water = sampleWater(atSea),
            submersion = water.level - player.y,
            wasInWater = player.inWater;
        player.inWater = submersion > -0.06;
        if (player.inWater) {
            const surfaceSpeed = driveOnWater(dt, motion, water, submersion, braking, atSea);
            if (!wasInWater) land(surfaceSpeed, water.level, sin, cos);
        } else flyThroughAir(dt);

        player.vx = sin * motion.forward + cos * motion.side;
        player.vz = -cos * motion.forward + sin * motion.side;
        player.yaw += player.yawRate * dt;
        player.x += player.vx * dt;
        player.y += player.vy * dt;
        player.z += player.vz * dt;
        if (player.y < water.level - 0.75) {
            player.y = water.level - 0.75;
            if (player.vy < 0) player.vy *= 0.3;
        }
        tilt(dt, water, speed, braking);
        player.slip = motion.side;
        player.carve = player.inWater ? clamp((Math.abs(player.yawRate) * speed) / 26 + Math.abs(motion.side) / 7.5, 0, 1.3) : 0;
        hitCooldown -= dt;
        closeCallCooldown -= dt;

        if (!atSea && player.s < Track.LENGTH - 0.5) collideWithWalls(dt, speed);
        collideWithRocks(speed);
        collideWithLogs();
        if (!atSea) collideWithRival();
    }

    function update(dt) {
        accumulator += dt;
        let count = 0;
        while (accumulator > P.step && count < P.maxStepsPerFrame) {
            step(P.step);
            accumulator -= P.step;
            count++;
        }
        if (count >= P.maxStepsPerFrame) accumulator = 0; // 느린 기기에서 계산이 밀려 쌓이지 않게 한다
    }

    // 바위 틈에 끼어 멈추면 물살이 앞으로 꺼내 준다
    function rescueIfStuck(dt) {
        stuckTime = player.speed < STUCK_SPEED ? stuckTime + dt : 0;
        if (stuckTime <= STUCK_TIME) return;
        stuckTime = 0;
        if (game.phase === Phase.PLAYING) player.hull = Math.max(1, player.hull - 8);
        const s = player.s + 7;
        let lat = Track.centerLat(Track.at(s, near));
        for (const rock of World.rocks)
            if (Math.abs(rock.s - s) < 9 && Math.abs(rock.lat - lat) < rock.r + 2)
                lat = rock.lat > lat ? rock.lat - rock.r - 2.6 : rock.lat + rock.r + 2.6;
        Track.toWorld(s, lat, spot);
        const yaw = near.heading;
        Object.assign(player, {
            x: spot.x,
            z: spot.z,
            s,
            lat,
            yaw,
            y: Track.waterHeight(s, lat, game.clock) + 0.5,
            vy: 2,
            vx: Math.sin(yaw) * 15,
            vz: -Math.cos(yaw) * 15,
        });
        screenFx.wet = 0.7;
        screenFx.flash = 0.2;
        UI.message(I18n.t('swept'));
        Sound.splash(0.7);
    }

    return { update, rescueIfStuck };
})();

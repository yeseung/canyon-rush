/* 강 위의 소품: 부스트 링, 떠다니는 통나무, 관문 */
const Props = (() => {
    const COMBO_WINDOW = 2; // 이 시간 안에 다음 링을 먹으면 음이 올라간다(초)
    const spot = {},
        river = {},
        gates = [];
    // 1보다 밝은 색은 후처리에서 번져 빛나 보인다
    const glow = (r, g, b, options = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), ...options });

    function createOrbs(scene) {
        const ringGeometry = new THREE.TorusGeometry(0.62, 0.085, 10, 30),
            innerGeometry = new THREE.CircleGeometry(0.58, 24);
        const ringMaterial = glow(0.5, 2.4, 3.6);
        const innerMaterial = glow(0.06, 0.35, 0.55, {
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        for (const orb of World.orbs) {
            orb.mesh = new THREE.Group().add(
                new THREE.Mesh(ringGeometry, ringMaterial),
                new THREE.Mesh(innerGeometry, innerMaterial),
            );
            scene.add(orb.mesh);
        }
    }

    function createLogs(scene) {
        const material = new THREE.MeshStandardMaterial({ color: 0x2c2116, roughness: 0.55 });
        for (const log of World.logs) {
            const geometry = new THREE.CylinderGeometry(0.34, 0.44, log.length, 12, 8).rotateZ(Math.PI / 2),
                position = geometry.attributes.position;
            for (let i = 0; i < position.count; i++) {
                const y = position.getY(i),
                    z = position.getZ(i),
                    k = 1 + 0.22 * fbm(position.getX(i) * 1.4, Math.atan2(y, z) * 2);
                position.setY(i, y * k);
                position.setZ(i, z * k);
            }
            geometry.computeVertexNormals();
            log.mesh = new THREE.Mesh(geometry, material);
            Object.assign(log, { dirX: 1, dirZ: 0, spin: 0 }); // 통나무가 누운 방향, 부딪혀 돌아간 각도
            scene.add(log.mesh);
        }
    }

    function createGates(scene) {
        for (const number of [1, 2]) {
            const s = number * CONFIG.race.sectionLength;
            Track.at(s, river);
            Track.toWorld(s, Track.centerLat(river), spot);
            const radius = (river.left + river.right) / 2 - 0.6;
            const arch = (r, thickness, segments, material) =>
                new THREE.Mesh(new THREE.TorusGeometry(r, thickness, segments, 60, Math.PI), material);
            const mesh = new THREE.Group().add(
                arch(radius, 0.13, 10, glow(4, 0.75, 0.35)),
                arch(radius - 0.5, 0.04, 8, glow(1.2, 2.6, 3.6)),
            );
            mesh.position.set(spot.x, spot.y + 0.4, spot.z);
            mesh.rotation.y = -river.heading;
            scene.add(mesh);
            gates.push({ s, mesh });
        }
    }

    function init(scene) {
        createOrbs(scene);
        createLogs(scene);
        createGates(scene);
    }

    // s부터의 링을 다시 먹을 수 있게 한다
    function resetOrbs(from) {
        for (const orb of World.orbs) if (orb.s > from) orb.active = true;
    }

    function collect(orb, position) {
        orb.active = false;
        game.stats.rings++;
        game.ringCombo = game.clock - game.lastRingAt < COMBO_WINDOW ? game.ringCombo + 1 : 0;
        game.lastRingAt = game.clock;
        addBoost(0.13);
        repairHull(0.8);
        screenFx.flash = Math.max(screenFx.flash, 0.09);
        Sound.ring(game.ringCombo);
        for (let i = 0; i < 14; i++)
            Particles.emit({
                x: position.x,
                y: position.y,
                z: position.z,
                vx: player.vx * 0.9 + spread(7),
                vy: Math.random() * 5,
                vz: player.vz * 0.9 + spread(7),
                size: 0.4,
                life: 0.4,
                alpha: 0.8,
                type: Particles.DROPLET,
            });
    }

    function updateOrbs() {
        const isRacing = game.phase === Phase.PLAYING;
        const isShown = isRacing || game.phase === Phase.TITLE || game.phase === Phase.COUNTDOWN;
        for (const orb of World.orbs) {
            orb.mesh.visible = isShown && orb.active && Math.abs(orb.s - player.s) < 170;
            if (!orb.mesh.visible) continue;
            Track.toWorld(orb.s, orb.lat, spot);
            const { position, rotation, scale } = orb.mesh;
            position.set(spot.x, Track.waterHeight(orb.s, orb.lat, game.clock) + 0.95, spot.z);
            rotation.y = -Track.headingAt(orb.s) + Math.sin(game.clock * 2 + orb.s) * 0.35;
            scale.setScalar(1 + 0.07 * Math.sin(game.clock * 6 + orb.s));
            const isTouched =
                Math.abs(orb.s - player.s) < 1.5 && Math.abs(orb.lat - player.lat) < 1.55 && player.y - position.y < 1.5;
            if (isRacing && isTouched) collect(orb, position);
        }
    }

    function updateLogs(dt) {
        const t = game.clock;
        for (const log of World.logs) {
            const { s, lat, phase, mesh } = log;
            mesh.visible = Math.abs(s - player.s) < 190;
            if (!mesh.visible) continue;
            log.spin *= Math.exp(-dt * 0.8);
            const angle = Track.headingAt(s) + log.angle + Math.sin(t * 0.35 + phase) * 0.14 + log.spin;
            log.dirX = Math.cos(angle);
            log.dirZ = Math.sin(angle);
            Track.toWorld(s + Math.sin(t * 0.3 + phase) * 0.7, lat + Math.sin(t * 0.4 + phase) * 0.6, spot);
            mesh.position.set(spot.x, Track.waterHeight(s, lat, t) + 0.04, spot.z);
            mesh.rotation.set(Math.sin(t + phase) * 0.12, -angle, Math.sin(t * 1.3 + phase) * 0.05);
            for (let i = -3; i < 4; i++) WakeMap.addSplat(s - log.dirZ * i * 0.6, lat + log.dirX * i * 0.6, 1.7, 0.95);
        }
    }

    function updateGates() {
        for (const { s, mesh } of gates) {
            mesh.visible = Math.abs(s - player.s) < 200;
            mesh.scale.setScalar(1 + 0.012 * Math.sin(game.clock * 7));
        }
    }

    function update(dt) {
        updateOrbs();
        updateLogs(dt);
        updateGates();
    }

    return { init, resetOrbs, update };
})();

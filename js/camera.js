/* 헬멧캠 1인칭 시점과 엔딩의 3인칭 시점 */
const GameCamera = (() => {
    const camera = new THREE.PerspectiveCamera(80, 1, 0.06, 2600);
    const Shot = { HELMET: 'helmet', FLIGHT: 'flight', CRUISE: 'cruise' };
    const eye = new THREE.Vector3(),
        target = new THREE.Vector3(),
        right = new THREE.Vector3(),
        point = {};
    const euler = new THREE.Euler(0, 0, 0, 'YXZ'),
        matrix = new THREE.Matrix4();
    let yaw = 0,
        pitch = 0,
        roll = 0,
        fov = 80,
        shot = Shot.HELMET;

    const isPortrait = () => camera.aspect < 1;

    // 코너 안쪽을 미리 바라보고, 속도와 물결만큼 흔들린다
    function rideHelmet(dt, ski) {
        const { speed } = player,
            portrait = isPortrait(),
            t = game.clock;
        shot = Shot.HELMET;
        Track.at(player.s + clamp(speed * 0.75, 9, 24), point);
        const toRiver = wrapAngle(Math.atan2(point.x - player.x, -(point.z - player.z)) - player.yaw);
        const atEdge = player.s > Track.LENGTH - 4;
        const wantedYaw = player.yaw + (atEdge ? 0 : clamp(toRiver, -0.75, 0.75) * 0.62) + player.steer * 0.08;
        yaw += wrapAngle(wantedYaw - yaw) * Math.min(1, dt * 6.5);
        pitch = follow(
            pitch,
            (portrait ? -0.2 : -0.19) + player.pitch * 0.55 + (player.inWater ? 0 : clamp(player.vy * 0.012, -0.2, 0.05)),
            9,
            dt,
        );
        roll = follow(roll, player.roll * 0.42, 7, dt);
        fov = follow(fov, (portrait ? 88 : 72) + speed * 0.28 + (player.boosting ? 9 : 0), 4, dt);

        eye.set(player.steer * 0.1, portrait ? 1.62 : 1.55, portrait ? 0.86 : 0.72);
        ski.group.localToWorld(eye);
        const wobble = (frequency, seed) => (game.reduceMotion ? 0 : valueNoise(t * frequency, seed));
        const amount =
            screenFx.shake * screenFx.shake * 0.35 +
            speed * 0.0004 +
            (player.inWater ? Track.roughAt(player.s) * speed * 0.0004 : 0);
        camera.position.set(eye.x + wobble(23, 1) * amount, eye.y + wobble(27, 5) * amount * 1.4, eye.z + wobble(21, 9) * amount);
        euler.set(pitch + wobble(19, 3) * amount * 0.7, -yaw + wobble(17, 7) * amount * 0.5, roll + wobble(15, 11) * amount);
        camera.quaternion.setFromEuler(euler);
    }

    // 장면이 바뀌면 바로 옮기고, 같은 장면에서는 부드럽게 따라간다
    function moveTo(nextShot, rate, dt) {
        if (shot !== nextShot) camera.position.copy(eye);
        else camera.position.lerp(eye, Math.min(1, dt * rate));
        shot = nextShot;
    }

    // 폭포에서 떨어지는 모습을 앞에서 올려다본다
    function filmFlight(dt) {
        const { seaLevel } = Lagoon.exit;
        eye.set(
            player.x + 8.5,
            Math.max(seaLevel + 1.2, player.y - 2.5 - game.phaseTime * 0.4),
            player.z - (isPortrait() ? 19 : 14),
        );
        moveTo(Shot.FLIGHT, 9, dt);
        target.set(player.x, player.y + 0.8, player.z);
    }

    // 바다를 달리는 모습을 천천히 돌며 찍는다. 결과 글자가 놓일 자리를 비워 둔다
    function filmCruise(dt) {
        const elapsed = game.phaseTime - game.landedAt,
            portrait = isPortrait();
        const angle = player.yaw * 0.35 + (0.5 + elapsed * 0.035);
        const distance = lerp(13, 11, smoothstep(0, 5, elapsed)) + (portrait ? 4 : 0),
            height = lerp(1.0, 1.9, smoothstep(0, 6, elapsed));
        eye.set(
            player.x + Math.sin(angle) * distance,
            Math.max(player.y + height, Lagoon.exit.seaLevel + 1.1),
            player.z - Math.cos(angle) * distance,
        );
        moveTo(Shot.CRUISE, 8, dt);
        target.set(player.x, player.y + 1.1, player.z);
        if (portrait) target.y -= 3.6;
        else target.addScaledVector(right.set(1, 0, 0).applyQuaternion(camera.quaternion), -2.5);
    }

    function filmEnding(dt) {
        fov = follow(fov, isPortrait() ? 66 : 46, 3, dt);
        if (game.landed) filmCruise(dt);
        else filmFlight(dt);
        camera.quaternion.setFromRotationMatrix(matrix.lookAt(camera.position, target, UP));
        if (screenFx.shake > 0 && !game.reduceMotion) camera.position.y += spread(1) * screenFx.shake * 0.3;
    }

    function update(dt, ski) {
        if (game.outside) filmEnding(dt);
        else rideHelmet(dt, ski);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        Terrain.uniforms.uCam.value.copy(camera.position);
    }

    // 햇살이 퍼져 나오는 화면 위치(0~1)
    function getRayOrigin() {
        if (game.outside) target.copy(camera.position).addScaledVector(Terrain.uniforms.uSun.value, 500);
        else target.set(player.x + Math.sin(yaw) * 40, player.y + 34, player.z - Math.cos(yaw) * 40);
        target.project(camera);
        return { x: clamp(target.x * 0.5 + 0.5, -0.3, 1.3), y: clamp(target.y * 0.5 + 0.5, 0.3, 1.3) };
    }

    return {
        camera,
        update,
        getRayOrigin,
        reset() {
            yaw = player.yaw;
            roll = 0;
        },
    };
})();

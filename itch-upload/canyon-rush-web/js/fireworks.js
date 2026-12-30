/* 엔딩의 불꽃놀이 */
const Fireworks = (() => {
    const CAPACITY = 1400,
        SPARKS = 130;
    const COLORS = [
        [4, 0.8, 0.3],
        [0.5, 2.4, 4],
        [4, 2.8, 0.7],
        [3.5, 0.6, 2],
    ];
    const positions = new Float32Array(CAPACITY * 3).fill(-9999),
        colors = new Float32Array(CAPACITY * 3);
    const velocities = new Float32Array(CAPACITY * 3),
        baseColors = new Float32Array(CAPACITY * 3),
        remaining = new Float32Array(CAPACITY);
    let geometry,
        points,
        cursor = 0;

    function createGlowTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        const g = canvas.getContext('2d'),
            fill = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        fill.addColorStop(0, '#fff');
        fill.addColorStop(1, '#000');
        g.fillStyle = fill;
        g.fillRect(0, 0, 32, 32);
        return new THREE.CanvasTexture(canvas);
    }

    function init(scene) {
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        points = new THREE.Points(
            geometry,
            new THREE.PointsMaterial({
                size: 0.5,
                vertexColors: true,
                blending: THREE.AdditiveBlending,
                transparent: true,
                depthWrite: false,
                fog: false,
                map: createGlowTexture(),
            }),
        );
        points.frustumCulled = false;
        scene.add(points);
    }

    function launch(x, y, z) {
        const color = COLORS[(Math.random() * COLORS.length) | 0];
        for (let i = 0; i < SPARKS; i++) {
            const k = cursor++ % CAPACITY,
                a = k * 3;
            const up = Math.random() * 2 - 1,
                angle = Math.random() * 6.28,
                flat = Math.sqrt(1 - up * up),
                speed = 7 + Math.random() * 4;
            positions.set([x, y, z], a);
            velocities.set([flat * Math.cos(angle) * speed, up * speed + 1, flat * Math.sin(angle) * speed], a);
            baseColors.set(color, a);
            remaining[k] = 1.5 + Math.random() * 0.6;
        }
    }

    function update(dt) {
        points.visible = game.outside;
        if (!game.outside) return;
        const drag = Math.exp(-dt * 1.2);
        for (let k = 0; k < CAPACITY; k++) {
            const a = k * 3;
            if (remaining[k] <= 0) {
                colors.fill(0, a, a + 3);
                continue;
            }
            remaining[k] -= dt;
            for (let j = 0; j < 3; j++) {
                velocities[a + j] *= drag;
                positions[a + j] += velocities[a + j] * dt;
                colors[a + j] = baseColors[a + j] * Math.max(0, remaining[k]) * (0.6 + 0.4 * Math.random()); // 반짝임
            }
            velocities[a + 1] -= 3 * dt;
        }
        geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
    }

    return { init, launch, update };
})();

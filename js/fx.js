/* 물보라 입자와, 강 위에 거품 자국을 남기는 물살 지도 */
const Particles = (() => {
    const CAPACITY = 4200;
    const MIST = 0,
        DROPLET = 1;
    const positions = new Float32Array(CAPACITY * 3),
        velocities = new Float32Array(CAPACITY * 3);
    const display = new Float32Array(CAPACITY * 4); // 크기, 투명도, 회전, 종류
    const remaining = new Float32Array(CAPACITY),
        lifetime = new Float32Array(CAPACITY);
    const opacity = new Float32Array(CAPACITY),
        gravity = new Float32Array(CAPACITY),
        growth = new Float32Array(CAPACITY);
    let geometry,
        material,
        cursor = 0;

    // 왼쪽 칸은 안개, 오른쪽 칸은 흩어진 물방울
    function createSpriteTexture() {
        const canvas = document.createElement('canvas'),
            random = createRng(9);
        canvas.width = 512;
        canvas.height = 256;
        const g = canvas.getContext('2d');
        const blob = (x, y, radius, alpha) => {
            const fill = g.createRadialGradient(x, y, 0, x, y, radius);
            fill.addColorStop(0, `rgba(255,255,255,${alpha})`);
            fill.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.45})`);
            fill.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = fill;
            g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        };
        for (let i = 0; i < 90; i++) {
            const a = random() * 6.28,
                r = Math.sqrt(random()) * 68;
            blob(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 14 + random() * 32, 0.13);
        }
        for (let i = 0; i < 260; i++) {
            const a = random() * 6.28,
                r = Math.pow(random(), 0.8) * 112,
                size = 1 + random() * 3.6;
            blob(384 + Math.cos(a) * r, 128 + Math.sin(a) * r, size * 1.7, 0.55 + random() * 0.4);
        }
        for (let i = 0; i < 24; i++) {
            const a = random() * 6.28,
                r = random() * 50;
            blob(384 + Math.cos(a) * r, 128 + Math.sin(a) * r, 18 + random() * 18, 0.16);
        }
        return new THREE.CanvasTexture(canvas);
    }

    function init(scene) {
        const dynamic = (array, size) => new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', dynamic(positions, 3));
        geometry.setAttribute('aD', dynamic(display, 4));
        material = new THREE.ShaderMaterial({
            uniforms: {
                ...Terrain.uniforms,
                uTex: { value: createSpriteTexture() },
                uPx: { value: 600 },
                uLit: { value: new THREE.Color(0.6, 0.8, 1) },
            },
            vertexShader: Shaders.particle.vertex,
            fragmentShader: Shaders.particle.fragment,
            transparent: true,
            depthWrite: false,
        });
        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        points.renderOrder = 5;
        scene.add(points);
    }

    // grow는 안개가 초당 커지는 크기
    function emit({ x, y, z, vx, vy, vz, size, life, alpha, type, grow = 1.5 }) {
        const i = (cursor = (cursor + 1) % CAPACITY),
            a = i * 3,
            b = i * 4;
        positions[a] = x;
        positions[a + 1] = y;
        positions[a + 2] = z;
        velocities[a] = vx;
        velocities[a + 1] = vy;
        velocities[a + 2] = vz;
        display[b] = size;
        display[b + 1] = alpha;
        display[b + 2] = Math.random() * 6.3;
        display[b + 3] = type;
        remaining[i] = lifetime[i] = life;
        opacity[i] = alpha;
        gravity[i] = type === MIST ? 4.5 : 9.8;
        growth[i] = type === MIST ? grow : 0;
    }

    // 한 점에서 사방으로 튀는 물보라
    function burst(x, y, z, { count, speed, vx = 0, vz = 0, size = 1 }) {
        count *= Particles.amount;
        for (let i = 0; i < count; i++) {
            const a = Math.random() * 6.28,
                r = Math.random() * speed;
            emit({
                x,
                y,
                z,
                vx: vx + Math.cos(a) * r,
                vy: 2 + Math.random() * speed * 0.9,
                vz: vz + Math.sin(a) * r,
                size: (0.5 + Math.random()) * size,
                life: 0.5 + Math.random() * 0.7,
                alpha: 0.5,
                type: Math.random() < 0.55 ? DROPLET : MIST,
            });
        }
    }

    function update(dt) {
        const mistDrag = Math.exp(-dt * 2.2),
            dropletDrag = Math.exp(-dt * 0.5);
        for (let i = 0, a = 0, b = 0; i < CAPACITY; i++, a += 3, b += 4) {
            if (remaining[i] <= 0) continue;
            remaining[i] -= dt;
            if (remaining[i] <= 0) {
                display[b + 1] = 0;
                continue;
            }
            const k = remaining[i] / lifetime[i],
                drag = display[b + 3] === MIST ? mistDrag : dropletDrag;
            velocities[a + 1] -= gravity[i] * dt;
            for (let j = 0; j < 3; j++) {
                velocities[a + j] *= drag;
                positions[a + j] += velocities[a + j] * dt;
            }
            display[b] += growth[i] * dt;
            display[b + 1] = opacity[i] * Math.min(1, k * 1.6) * Math.min(1, (1 - k) * 9 + 0.25);
        }
        geometry.attributes.position.needsUpdate = geometry.attributes.aD.needsUpdate = true;
    }

    return {
        MIST,
        DROPLET,
        init,
        emit,
        burst,
        update,
        amount: 1, // 느린 기기에서 줄이는 입자 양(0~1)
        setPixelScale(value) {
            material.uniforms.uPx.value = value;
        },
        setLight(r, g, b) {
            material.uniforms.uLit.value.setRGB(r, g, b);
        },
    };
})();

// 가로 32m × 세로 256m의 강 좌표를 담는 텍스처. 강 셰이더가 읽어 거품과 물결 높이로 바꾼다.
const WakeMap = (() => {
    const MAX_SPLATS = 700,
        MAX_RIPPLES = 420,
        RIPPLE_LIFE = 2.3;
    const splats = new Float32Array(MAX_SPLATS * 4); // s, lat, 크기, 세기
    const ripples = []; // 양옆으로 퍼지는 V자 물결
    let target,
        camera,
        fadeScene,
        splatScene,
        fadeMaterial,
        geometry,
        count = 0;

    function init() {
        target = new THREE.WebGLRenderTarget(256, 2048, {
            type: THREE.HalfFloatType,
            format: THREE.RGBAFormat,
            depthBuffer: false,
        });
        target.texture.wrapT = THREE.RepeatWrapping;
        Terrain.uniforms.uWake.value = target.texture;
        camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        fadeMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthTest: false,
            uniforms: { k: { value: 0 } },
            vertexShader: Shaders.fade.vertex,
            fragmentShader: Shaders.fade.fragment,
        });
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fadeMaterial);
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SPLATS * 3), 3));
        geometry.setAttribute('a', new THREE.BufferAttribute(splats, 4).setUsage(THREE.DynamicDrawUsage));
        const points = new THREE.Points(
            geometry,
            new THREE.ShaderMaterial({
                transparent: true,
                depthTest: false,
                blending: THREE.CustomBlending,
                blendEquation: THREE.MaxEquation,
                blendSrc: THREE.OneFactor,
                blendDst: THREE.OneFactor,
                vertexShader: Shaders.wake.vertex,
                fragmentShader: Shaders.wake.fragment,
            }),
        );
        quad.frustumCulled = points.frustumCulled = false;
        fadeScene = new THREE.Scene().add(quad);
        splatScene = new THREE.Scene().add(points);
    }

    function addSplat(s, lat, size, strength) {
        if (count >= MAX_SPLATS || Math.abs(lat) > 15.5) return;
        splats.set([s, lat, size, strength], count++ * 4);
    }

    function addRipple(s, lat, drift, strength) {
        if (ripples.length < MAX_RIPPLES) ripples.push({ s, lat, drift, strength, age: 0 });
    }

    function render(renderer, dt) {
        for (let i = ripples.length - 1; i >= 0; i--) {
            const r = ripples[i];
            r.age += dt;
            r.lat += r.drift * dt * 2.7;
            r.s += dt * 3;
            if (r.age > RIPPLE_LIFE || Math.abs(r.lat) > 14) ripples.splice(i, 1);
            else addSplat(r.s, r.lat, 1.0 + r.age * 0.5, r.strength * (1 - r.age / RIPPLE_LIFE));
        }
        geometry.attributes.a.needsUpdate = true;
        geometry.setDrawRange(0, count);
        fadeMaterial.uniforms.k.value = 1 - Math.exp(-dt * 0.62);
        renderer.setRenderTarget(target);
        renderer.render(fadeScene, camera);
        if (count) renderer.render(splatScene, camera);
        count = 0;
    }

    return {
        init,
        addSplat,
        addRipple,
        render,
        clearRipples() {
            ripples.length = 0;
        },
    };
})();

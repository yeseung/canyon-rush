/* 엔딩 무대: 하늘, 절벽 정면, 대폭포, 바다, 섬, 무지개 */
const Lagoon = (() => {
    const { uniforms, createMaterial, GeometryBuilder } = Terrain;
    const FALL = CONFIG.track.fallHeight;
    // 셰이더가 '바깥 풍경'으로 알아보는 s 값
    const OUTDOOR_S = 2985;
    const exit = {}; // 폭포 끝의 위치 { x, y, z, seaLevel }
    let river, random;

    const cliffZ = (x, height) =>
        exit.z -
        1.0 +
        (Math.abs(x) * 0.12 + fbm(x / 16, height / 13) * 7 * smoothstep(10, 26, Math.abs(x)) + 3 * smoothstep(8, 44, height));

    function createSky() {
        const sky = new THREE.Mesh(
            new THREE.SphereGeometry(1900, 32, 20),
            createMaterial(Shaders.sky, { side: THREE.BackSide, depthWrite: false }),
        );
        sky.frustumCulled = false;
        sky.renderOrder = -5;
        return sky;
    }

    function createCliff(material) {
        const columns = 96,
            rows = 26,
            total = FALL + 50,
            builder = new GeometryBuilder();
        const columnX = (i) => {
            const u = (i / columns - 0.5) * 2;
            return Math.sign(u) * Math.pow(Math.abs(u), 2) * 720;
        };
        const isRiverMouth = (x) => x > -river.left - 1.5 && x < river.right + 1.5;
        for (let i = 0; i <= columns; i++)
            for (let j = 0; j <= rows; j++) {
                const x = columnX(i),
                    height = -FALL - 4 + (total * j) / rows;
                const ridge =
                    j > 14 ? ((j - 14) / 12) * (fbm(x / 42, 5) * 26 + fbm(x / 11, 9) * 7) * smoothstep(12, 40, Math.abs(x)) : 0;
                builder.vertex(exit.x + x, exit.y + height + ridge, cliffZ(x, height), OUTDOOR_S, height + FALL + 2);
                if (i === columns || j === rows) continue;
                const top = height + total / rows;
                if (top > 0.2 && (isRiverMouth(x) || isRiverMouth(columnX(i + 1)))) continue;
                const a = i * (rows + 1) + j,
                    b = a + rows + 1;
                builder.indices.push(a, b, a + 1, a + 1, b, b + 1);
            }
        const geometry = builder.build();
        geometry.computeVertexNormals();
        const normal = geometry.attributes.normal;
        if (normal.getZ(40) > 0)
            for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
        return new THREE.Mesh(geometry, material);
    }

    function createCliffFoliage(material, card) {
        const count = 7000,
            data = new Float32Array(count * 4);
        const mesh = Terrain.foliageMesh(card, material, count, data);
        const attribute = mesh.geometry.attributes.aD;
        const matrix = new THREE.Matrix4(),
            rotation = new THREE.Quaternion(),
            euler = new THREE.Euler();
        for (let i = 0; i < count; i++) {
            let x = (random() - 0.5) * 2;
            x = Math.sign(x) * Math.pow(Math.abs(x), 1.7) * 420;
            const height = -FALL + 3 + random() * (FALL + 44);
            if (Math.abs(x) < 13) x = Math.sign(x) * 13 + (random() - 0.5) * 5;
            const type = (random() * 3) | 0,
                width = 2.6 + random() * 3.4 + Math.abs(x) * 0.012;
            euler.set(-0.3, Math.PI + (random() - 0.5), (random() - 0.5) * 0.5);
            rotation.setFromEuler(euler);
            matrix.compose(
                new THREE.Vector3(exit.x + x, exit.y + height + width * 0.4, cliffZ(x, height) - 0.8),
                rotation,
                new THREE.Vector3(width, width * (type === 2 ? 1.6 : 1), width),
            );
            mesh.setMatrixAt(i, matrix);
            attribute.setXYZW(i, type, OUTDOOR_S, random(), 12 + height * 0.5 + FALL * 0.5);
        }
        return mesh;
    }

    function createGreatFall(material) {
        const geometry = new THREE.PlaneGeometry(river.left + river.right + 3, 1, 10, 16);
        const { position, uv } = geometry.attributes;
        for (let i = 0; i < position.count; i++) {
            const k = 0.5 - position.getY(i);
            position.setXYZ(
                i,
                exit.x + (river.right - river.left) / 2 + position.getX(i),
                exit.y + 0.15 - (FALL + 1) * k * k,
                exit.z - 1.0 - 9 * k,
            );
            uv.setX(i, uv.getX(i) * 0.8 + 0.1);
        }
        geometry.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(position.count).fill(3000), 1));
        const front = new THREE.Mesh(geometry, material);
        front.renderOrder = 2;
        front.frustumCulled = false;
        const back = front.clone();
        back.position.z = -0.7;
        return [front, back];
    }

    function createSea() {
        const geometry = new THREE.PlaneGeometry(3400, 3400, 1, 1);
        geometry.rotateX(-Math.PI / 2);
        const material = createMaterial(Shaders.sea);
        material.uniforms = { ...uniforms, uEx: { value: new THREE.Vector3(exit.x, exit.seaLevel, exit.z) } };
        const sea = new THREE.Mesh(geometry, material);
        sea.position.set(exit.x, exit.seaLevel, exit.z - 1650);
        return sea;
    }

    function createIslands(material) {
        const islands = [];
        for (let i = 0; i < 9; i++) {
            const angle = (i / 8 - 0.5) * 2.3 + (random() - 0.5) * 0.1,
                distance = 420 + random() * 600;
            const x = exit.x + Math.sin(angle) * distance,
                z = exit.z - Math.cos(angle) * distance;
            const radius = 26 + random() * 52,
                height = 40 + random() * 80;
            if (Math.abs(angle) < 0.13) continue; // 해를 가리지 않게 정면은 비운다
            const geometry = new THREE.IcosahedronGeometry(1, 5),
                position = geometry.attributes.position,
                along = [],
                heights = [];
            for (let k = 0; k < position.count; k++) {
                const u = position.getX(k),
                    v = position.getY(k),
                    w = position.getZ(k),
                    f = 1 + 0.5 * fbm(u * 2 + i * 9, w * 2 + v * 1.4);
                position.setXYZ(k, x + u * radius * f, exit.seaLevel - 6 + Math.max(0, v) * height * f, z + w * radius * f);
                along.push(OUTDOOR_S);
                heights.push(8 + Math.max(0, v) * 26);
            }
            Terrain.setWallAttributes(geometry, along, heights);
            geometry.computeVertexNormals();
            islands.push(new THREE.Mesh(geometry, material));
        }
        return islands;
    }

    function createRainbow() {
        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            vertexShader: Shaders.rainbow.vertex,
            fragmentShader: Shaders.rainbow.fragment,
        });
        const rainbow = new THREE.Mesh(new THREE.RingGeometry(30, 37, 80, 1, 0, Math.PI), material);
        rainbow.position.set(exit.x + 6, exit.seaLevel - 2, exit.z - 30);
        rainbow.renderOrder = 3;
        return rainbow;
    }

    function build(scene, materials, card) {
        random = createRng(5);
        river = Track.at(Track.LENGTH, {});
        Object.assign(exit, { x: river.x, y: river.y, z: river.z, seaLevel: river.y - FALL });
        scene.add(createSky()); // 하늘은 협곡 안에서도 보이므로 묶음 밖에 둔다
        const group = new THREE.Group();
        group.add(
            createCliff(materials.wall),
            createCliffFoliage(materials.foliage, card),
            ...createGreatFall(materials.waterfall),
            createSea(),
            ...createIslands(materials.wall),
            createRainbow(),
        );
        scene.add(group);
        return group;
    }

    return { build, exit };
})();

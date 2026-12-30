/* 협곡 벽과 바위의 형태, 지형이 함께 쓰는 재질 */
const Terrain = (() => {
    const LENGTH = Track.LENGTH;

    // 지형·물·입자 셰이더가 공유하는 값
    const uniforms = {
        uTime: { value: 0 },
        uFog: { value: new THREE.Color(0.03, 0.075, 0.06) },
        uFogD: { value: 0.0125 },
        uNoise: { value: null },
        uLeaf: { value: null },
        uWake: { value: null },
        uExit: { value: 0 },
        uSun: { value: new THREE.Vector3(0.18, 0.2, -1).normalize() },
        uCam: { value: new THREE.Vector3() },
    };

    const createMaterial = (shader, options = {}) =>
        new THREE.ShaderMaterial({ uniforms, vertexShader: shader.vertex, fragmentShader: shader.fragment, ...options });

    function createMaterials() {
        uniforms.uNoise.value = Textures.createNoise();
        uniforms.uLeaf.value = Textures.createLeafAtlas();
        const both = { side: THREE.DoubleSide },
            overlay = { ...both, transparent: true, depthWrite: false };
        return {
            wall: createMaterial(Shaders.wall, both),
            foliage: createMaterial(Shaders.foliage, both),
            river: createMaterial(Shaders.river, both),
            sunShaft: createMaterial(Shaders.sunShaft, { ...overlay, blending: THREE.AdditiveBlending }),
            waterfall: createMaterial(Shaders.waterfall, overlay),
        };
    }

    const river = {},
        p0 = {},
        p1 = {},
        p2 = {};

    // 벽 표면의 점. side는 -1 왼쪽 / 1 오른쪽, height는 수면에서의 높이
    function wallPoint(s, height, side, out) {
        Track.at(s, river);
        const width = side < 0 ? river.left : river.right,
            seed = side < 0 ? 0 : 50,
            k = smoothstep(0, 6, height);
        let offset =
            width - 0.35 + 2.2 * smoothstep(1, 11, height) - smoothstep(13, 42, height) * (1.5 + 6 * clamp(river.cover, 0, 1));
        offset +=
            k * (fbm(s / 15 + seed, height / 11 + seed) * 4.2 + fbm(s / 5 + seed, height / 5) * 1.5) +
            (1 - k) * 0.5 * fbm(s / 2.4 + seed, height);
        if (height < 0) offset += height * 0.3;
        offset = Math.max(offset, height > 7 ? 1.5 : width - 0.7);
        if (s > LENGTH - 40) offset += smoothstep(LENGTH - 40, LENGTH, s) * smoothstep(6, 30, height) * 9;
        const lat = side * offset;
        out.x = river.x + Math.cos(river.heading) * lat;
        out.z = river.z + Math.sin(river.heading) * lat;
        out.y = river.y + height;
        return out;
    }

    // 강 쪽을 향하는 벽의 법선
    function wallNormal(s, height, side, out) {
        wallPoint(s, height, side, p0);
        wallPoint(s + 0.6, height, side, p1);
        wallPoint(s, height + 0.6, side, p2);
        const ax = p1.x - p0.x,
            ay = p1.y - p0.y,
            az = p1.z - p0.z,
            bx = p2.x - p0.x,
            by = p2.y - p0.y,
            bz = p2.z - p0.z;
        out.set(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx).normalize();
        if (side < 0) out.negate();
        Track.at(s, river);
        const outward = (out.x * Math.cos(river.heading) + out.z * Math.sin(river.heading)) * side;
        if (outward > 0 && Math.abs(out.y) < 0.6) out.negate();
        return out;
    }

    // 정점을 하나씩 쌓아 BufferGeometry로 만든다. aS(강 위치), aH(높이)는 벽 셰이더가 쓴다.
    class GeometryBuilder {
        positions = [];
        normals = [];
        along = [];
        heights = [];
        indices = [];

        vertex(x, y, z, s, height, nx = 0, ny = 0, nz = 0) {
            this.positions.push(x, y, z);
            this.normals.push(nx, ny, nz);
            this.along.push(s);
            this.heights.push(height);
        }

        // 한 줄에 stride개씩 놓인 격자의 사각형. a는 왼쪽 위 정점 번호
        quad(a, stride) {
            this.indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
        }

        build() {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
            geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
            setWallAttributes(geometry, this.along, this.heights);
            geometry.setIndex(this.indices);
            return geometry;
        }
    }

    function setWallAttributes(geometry, along, heights) {
        geometry.setAttribute('aS', new THREE.Float32BufferAttribute(along, 1));
        geometry.setAttribute('aH', new THREE.Float32BufferAttribute(heights, 1));
    }

    // 울퉁불퉁한 바위. squash는 세로 비율, baseHeight는 셰이더에 넘길 기준 높이
    function rockGeometry({ s, x, y, z, radius, squash, seed, baseHeight }) {
        const geometry = new THREE.IcosahedronGeometry(1, 5),
            position = geometry.attributes.position,
            along = [],
            heights = [];
        for (let i = 0; i < position.count; i++) {
            const a = position.getX(i),
                b = position.getY(i),
                c = position.getZ(i);
            const q = 1 + 0.55 * fbm(a * 1.3 + seed, b * 1.3 + c * 0.9) + 0.16 * fbm(a * 4 + seed, c * 4 + b * 3);
            position.setXYZ(i, x + a * q * radius, y + b * q * radius * squash, z + c * q * radius);
            along.push(s);
            heights.push(baseHeight + b * q * radius * squash);
        }
        setWallAttributes(geometry, along, heights);
        smoothNormals(geometry);
        return geometry;
    }

    // 같은 자리에 겹친 정점의 법선을 합쳐 면의 각을 없앤다
    function smoothNormals(geometry) {
        const position = geometry.attributes.position,
            normal = geometry.attributes.normal;
        const sums = new Map(),
            a = new THREE.Vector3(),
            b = new THREE.Vector3(),
            c = new THREE.Vector3();
        const key = (i) => `${position.getX(i).toFixed(2)},${position.getY(i).toFixed(2)},${position.getZ(i).toFixed(2)}`;
        for (let i = 0; i < position.count; i += 3) {
            a.fromBufferAttribute(position, i);
            b.fromBufferAttribute(position, i + 1).sub(a);
            c.fromBufferAttribute(position, i + 2).sub(a);
            b.cross(c);
            for (let j = 0; j < 3; j++) {
                const k = key(i + j),
                    sum = sums.get(k);
                if (sum) sum.add(b);
                else sums.set(k, b.clone());
            }
        }
        for (let i = 0; i < position.count; i++) {
            const sum = sums.get(key(i)),
                length = sum.length() || 1;
            normal.setXYZ(i, sum.x / length, sum.y / length, sum.z / length);
        }
    }

    // 잎 한 장이 될, 살짝 휜 카드
    function leafCardGeometry() {
        const card = new THREE.PlaneGeometry(1, 1, 2, 3),
            position = card.attributes.position;
        for (let i = 0; i < position.count; i++) {
            const y = position.getY(i) - 0.5,
                x = position.getX(i);
            position.setY(i, y);
            position.setZ(i, 0.32 * y * y - 0.35 * x * x + 0.1);
        }
        card.computeVertexNormals();
        return card;
    }

    // data는 카드마다 [종류, s, 난수, 높이]
    function foliageMesh(card, material, count, data) {
        const mesh = new THREE.InstancedMesh(card.clone(), material, count);
        mesh.geometry.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(data), 4));
        mesh.frustumCulled = false;
        return mesh;
    }

    return {
        uniforms,
        createMaterial,
        createMaterials,
        wallPoint,
        wallNormal,
        GeometryBuilder,
        setWallAttributes,
        rockGeometry,
        leafCardGeometry,
        foliageMesh,
    };
})();

/* 코스 배치와 협곡 조각(chunk) 생성 */
const World = (() => {
    const { LENGTH, LEAD, DROPS } = Track;
    const CHUNK = CONFIG.track.chunk;
    const CHUNK_COUNT = Math.round((LENGTH + LEAD) / CHUNK);
    const WALL_ROWS = [-4, -1.5, 0, 0.8, 1.8, 3, 4.5, 6.2, 8, 10, 12.5, 15, 18, 21, 24.5, 28, 32, 36, 40, 44];
    const ARCHES = [520, 1000, 1435, 1700, 2000, 2560];
    const WALL_FALLS = [150, 455, 760, 1085, 1350, 1500, 1760, 2060, 2330, 2640];
    const LEAF = { FERN: 0, BUSH: 1, IVY: 2, VINE: 3 };

    const rocks = [],
        logs = [],
        orbs = [],
        falls = [];
    const chunks = []; // { group, foliage, foliageCount }
    let scene, materials, card, lagoon, foliagePerChunk;
    const random = createRng(77);
    const point = {},
        wall = {},
        river = {};
    const normal = new THREE.Vector3();

    /* ---------- 배치 ---------- */
    function placeObstacles() {
        const isClearOfDrops = (s, gap) => DROPS.every(([at]) => Math.abs(s - at - 4) > gap);
        const spacing = (s) => (s < 1000 ? 54 : s < 2000 ? 44 : 38) + random() * 42;
        for (let s = 170; s < LENGTH - 150; s += spacing(s)) {
            if (!isClearOfDrops(s, 16)) continue;
            Track.at(s, river);
            if (river.left + river.right < 13.5) continue; // 좁은 곳은 비켜 갈 길이 없다
            const side = random() < 0.5 ? -1 : 1,
                width = side < 0 ? river.left : river.right;
            const lat = side * (width * (0.35 + random() * 0.5));
            if (random() < 0.76 || s < 500) {
                const radius = 0.8 + random() * 0.95;
                // 벽과의 틈이 애매하면 끼지 않도록 벽에 붙인다
                const hugsWall = width - Math.abs(lat) - radius < 2.6;
                rocks.push({
                    s,
                    lat: hugsWall ? side * (width - radius * 0.4) : lat,
                    r: radius * 1.02,
                    visualRadius: radius,
                    seed: random() * 50,
                });
            } else
                logs.push({
                    s,
                    lat: lat * 0.7,
                    angle: (random() - 0.5) * 1.6,
                    length: 4.4 + random() * 1.6,
                    phase: random() * 6,
                });
        }
        for (const [at] of DROPS) {
            if (at <= 400) continue;
            const side = random() < 0.5 ? -1 : 1;
            Track.at(at, river);
            rocks.push({
                s: at - 1.5,
                lat: side * ((side < 0 ? river.left : river.right) - 0.3),
                r: 1.5,
                visualRadius: 1.5,
                seed: random() * 50,
            });
        }
    }

    // 장애물에서 가장 먼 자리에 링을 세 개씩 놓는다
    function placeOrbs() {
        for (let s = 90; s < LENGTH - 60; s += 66 + random() * 34) {
            let bestLat = 0,
                bestRoom = -1;
            for (let lat = -4; lat <= 4; lat++) {
                let room = 9;
                for (const rock of rocks) if (Math.abs(rock.s - s - 5) < 18) room = Math.min(room, Math.abs(rock.lat - lat));
                for (const log of logs) if (Math.abs(log.s - s - 5) < 18) room = Math.min(room, Math.abs(log.lat - lat) - 1.5);
                room += random() * 0.5;
                if (room > bestRoom) {
                    bestRoom = room;
                    bestLat = lat;
                }
            }
            for (let k = 0; k < 3; k++) orbs.push({ s: s + k * 5.5, lat: bestLat, active: true });
        }
    }

    function placeWallFalls() {
        WALL_FALLS.forEach((s, i) => falls.push({ s, side: i % 2 ? 1 : -1, width: 3 + random() * 3.4 }));
    }

    /* ---------- 조각을 이루는 것들 ---------- */
    function createWall(start, side) {
        const steps = Math.round(CHUNK / 2),
            rows = WALL_ROWS.length,
            builder = new Terrain.GeometryBuilder();
        for (let i = 0; i <= steps; i++)
            for (let j = 0; j < rows; j++) {
                const s = start + i * 2,
                    height = WALL_ROWS[j];
                Terrain.wallNormal(s, height, side, normal);
                Terrain.wallPoint(s, height, side, wall);
                builder.vertex(wall.x, wall.y, wall.z, s, height, normal.x, normal.y, normal.z);
                if (i < steps && j < rows - 1) builder.quad(i * rows + j, rows);
            }
        return new THREE.Mesh(builder.build(), materials.wall);
    }

    function createRiver(start) {
        const positions = [],
            coords = [],
            extra = [],
            indices = [],
            columns = 30,
            stride = columns + 1;
        for (let i = 0; i <= CHUNK; i++) {
            const s = Math.min(start + i, LENGTH);
            Track.at(s, river);
            const from = -river.left - 2.5,
                to = river.right + 2.5,
                sin = Math.sin(river.heading),
                cos = Math.cos(river.heading);
            for (let j = 0; j <= columns; j++) {
                const lat = lerp(from, to, j / columns);
                positions.push(river.x + cos * lat, river.y, river.z + sin * lat);
                coords.push(s, lat);
                extra.push(lat < 0 ? lat + river.left : river.right - lat, river.rough, sin, -cos); // 벽까지 거리, 거칠기, 흐름 방향
                if (i < CHUNK && j < columns) {
                    const a = i * stride + j;
                    indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
                }
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('aSL', new THREE.Float32BufferAttribute(coords, 2));
        geometry.setAttribute('aE', new THREE.Float32BufferAttribute(extra, 4));
        geometry.setIndex(indices);
        return new THREE.Mesh(geometry, materials.river);
    }

    // 조각 하나에 심을 잎 카드를 모은다
    function createFoliageList() {
        const matrices = [],
            data = [];
        const facing = new THREE.Vector3(),
            up = new THREE.Vector3(),
            right = new THREE.Vector3(),
            matrix = new THREE.Matrix4();
        function add({ x, y, z, nx, ny, nz, width, height, type, s, level, tilt }) {
            facing.set(nx, ny, nz);
            up.set((random() - 0.5) * tilt, 1, (random() - 0.5) * tilt);
            right.crossVectors(up, facing).normalize();
            up.crossVectors(facing, right).normalize();
            const mirror = random() < 0.5 ? -1 : 1;
            matrix.makeBasis(
                right.multiplyScalar(width * mirror),
                up.multiplyScalar(height),
                facing.multiplyScalar((width + height) * 0.5),
            );
            matrix.setPosition(x, y, z);
            matrices.push(matrix.clone());
            data.push(type, s, random(), level);
        }
        function build() {
            const mesh = Terrain.foliageMesh(card, materials.foliage, matrices.length, data);
            matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
            return mesh;
        }
        return {
            add,
            build,
            get count() {
                return matrices.length;
            },
        };
    }

    function chooseLeaf() {
        const roll = random();
        if (roll < 0.27) {
            const size = 1.6 + random() * 1.9;
            return { type: LEAF.FERN, width: size, height: size };
        }
        if (roll < 0.55) {
            const size = 1.3 + random() * 2.1;
            return { type: LEAF.BUSH, width: size, height: size };
        }
        if (roll < 0.9) {
            const width = 1.7 + random() * 2;
            return { type: LEAF.IVY, width, height: width * (1.1 + random() * 0.9) };
        }
        return { type: LEAF.VINE, width: 1.6 + random() * 1.8, height: 5 + random() * 9 };
    }

    function growWallFoliage(start, foliage) {
        for (let i = 0; i < foliagePerChunk; i++) {
            const s = start + random() * CHUNK,
                side = random() < 0.5 ? -1 : 1;
            let level = 2.2 + Math.pow(random(), 1.15) * 40;
            const bareRock = fbm(s / 9 + side * 40, level / 7) > 0.1;
            if (bareRock && level < 24 && random() < 0.93) continue;
            if (level < 4.5 && random() < 0.55) continue;
            let { type, width, height } = chooseLeaf();
            const isVine = type === LEAF.VINE;
            if (isVine) level = Math.max(level, 14);
            else if (level < 9) {
                width *= 0.62;
                height *= 0.62;
            }
            Terrain.wallNormal(s, level, side, normal);
            Terrain.wallPoint(s, level, side, wall);
            const lift = isVine ? 1.3 : 0.3 + random() * 0.5,
                turn = isVine ? 0 : (random() - 0.5) * 0.8;
            foliage.add({
                x: wall.x + normal.x * lift,
                y: wall.y + normal.y * lift + height * 0.4,
                z: wall.z + normal.z * lift,
                nx: normal.x + turn,
                ny: normal.y * 0.5 + (isVine ? 0 : 0.25 + random() * 0.3),
                nz: normal.z - turn,
                width,
                height,
                type,
                s,
                level,
                tilt: isVine ? 0.05 : 0.7,
            });
        }
    }

    // 머리 위를 덮는 덩굴 지붕
    function growCanopy(start, foliage) {
        const count = Math.round(30 + Track.coverAt(start + 25) * 190);
        for (let i = 0; i < count; i++) {
            const s = start + random() * CHUNK,
                height = 30 + random() * 14;
            const side = random() < 0.5 ? -1 : 1,
                overRiver = random() < Track.coverAt(s) * 0.8;
            Track.toWorld(s, side * (overRiver ? random() * 7 : 6 + random() * 10), point);
            const size = 4 + random() * 5;
            foliage.add({
                x: point.x,
                y: point.y + height,
                z: point.z,
                nx: (random() - 0.5) * 1.6,
                ny: 0.6 + random() * 0.4,
                nz: (random() - 0.5) * 1.6,
                width: size,
                height: size,
                type: random() < 0.6 ? LEAF.BUSH : LEAF.IVY,
                s,
                level: height - 9,
                tilt: 2,
            });
        }
    }

    // 강을 가로지르는 바위 아치. 덩굴도 함께 매단다.
    function createArch(at, foliage) {
        const arc = 26,
            ring = 14,
            builder = new Terrain.GeometryBuilder();
        Track.at(at, river);
        const sin = Math.sin(river.heading),
            cos = Math.cos(river.heading);
        const radius = (river.left + river.right) / 2 + 1.6,
            middle = Track.centerLat(river);
        for (let i = 0; i <= arc; i++)
            for (let j = 0; j <= ring; j++) {
                const a = Math.PI * ((i / arc) * 1.12 - 0.06),
                    b = (j / ring) * 6.2832;
                const thickness = 1.7 + 1.0 * fbm(i * 0.35 + at, 1) + 0.7 * fbm(i * 0.6, j === ring ? 0 : j * 0.9 + at);
                const r = radius + Math.cos(b) * thickness,
                    lat = middle + Math.cos(a) * r,
                    height = Math.sin(a) * r * 1.05 + 1,
                    forward = Math.sin(b) * thickness * 1.5;
                const x = river.x + cos * lat + sin * forward,
                    z = river.z + sin * lat - cos * forward,
                    y = river.y + height;
                builder.vertex(x, y, z, at, height + 3);
                if (i < arc && j < ring) builder.quad(i * (ring + 1) + j, ring + 1);
                if (height > 5 && random() < 0.5)
                    foliage.add({
                        x,
                        y: y + 0.5,
                        z,
                        nx: random() - 0.5,
                        ny: 0.2,
                        nz: random() - 0.5,
                        width: 1.5 + random() * 1.5,
                        height: 1.6 + random() * 3.4,
                        type: random() < 0.7 ? LEAF.IVY : LEAF.VINE,
                        s: at,
                        level: height + 4,
                        tilt: 0.3,
                    });
            }
        const geometry = builder.build();
        geometry.computeVertexNormals();
        return new THREE.Mesh(geometry, materials.wall);
    }

    function createObstacleRock(rock) {
        Track.toWorld(rock.s, rock.lat, point);
        Object.assign(rock, { x: point.x, y: point.y, z: point.z });
        const geometry = Terrain.rockGeometry({
            s: rock.s,
            x: point.x,
            y: point.y + 0.15,
            z: point.z,
            radius: rock.visualRadius * 1.15,
            squash: 1,
            seed: rock.seed,
            baseHeight: 0.4,
        });
        return new THREE.Mesh(geometry, materials.wall);
    }

    function createShoreRock(start) {
        const s = start + random() * CHUNK,
            side = random() < 0.5 ? -1 : 1;
        if (s > LENGTH - 4) return null;
        Track.at(s, river);
        Track.toWorld(s, side * ((side < 0 ? river.left : river.right) + 0.9), point);
        const geometry = Terrain.rockGeometry({
            s,
            x: point.x,
            y: point.y,
            z: point.z,
            radius: 1.1 + random() * 1.3,
            squash: 0.8,
            seed: random() * 99,
            baseHeight: 0.6,
        });
        return new THREE.Mesh(geometry, materials.wall);
    }

    function createSunShaft(start, isLast) {
        const s = start + random() * CHUNK;
        if (Track.sunlight(s) < 0.35 || isLast) return null;
        Track.toWorld(s, (random() - 0.5) * 14, point);
        const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3 + random() * 5, 40), materials.sunShaft);
        shaft.position.set(point.x, point.y + 17, point.z);
        shaft.rotation.set((random() - 0.5) * 0.2, -Track.headingAt(s) + (random() - 0.5) * 0.6, 0.35 + (random() - 0.5) * 0.15);
        shaft.updateMatrix();
        return shaft;
    }

    function createWallFall(fall) {
        const positions = [],
            uvs = [],
            along = [],
            indices = [],
            rows = 12;
        const widthAt = (s) => {
            Track.at(s, river);
            return fall.side < 0 ? river.left : river.right;
        };
        for (let i = 0; i <= rows; i++) {
            const k = i / rows,
                height = 32 * (1 - k),
                leave = smoothstep(0, 0.5, k); // 위는 벽에 붙고 아래로 갈수록 떨어진다
            for (let j = 0; j <= 4; j++) {
                const s = fall.s + (j / 4 - 0.5) * fall.width,
                    width = widthAt(s);
                Terrain.wallPoint(s, Math.max(height, 5), fall.side, wall);
                Track.toWorld(s, fall.side * (width - 1.6 - 1.2 * k - 1.5 * Math.sin((j / 4) * Math.PI)), point);
                positions.push(lerp(wall.x, point.x, leave), point.y + height, lerp(wall.z, point.z, leave));
                uvs.push(j / 4, 1 - k);
                along.push(fall.s);
                if (i < rows && j < 4) {
                    const a = i * 5 + j;
                    indices.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
                }
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setAttribute('aS', new THREE.Float32BufferAttribute(along, 1));
        geometry.setIndex(indices);
        fall.lat = fall.side * (widthAt(fall.s) - 2.6);
        Track.toWorld(fall.s, fall.lat, point);
        Object.assign(fall, { x: point.x, y: point.y, z: point.z });
        const mesh = new THREE.Mesh(geometry, materials.waterfall);
        mesh.renderOrder = 2;
        return mesh;
    }

    /* ---------- 공개 함수 ---------- */
    function init(targetScene, options) {
        scene = targetScene;
        foliagePerChunk = options.foliagePerChunk;
        materials = Terrain.createMaterials();
        card = Terrain.leafCardGeometry();
        placeObstacles();
        placeOrbs();
        placeWallFalls();
    }

    // 난수 순서가 코스 모양을 정하므로 아래 호출 순서를 바꾸면 풍경이 달라진다
    function buildChunk(index) {
        const start = -LEAD + index * CHUNK,
            isLast = start + CHUNK >= LENGTH;
        const inChunk = (s) => s >= start && s < start + CHUNK;
        const group = new THREE.Group(),
            foliage = createFoliageList();
        const add = (mesh) => mesh && group.add(mesh);
        group.matrixAutoUpdate = false;
        group.visible = false;

        add(createWall(start, -1));
        add(createWall(start, 1));
        add(createRiver(start));
        growWallFoliage(start, foliage);
        if (!isLast) growCanopy(start, foliage);
        for (const at of ARCHES) if (inChunk(at)) add(createArch(at, foliage));
        for (const rock of rocks) if (inChunk(rock.s)) add(createObstacleRock(rock));
        for (let i = 0; i < 7; i++) add(createShoreRock(start));
        for (let i = 0; i < 4; i++) add(createSunShaft(start, isLast));
        for (const fall of falls) if (inChunk(fall.s)) add(createWallFall(fall));
        const foliageMesh = foliage.build();
        add(foliageMesh);
        scene.add(group);
        chunks.push({ group, foliage: foliageMesh, foliageCount: foliage.count });
    }

    function buildLagoon() {
        lagoon = Lagoon.build(scene, materials, card);
    }

    // 플레이어 둘레의 조각만 그린다
    function updateVisibility(s, isEnding) {
        const current = Math.floor((s + LEAD) / CHUNK);
        chunks.forEach(({ group }, i) => {
            group.visible = isEnding ? i >= CHUNK_COUNT - 3 : i >= current - 1 && i <= current + 4;
        });
        lagoon.visible = isEnding || s > LENGTH - 420;
    }

    // 느린 기기에서 잎의 수를 줄인다(0~1)
    function setFoliageDensity(density) {
        for (const chunk of chunks) chunk.foliage.count = Math.floor(chunk.foliageCount * density);
    }

    return { CHUNK_COUNT, rocks, logs, orbs, falls, init, buildChunk, buildLagoon, updateVisibility, setFoliageDensity };
})();

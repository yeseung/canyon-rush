/* 제트스키와 라이더 모델. 상표는 가상의 이름이다. */
const UP = new THREE.Vector3(0, 1, 0);

const SkiModel = (() => {
    /* ---------- 형태 도우미 ---------- */
    // 단면들을 이어 만든 곡면. 단면 = [z, y, 반폭, 반높이, 각진 정도(1 = 타원), x]
    function loft(sections, segments = 28) {
        const positions = [],
            indices = [],
            stride = segments + 1;
        for (const [z, y, width, height, power = 1, x = 0] of sections)
            for (let j = 0; j <= segments; j++) {
                const angle = (j / segments) * TAU,
                    cos = Math.cos(angle),
                    sin = Math.sin(angle);
                positions.push(
                    x + width * Math.sign(cos) * Math.pow(Math.abs(cos), power),
                    y + height * Math.sign(sin) * Math.pow(Math.abs(sin), power),
                    z,
                );
            }
        for (let i = 0; i < sections.length - 1; i++)
            for (let j = 0; j < segments; j++) {
                const a = i * stride + j;
                indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
            }
        // 앞뒤 마개
        for (const i of [0, sections.length - 1]) {
            const [z, y, , , , x = 0] = sections[i],
                center = positions.length / 3;
            positions.push(x, y, z);
            for (let j = 0; j < segments; j++) {
                const a = i * stride + j;
                if (i) indices.push(a, center, a + 1);
                else indices.push(a, a + 1, center);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        weldSeam(geometry.attributes.normal, sections.length, stride);
        return geometry;
    }

    // 단면이 한 바퀴 돌아 만나는 곳의 이음매를 없앤다
    function weldSeam(normal, sectionCount, stride) {
        for (let i = 0; i < sectionCount; i++) {
            const a = i * stride,
                b = a + stride - 1;
            const x = normal.getX(a) + normal.getX(b),
                y = normal.getY(a) + normal.getY(b),
                z = normal.getZ(a) + normal.getZ(b);
            const length = Math.hypot(x, y, z) || 1;
            normal.setXYZ(a, x / length, y / length, z / length);
            normal.setXYZ(b, x / length, y / length, z / length);
        }
    }

    const standard = (color, roughness, metalness = 0, options = {}) =>
        new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, ...options });

    function add(parent, geometry, material) {
        const mesh = new THREE.Mesh(geometry, material);
        parent.add(mesh);
        return mesh;
    }

    const LIMB_LENGTH = 0.35,
        direction = new THREE.Vector3();
    function createLimb(material, startRadius, endRadius) {
        return new THREE.Mesh(new THREE.CylinderGeometry(endRadius, startRadius, LIMB_LENGTH, 16), material);
    }
    // 원통이 from에서 to까지 이어지도록 늘이고 돌린다
    function stretchLimb(mesh, from, to) {
        mesh.position.copy(from).lerp(to, 0.5);
        mesh.quaternion.setFromUnitVectors(UP, direction.copy(to).sub(from).normalize());
        mesh.scale.set(1, from.distanceTo(to) / LIMB_LENGTH, 1);
    }

    /* ---------- 텍스처와 재질 ---------- */
    function createCanvas(width, height, draw) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        draw(canvas.getContext('2d'));
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
    }

    function createLabelTexture() {
        const texture = createCanvas(360, 460, (g) => {
            const random = createRng(3);
            g.fillStyle = '#0b0f18';
            g.fillRect(0, 0, 360, 460);
            g.strokeStyle = '#dfe7f5';
            g.lineWidth = 5;
            g.strokeRect(9, 9, 342, 442);
            g.fillStyle = '#ff4a34';
            g.font = 'italic 900 50px Arial';
            g.textAlign = 'center';
            g.fillText('TORRENT', 180, 66);
            g.fillStyle = '#b9c6dd';
            g.fillRect(24, 84, 312, 3);
            g.globalAlpha = 0.75;
            for (let y = 104; y < 430; y += 13)
                for (let column = 0; column < 2; column++)
                    if (random() > 0.08) g.fillRect(28 + column * 158, y, 70 + random() * 70, 4);
            g.globalAlpha = 1;
            g.fillStyle = '#ff4a34';
            g.fillRect(28, 250, 40, 40);
            g.fillStyle = '#fff';
            g.font = '900 34px Arial';
            g.fillText('!', 48, 282);
            for (const [color, x, y, radius] of [
                ['#2f6bff', 210, 390, 17],
                ['#ff4a34', 300, 402, 11],
            ]) {
                g.fillStyle = color;
                g.beginPath();
                g.arc(x, y, radius, 0, 7);
                g.fill();
            }
        });
        texture.anisotropy = 8;
        return texture;
    }

    function createSleeveTexture() {
        return createCanvas(256, 256, (g) => {
            const random = createRng(8);
            g.fillStyle = '#1b2028';
            g.fillRect(0, 0, 256, 256);
            for (let i = 0; i < 46; i++) {
                const y = random() * 256;
                g.strokeStyle = random() < 0.5 ? '#0a0c10' : '#2c3440';
                g.lineWidth = 2 + random() * 7;
                g.beginPath();
                g.moveTo(0, y);
                g.bezierCurveTo(80, y + random() * 30 - 15, 170, y + random() * 30 - 15, 256, y);
                g.stroke();
            }
            for (const [color, x, width] of [
                ['#d92d1c', 8, 9],
                ['#d92d1c', 136, 9],
                ['#59667a', 20, 3],
                ['#59667a', 148, 3],
            ]) {
                g.fillStyle = color;
                g.fillRect(x, 0, width, 256);
            }
        });
    }

    function createMaterials({ color, vest, helmet }) {
        const sleeve = createSleeveTexture();
        return {
            gloss: standard(0x050609, 0.2, 0.3, { envMapIntensity: 0.7 }),
            matte: standard(0x07080b, 0.5, 0, { envMapIntensity: 0.45 }),
            paint: standard(color, 0.2, 0.3),
            gray: standard(0x39434f, 0.3, 0.55, { envMapIntensity: 0.8 }),
            pad: standard(0x0c0e13, 0.72, 0, { envMapIntensity: 0.45 }),
            red: standard(0xe02a1c, 0.45),
            glove: standard(0x0c0d10, 0.8, 0, { envMapIntensity: 0.6 }),
            gloveTrim: standard(0xff3a26, 0.5, 0, { emissive: 0x5a0d06, emissiveIntensity: 0.6 }),
            sleeve: standard(0xffffff, 0.8, 0, { map: sleeve, bumpMap: sleeve, bumpScale: 3, envMapIntensity: 0.55 }),
            vest: standard(vest, 0.5),
            suit: standard(0x14171d, 0.8),
            helmet: standard(helmet, 0.16, 0.2),
        };
    }

    /* ---------- 부품 ---------- */
    function addHull(ski, m, firstPerson) {
        const body = firstPerson ? m.gloss : m.paint,
            panel = firstPerson ? m.gray : m.paint;
        add(
            ski,
            loft([
                [-1.72, 0.3, 0.03, 0.05, 1],
                [-1.6, 0.24, 0.2, 0.16, 0.9],
                [-1.3, 0.18, 0.4, 0.25, 0.8],
                [-0.8, 0.12, 0.54, 0.3, 0.7],
                [0, 0.1, 0.6, 0.31, 0.65],
                [0.8, 0.1, 0.6, 0.3, 0.6],
                [1.45, 0.12, 0.55, 0.26, 0.55],
            ]),
            body,
        );
        add(
            ski,
            loft([
                [-1.5, 0.33, 0.24, 0.035, 0.7],
                [-0.8, 0.27, 0.6, 0.04, 0.6],
                [0.2, 0.25, 0.66, 0.045, 0.5],
                [1.5, 0.25, 0.6, 0.04, 0.5],
            ]),
            m.matte,
        );
        // 후드와 능선
        add(
            ski,
            loft([
                [-1.58, 0.34, 0.05, 0.05, 1],
                [-1.4, 0.42, 0.2, 0.14, 0.85],
                [-1.1, 0.5, 0.33, 0.22, 0.8],
                [-0.78, 0.58, 0.37, 0.28, 0.78],
                [-0.56, 0.62, 0.35, 0.29, 0.8],
                [-0.45, 0.62, 0.31, 0.24, 0.8],
            ]),
            m.gloss,
        );
        add(
            ski,
            loft([
                [-1.35, 0.55, 0.03, 0.02, 1],
                [-1.1, 0.69, 0.09, 0.04, 0.8],
                [-0.75, 0.85, 0.14, 0.05, 0.8],
                [-0.6, 0.89, 0.12, 0.03, 0.8],
            ]),
            m.matte,
        );
        for (const side of [-1, 1]) {
            add(
                ski,
                loft([
                    [-1.25, 0.46, 0.02, 0.05, 0.8, side * 0.28],
                    [-0.8, 0.52, 0.035, 0.16, 0.8, side * 0.385],
                    [-0.3, 0.5, 0.04, 0.2, 0.7, side * 0.42],
                    [0.3, 0.44, 0.03, 0.13, 0.8, side * 0.42],
                ]),
                panel,
            );
            // 사이드 미러
            add(
                ski,
                loft([
                    [-0.98, 0.8, 0.02, 0.02, 1, side * 0.36],
                    [-0.86, 0.8, 0.12, 0.045, 0.8, side * 0.42],
                    [-0.7, 0.8, 0.15, 0.05, 0.8, side * 0.43],
                    [-0.62, 0.8, 0.12, 0.035, 0.8, side * 0.42],
                ]),
                m.matte,
            );
            add(ski, new THREE.PlaneGeometry(0.2, 0.065), standard(0xb8d8ff, 0.05, 1)).position.set(side * 0.435, 0.8, -0.615);
            // 발판 턱
            add(
                ski,
                loft([
                    [-0.2, 0.37, 0.12, 0.07, 0.6, side * 0.5],
                    [0.6, 0.33, 0.1, 0.06, 0.6, side * 0.52],
                    [1.4, 0.33, 0.08, 0.05, 0.6, side * 0.5],
                ]),
                body,
            );
            // 계기판 옆 날개
            add(
                ski,
                loft([
                    [-0.8, 0.93, 0.02, 0.03, 1, side * 0.2],
                    [-0.68, 0.97, 0.05, 0.11, 0.7, side * 0.27],
                    [-0.56, 0.93, 0.045, 0.13, 0.7, side * 0.29],
                    [-0.44, 0.84, 0.03, 0.1, 0.8, side * 0.29],
                ]),
                panel,
            );
        }
        // 계기판 덮개
        add(
            ski,
            loft([
                [-0.98, 0.8, 0.06, 0.03, 1],
                [-0.86, 0.92, 0.17, 0.09, 0.8],
                [-0.72, 1.0, 0.235, 0.135, 0.72],
                [-0.62, 1.02, 0.255, 0.155, 0.68],
                [-0.575, 1.02, 0.25, 0.15, 0.68],
            ]),
            m.gloss,
        );
        // 중앙 콘솔과 시트
        add(
            ski,
            loft([
                [-0.5, 0.55, 0.24, 0.2, 0.6],
                [-0.2, 0.58, 0.2, 0.19, 0.6],
                [0.12, 0.54, 0.18, 0.18, 0.6],
                [0.42, 0.48, 0.18, 0.17, 0.6],
                [0.6, 0.46, 0.2, 0.17, 0.6],
            ]),
            m.matte,
        );
        add(
            ski,
            loft([
                [0.38, 0.5, 0.17, 0.2, 0.7],
                [0.7, 0.5, 0.21, 0.21, 0.65],
                [1.1, 0.52, 0.21, 0.2, 0.65],
                [1.4, 0.46, 0.17, 0.13, 0.7],
            ]),
            m.pad,
        );
        if (firstPerson) {
            const label = add(
                ski,
                new THREE.PlaneGeometry(0.25, 0.32),
                standard(0xffffff, 0.3, 0.1, { map: createLabelTexture(), emissive: 0x223044, emissiveIntensity: 0.25 }),
            );
            label.position.set(0, 0.735, 0.1);
            label.rotation.x = -Math.PI / 2 + 0.22;
        }
    }

    function addDashboard(ski, m, screenTexture) {
        const dash = new THREE.Group();
        dash.position.set(0, 0.985, -0.56);
        dash.rotation.x = -0.5;
        dash.scale.setScalar(1.32);
        ski.add(dash);
        add(
            dash,
            loft([
                [-0.05, 0, 0.19, 0.12, 0.55],
                [0, 0, 0.2, 0.125, 0.5],
                [0.035, 0, 0.17, 0.1, 0.5],
            ]),
            m.gloss,
        );
        add(dash, new THREE.PlaneGeometry(0.27, 0.145), standard(0x05070a, 0.12, 0.2)).position.z = 0.037;
        add(
            dash,
            new THREE.PlaneGeometry(0.225, 0.108),
            screenTexture ? new THREE.MeshBasicMaterial({ map: screenTexture }) : m.red,
        ).position.z = 0.041;
        for (const side of [-1, 1])
            add(dash, new THREE.SphereGeometry(0.016, 10, 8), side < 0 ? m.red : m.gray).position.set(side * 0.165, -0.05, 0.03);
    }

    function addHandlebar(ski, m) {
        const bar = new THREE.Group();
        bar.position.set(0, 0.9, -0.2);
        bar.rotation.x = 0.12;
        ski.add(bar);
        add(
            bar,
            loft([
                [-0.095, 0, 0.17, 0.03, 0.7],
                [-0.06, 0.015, 0.235, 0.062, 0.65],
                [0.02, 0.02, 0.255, 0.07, 0.6],
                [0.085, 0, 0.23, 0.055, 0.65],
                [0.115, -0.01, 0.17, 0.03, 0.7],
            ]),
            m.pad,
        );
        add(
            bar,
            loft([
                [-0.1, -0.13, 0.07, 0.12, 0.7],
                [0.06, -0.13, 0.07, 0.12, 0.7],
            ]),
            m.matte,
        );
        const horizontal = (geometry) => geometry.rotateZ(Math.PI / 2);
        for (const side of [-1, 1]) {
            const tube = add(bar, horizontal(new THREE.CylinderGeometry(0.021, 0.021, 0.36, 12)), m.matte);
            tube.position.set(side * 0.37, 0.005, 0.05);
            tube.rotation.y = -side * 0.18;
            const grip = add(bar, horizontal(new THREE.CylinderGeometry(0.028, 0.028, 0.17, 14)), m.pad);
            grip.position.set(side * 0.45, 0.005, 0.065);
            grip.rotation.y = -side * 0.18;
            add(bar, new THREE.BoxGeometry(0.08, 0.075, 0.07), m.gloss).position.set(side * 0.3, 0, 0.04);
            add(bar, new THREE.SphereGeometry(0.013, 8, 6), m.red).position.set(side * 0.3, 0.04, 0.055);
            const lever = add(bar, new THREE.CapsuleGeometry(0.009, 0.15, 4, 8), m.gray);
            lever.rotation.set(0, -side * 0.1, Math.PI / 2);
            lever.position.set(side * 0.42, -0.01, -0.03);
        }
        return bar;
    }

    // 장갑 낀 손. wrist는 팔이 이어지는 자리
    function addHand(bar, m, side, scale) {
        const hand = new THREE.Group();
        hand.position.set(side * 0.455, 0.02, 0.07);
        hand.rotation.y = -side * 0.2;
        hand.scale.setScalar(scale);
        bar.add(hand);

        const palm = add(hand, new THREE.SphereGeometry(1, 20, 14), m.glove);
        palm.scale.set(0.055, 0.038, 0.062);
        palm.position.set(0, 0.026, 0.038);
        const knuckles = add(hand, new THREE.CapsuleGeometry(0.0165, 0.062, 6, 12), m.glove);
        knuckles.rotation.z = Math.PI / 2;
        knuckles.position.set(0, 0.052, 0);
        for (const q of [-1, 1]) {
            const piping = add(hand, new THREE.CapsuleGeometry(0.0032, 0.075, 4, 8), m.gloveTrim);
            piping.rotation.z = Math.PI / 2;
            piping.position.set(0, 0.0655, 0.004 + q * 0.0085);
        }
        for (let finger = 0; finger < 4; finger++) {
            const x = (finger - 1.5) * 0.0265;
            const upper = add(hand, new THREE.CapsuleGeometry(0.0135, 0.034, 5, 10), m.glove);
            upper.position.set(x, 0.034, -0.028);
            upper.rotation.x = 1.05;
            const lower = add(hand, new THREE.CapsuleGeometry(0.0125, 0.03, 5, 10), m.glove);
            lower.position.set(x, 0, -0.047);
            lower.rotation.x = 0.05;
            const ring = add(hand, new THREE.TorusGeometry(0.0142, 0.0028, 6, 14), m.gloveTrim);
            ring.position.set(x, 0.036, -0.026);
            ring.rotation.x = -0.5;
        }
        const thumb = add(hand, new THREE.CapsuleGeometry(0.0145, 0.05, 5, 10), m.glove);
        thumb.position.set(-side * 0.056, 0.008, 0.02);
        thumb.rotation.set(1.1, 0, side * 0.7);
        const cuffRing = add(hand, new THREE.TorusGeometry(0.0435, 0.0038, 8, 24), m.gloveTrim);
        cuffRing.position.set(0, 0.028, 0.105);
        cuffRing.rotation.x = 0.15;
        const cuff = add(hand, new THREE.CylinderGeometry(0.041, 0.045, 0.05, 16), m.glove);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.set(0, 0.028, 0.095);
        add(hand, new THREE.BoxGeometry(0.018, 0.006, 0.05), m.gloveTrim).position.set(side * 0.02, 0.062, 0.05);

        const wrist = new THREE.Object3D();
        wrist.position.set(0, 0.028, 0.11);
        hand.add(wrist);
        return { hand, wrist };
    }

    function addArm(ski, m, side) {
        const forearm = createLimb(m.sleeve, 0.044, 0.062),
            upperArm = createLimb(m.sleeve, 0.062, 0.074);
        ski.add(forearm, upperArm);
        return { side, forearm, upperArm, elbow: add(ski, new THREE.SphereGeometry(0.063, 14, 10), m.sleeve) };
    }

    // 3인칭에서만 보이는 라이더의 몸
    function addRider(ski, m) {
        const body = new THREE.Group();
        ski.add(body);
        const torso = add(
            body,
            loft([
                [-0.02, 0, 0.14, 0.1, 0.8],
                [0.12, 0, 0.18, 0.125, 0.75],
                [0.34, 0, 0.215, 0.14, 0.7],
                [0.46, 0, 0.17, 0.11, 0.8],
                [0.53, 0, 0.07, 0.07, 1],
            ]),
            m.vest,
        );
        torso.rotation.x = -Math.PI / 2 - 0.38;
        torso.position.set(0, 0.72, 0.78);
        add(body, new THREE.CylinderGeometry(0.055, 0.07, 0.16, 14), m.suit).position.set(0, 1.24, 0.56);

        const head = new THREE.Group();
        head.position.set(0, 1.37, 0.55);
        body.add(head);
        add(head, new THREE.SphereGeometry(0.145, 24, 18), m.helmet).scale.set(0.93, 1.05, 1.12);
        add(head, new THREE.SphereGeometry(0.137, 20, 12, 0, 6.3, 1.05, 0.75), standard(0x0a1420, 0.05, 0.9)).position.z = -0.025;
        add(head, new THREE.BoxGeometry(0.05, 0.045, 0.05), m.gloss).position.set(0, 0.165, -0.05); // 헬멧캠

        for (const side of [-1, 1]) {
            const hip = new THREE.Vector3(side * 0.13, 0.74, 0.8),
                knee = new THREE.Vector3(side * 0.33, 0.74, 0.32),
                ankle = new THREE.Vector3(side * 0.42, 0.4, 0.5);
            const thigh = createLimb(m.suit, 0.085, 0.07),
                shin = createLimb(m.suit, 0.068, 0.05);
            stretchLimb(thigh, hip, knee);
            stretchLimb(shin, knee, ankle);
            body.add(thigh, shin);
            add(body, new THREE.SphereGeometry(0.072, 12, 10), m.suit).position.copy(knee);
            const foot = add(body, new THREE.SphereGeometry(1, 12, 8), m.gloss);
            foot.scale.set(0.05, 0.04, 0.12);
            foot.position.set(side * 0.43, 0.37, 0.45);
        }
        return { body, head };
    }

    /* ---------- 조립 ---------- */
    // screenTexture를 주면 1인칭용(검은 선체, 살아 있는 계기판)으로 만든다
    function create({ color, vest, helmet, screenTexture = null }) {
        const firstPersonBuild = Boolean(screenTexture);
        const group = new THREE.Group(),
            m = createMaterials({ color, vest, helmet });
        addHull(group, m, firstPersonBuild);
        addDashboard(group, m, screenTexture);
        const bar = addHandlebar(group, m);
        const hands = [-1, 1].map((side) => addHand(bar, m, side, firstPersonBuild ? 1.5 : 1.2));
        const arms = [-1, 1].map((side) => addArm(group, m, side));
        const { body, head } = addRider(group, m);
        const wrist = new THREE.Vector3(),
            elbow = new THREE.Vector3(),
            shoulder = new THREE.Vector3(),
            raisedHand = new THREE.Vector3();

        const ski = {
            group,
            cheer: 0, // 0~1, 오른손을 든 정도
            // 조향에 맞춰 핸들·팔·머리를 움직인다
            pose(steer, firstPerson) {
                bar.rotation.y = -steer * 0.42;
                group.updateMatrixWorld(true);
                body.visible = !firstPerson;
                arms.forEach((arm, i) => {
                    hands[i].wrist.getWorldPosition(wrist);
                    group.worldToLocal(wrist);
                    if (firstPerson) shoulder.set(arm.side * 0.46, 1.02, 1.0);
                    else shoulder.set(arm.side * 0.2, 1.17, 0.62);
                    const isWaving = ski.cheer > 0 && arm.side > 0;
                    hands[i].hand.visible = !isWaving;
                    if (isWaving)
                        wrist.lerp(raisedHand.set(0.5, 1.95 + 0.08 * Math.sin(performance.now() * 0.012), 0.5), ski.cheer);
                    elbow.copy(wrist).lerp(shoulder, 0.52);
                    elbow.x += arm.side * (firstPerson ? 0.2 : 0.12);
                    elbow.y -= firstPerson ? 0.2 : 0.1;
                    stretchLimb(arm.forearm, wrist, elbow);
                    stretchLimb(arm.upperArm, elbow, shoulder);
                    arm.elbow.position.copy(elbow);
                });
                head.rotation.set(0, -steer * 0.5, -steer * 0.2);
                body.rotation.z = -steer * 0.12;
            },
        };
        return ski;
    }

    return { create };
})();

/* 코드로 그리는 텍스처 */
const Textures = (() => {
    // 이어 붙여도 경계가 없는 노이즈. R 큰 얼룩, G 잔무늬, B·A 거품 무늬
    function createNoise() {
        const size = 256,
            data = new Uint8Array(size * size * 4),
            random = createRng(5);

        const createLattice = (period) => {
            const grid = [];
            for (let i = 0; i < period * period; i++) grid.push(random());
            const value = (i, j) => grid[(i % period) + (j % period) * period];
            return (x, y) => {
                x *= period;
                y *= period;
                const a = Math.floor(x),
                    b = Math.floor(y);
                let u = x - a,
                    v = y - b;
                u = u * u * (3 - 2 * u);
                v = v * v * (3 - 2 * v);
                return lerp(lerp(value(a, b), value(a + 1, b), u), lerp(value(a, b + 1), value(a + 1, b + 1), u), v);
            };
        };
        // 가장 가까운 두 점까지의 거리 차 → 세포 모양 무늬
        const createCells = (period) => {
            const points = [];
            for (let i = 0; i < period * period; i++) points.push([random(), random()]);
            return (x, y) => {
                x *= period;
                y *= period;
                const a = Math.floor(x),
                    b = Math.floor(y);
                let nearest = 9,
                    second = 9;
                for (let i = -1; i < 2; i++)
                    for (let j = -1; j < 2; j++) {
                        const p = points[((a + i + period) % period) + ((b + j + period) % period) * period];
                        const dx = a + i + p[0] - x,
                            dy = b + j + p[1] - y,
                            d = dx * dx + dy * dy;
                        if (d < nearest) {
                            second = nearest;
                            nearest = d;
                        } else if (d < second) second = d;
                    }
                return Math.sqrt(second) - Math.sqrt(nearest);
            };
        };

        const [n4, n8, n16, n32, n64] = [4, 8, 16, 32, 64].map(createLattice);
        const bigCells = createCells(9),
            smallCells = createCells(22);
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
                const u = x / size,
                    v = y / size,
                    k = (x + y * size) * 4;
                data[k] = 255 * (n4(u, v) * 0.5 + n8(u, v) * 0.27 + n16(u, v) * 0.15 + n32(u, v) * 0.08);
                data[k + 1] = 255 * (n16(u, v) * 0.45 + n32(u, v) * 0.33 + n64(u, v) * 0.22);
                const wx = (u + (n16(u, v) - 0.5) * 0.06 + 1) % 1,
                    wy = (v + (n16(v, u) - 0.5) * 0.06 + 1) % 1;
                const foam = (cells, gain) => 1 - clamp(cells(wx, wy) * gain, 0, 1);
                data[k + 2] = 255 * foam(bigCells, 1.7);
                data[k + 3] = 255 * foam(smallCells, 1.6);
            }
        const texture = new THREE.DataTexture(data, size, size);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = 8;
        texture.needsUpdate = true;
        return texture;
    }

    // 2x2 잎 그림판: 0 양치류, 1 넓은 잎, 2 담쟁이, 3 덩굴 줄기
    function createLeafAtlas() {
        const size = 1024,
            half = 512,
            random = createRng(21);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const g = canvas.getContext('2d');

        const drawLeaf = (x, y, length, width, angle, brightness) => {
            g.save();
            g.translate(x, y);
            g.rotate(angle);
            const v = brightness | 0,
                fill = g.createLinearGradient(-width, 0, width, 0);
            fill.addColorStop(0, `rgb(${(v * 0.75) | 0},${v},${(v * 0.62) | 0})`);
            fill.addColorStop(0.49, `rgb(${(v * 0.9) | 0},${Math.min(255, v * 1.15) | 0},${(v * 0.7) | 0})`);
            fill.addColorStop(0.52, `rgb(${(v * 0.5) | 0},${(v * 0.68) | 0},${(v * 0.42) | 0})`);
            fill.addColorStop(1, `rgb(${(v * 0.6) | 0},${(v * 0.85) | 0},${(v * 0.5) | 0})`);
            g.fillStyle = fill;
            g.beginPath();
            g.moveTo(0, 0);
            g.bezierCurveTo(width * 1.1, length * 0.25, width * 0.8, length * 0.7, 0, length);
            g.bezierCurveTo(-width * 0.8, length * 0.7, -width * 1.1, length * 0.25, 0, 0);
            g.fill();
            g.restore();
        };
        const inTile = (tile, draw) => {
            const x = (tile % 2) * half,
                y = (tile >> 1) * half;
            g.save();
            g.beginPath();
            g.rect(x, y, half, half);
            g.clip();
            g.translate(x, y);
            draw();
            g.restore();
        };

        inTile(0, () => {
            for (let k = 0; k < 11; k++) {
                const startAngle = (k / 10 - 0.5) * 3.0 + (random() - 0.5) * 0.2,
                    brightness = 95 + random() * 110;
                let x = 256,
                    y = 60,
                    angle = startAngle;
                for (let i = 0; i < 34; i++) {
                    const length = 44 * Math.sin(Math.PI * Math.min(1, 0.15 + i / 36)) + 4;
                    drawLeaf(x, y, length, 5.5, angle + 1.25, brightness * (0.8 + random() * 0.3));
                    drawLeaf(x, y, length, 5.5, angle - 1.25, brightness * (0.8 + random() * 0.3));
                    x -= Math.sin(angle) * 12;
                    y += Math.cos(angle) * 12;
                    angle *= 0.965;
                }
            }
        });
        inTile(1, () => {
            for (let i = 0; i < 150; i++) {
                const a = random() * 6.28,
                    r = Math.sqrt(random()) * 165,
                    length = 50 + random() * 50;
                drawLeaf(
                    256 + Math.cos(a) * r,
                    235 + Math.sin(a) * r,
                    length,
                    length * 0.3,
                    (random() - 0.5) * 2.6,
                    55 + i * 0.95 + random() * 45,
                );
            }
        });
        inTile(2, () => {
            for (let k = 0; k < 30; k++) {
                let x = 40 + random() * 432,
                    y = 10 + random() * 70;
                const count = 12 + random() * 26,
                    brightness = 70 + k * 4;
                for (let i = 0; i < count && y < 480; i++) {
                    const length = 22 + random() * 17;
                    drawLeaf(x, y, length, length * 0.42, (random() - 0.5) * 2, brightness * (0.8 + random() * 0.4));
                    x += (random() - 0.5) * 12;
                    y += 12;
                    x = clamp(x, 24, 488);
                }
            }
        });
        inTile(3, () => {
            for (let k = 0; k < 13; k++) {
                let x = 40 + random() * 430,
                    y = 0;
                const bottom = 280 + random() * 220,
                    v = 95 + random() * 70;
                g.strokeStyle = `rgb(${v},${(v * 0.95) | 0},${(v * 0.65) | 0})`;
                g.lineWidth = 2 + random() * 3;
                g.beginPath();
                g.moveTo(x, 0);
                while (y < bottom) {
                    x += (random() - 0.5) * 7;
                    y += 16;
                    g.lineTo(x, y);
                }
                g.stroke();
                if (k % 2)
                    for (let i = 0; i < 14; i++)
                        drawLeaf(x + (random() - 0.5) * 22, random() * bottom, 20, 7, (random() - 0.5) * 2, 90 + random() * 80);
            }
        });

        const texture = new THREE.CanvasTexture(canvas);
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.anisotropy = 4;
        texture.flipY = false;
        return texture;
    }

    return { createNoise, createLeafAtlas };
})();

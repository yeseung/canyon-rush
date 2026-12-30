/* 강 경로. 모든 위치는 s(출발선부터의 거리)와 lat(중심선에서 옆으로 벗어난 거리)로 다룬다. */
const Track = (() => {
    const { length: LENGTH, lead: LEAD, drops: DROPS, fallHeight } = CONFIG.track;
    const COUNT = LENGTH + LEAD + 2;
    const samples = {};
    for (const name of ['x', 'y', 'z', 'heading', 'left', 'right', 'rough', 'cover']) samples[name] = new Float64Array(COUNT);

    // 2구간: 덩굴 지붕이 닫혀 어두워지는 정도(0~1)
    const darkness = (s) => smoothstep(1000, 1120, s) * (1 - smoothstep(1880, 2010, s));
    // 나무 틈으로 햇빛이 드는 정도(0~1). 셰이더의 sunS()와 같은 식이어야 한다.
    const sunlight = (s) =>
        smoothstep(0.05, 0.75, Math.sin(s * 0.021 + 1) * 0.6 + Math.sin(s * 0.0083 + 2) * 0.5) * (1 - 0.8 * darkness(s));

    // 강 옆으로 튀어나온 바위 벽들
    function createButtresses() {
        const random = createRng(11),
            list = [];
        for (let s = 70; s < LENGTH - 120; s += 38 + random() * 46)
            list.push({ s, onRight: random() >= 0.5, depth: 2 + random() * 3, width: 5 + random() * 7 });
        return list;
    }

    function buildSamples() {
        const buttresses = createButtresses();
        let x = 0,
            z = 0;
        for (let i = 0; i < COUNT; i++) {
            const s = i - LEAD;
            const bend = smoothstep(40, 190, s) * (1 - smoothstep(LENGTH - 300, LENGTH - 110, s));
            const heading = bend * (0.84 * Math.sin(s / 47 + 0.4) + 0.36 * Math.sin(s / 24 + 1.3) + 0.2 * Math.sin(s / 95));
            samples.heading[i] = heading;
            samples.x[i] = x;
            samples.z[i] = z;
            x += Math.sin(heading);
            z -= Math.cos(heading);

            let y = -s * 0.011,
                rough = 0.32 + 0.18 * Math.sin(s / 37);
            for (const [at, height] of DROPS) {
                y -= height * smoothstep(at - 1.2, at + 2.6, s);
                const lip = (s - at + 2) / 3.6; // 낙하 직전의 도약대
                y += 0.5 * Math.exp(-lip * lip);
                const rapid = (s - at - 9) / 17;
                rough += Math.exp(-rapid * rapid);
            }
            samples.y[i] = y;
            samples.rough[i] = rough * (1 - 0.6 * smoothstep(LENGTH - 70, LENGTH - 20, s));

            const width = 8.6 + 1.9 * Math.sin(s / 61) + 1.1 * Math.sin(s / 19 + 2);
            let left = width,
                right = width;
            for (const b of buttresses) {
                const q = (s - b.s) / b.width,
                    bulge = b.depth * Math.exp(-q * q * q * q);
                if (b.onRight) right -= bulge;
                else left -= bulge;
            }
            left += fbm(s / 7, 3) * 1.1;
            right += fbm(s / 7, 90) * 1.1;
            samples.left[i] = Math.max(4.6, left);
            samples.right[i] = Math.max(4.6, right);
            samples.cover[i] = 0.25 + 0.35 * Math.sin(s / 83 + 1) + 0.75 * darkness(s);
        }
    }
    buildSamples();

    // s 지점의 강 정보를 out에 채운다: x y z heading left right rough cover
    function at(s, out) {
        const f = s + LEAD;
        const i = clamp(Math.floor(f), 0, COUNT - 2),
            j = i + 1;
        const k = f - i,
            q = clamp(k, 0, 1);
        out.x = samples.x[i] + (samples.x[j] - samples.x[i]) * k;
        out.z = samples.z[i] + (samples.z[j] - samples.z[i]) * k;
        out.y = samples.y[i] + (samples.y[j] - samples.y[i]) * q;
        out.heading = samples.heading[i] + (samples.heading[j] - samples.heading[i]) * q;
        out.left = samples.left[i] + (samples.left[j] - samples.left[i]) * q;
        out.right = samples.right[i] + (samples.right[j] - samples.right[i]) * q;
        out.rough = samples.rough[i] + (samples.rough[j] - samples.rough[i]) * q;
        out.cover = samples.cover[i];
        return out;
    }

    const scratch = {};
    const headingAt = (s) => at(s, scratch).heading;
    const roughAt = (s) => at(s, scratch).rough;
    const coverAt = (s) => clamp(at(s, scratch).cover, 0, 1);
    const centerLat = (point) => (point.right - point.left) / 2;

    // 월드 좌표 → (s, lat). guess는 직전 위치.
    function project(x, z, guess, out) {
        let s = guess,
            lat = 0;
        for (let n = 0; n < 4; n++) {
            at(s, scratch);
            const sin = Math.sin(scratch.heading),
                cos = Math.cos(scratch.heading),
                dx = x - scratch.x,
                dz = z - scratch.z;
            lat = dx * cos + dz * sin;
            s += dx * sin - dz * cos;
        }
        out.s = s;
        out.lat = lat;
        return out;
    }

    // (s, lat) → 월드 좌표. y는 물결이 없는 강 높이.
    function toWorld(s, lat, out) {
        at(s, scratch);
        out.x = scratch.x + Math.cos(scratch.heading) * lat;
        out.z = scratch.z + Math.sin(scratch.heading) * lat;
        out.y = scratch.y;
        return out;
    }

    const seaLevel = () => samples.y[LENGTH + LEAD] - fallHeight;
    const isPastFall = (s) => s > LENGTH + 0.6;
    // 강 셰이더의 wave()와 같은 식이어야 보트가 물에 맞게 뜬다.
    const wave = (s, lat, t) =>
        0.34 * Math.sin(s * 0.35 - t * 1.7 + lat * 0.2) +
        0.2 * Math.sin(s * 0.83 + lat * 0.55 - t * 2.4) +
        0.14 * Math.sin(lat * 0.95 - s * 0.5 + t * 1.8);

    function waterHeight(s, lat, t) {
        if (isPastFall(s)) return seaLevel() + 0.16 * Math.sin(s * 0.11 + t) + 0.1 * Math.sin(lat * 0.17 - t * 1.3);
        at(s, scratch);
        return scratch.y + wave(s, lat, t) * scratch.rough;
    }

    return {
        LENGTH,
        LEAD,
        DROPS,
        at,
        headingAt,
        roughAt,
        coverAt,
        centerLat,
        project,
        toWorld,
        waterHeight,
        seaLevel,
        isPastFall,
        sunlight,
        darkness,
    };
})();

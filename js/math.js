/* 수학 도우미 */
const TAU = 6.28318;
const clamp = (x, min, max) => (x < min ? min : x > max ? max : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (from, to, x) => {
    x = clamp((x - from) / (to - from), 0, 1);
    return x * x * (3 - 2 * x);
};
// current를 target 쪽으로 초당 rate의 속도로 부드럽게 옮긴 값
const follow = (current, target, rate, dt) => current + (target - current) * Math.min(1, dt * rate);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// -size/2 ~ size/2 사이의 난수
const spread = (size) => (Math.random() - 0.5) * size;
const randomSide = () => (Math.random() < 0.5 ? -1 : 1);

// 같은 씨앗이면 언제나 같은 순서가 나오는 난수. 코스 모양을 고정하는 데 쓴다.
function createRng(seed) {
    return () => {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 값 노이즈, 결과는 -1 ~ 1
function valueNoise(x, y) {
    const ix = Math.floor(x),
        iy = Math.floor(y);
    let u = x - ix,
        v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), u), lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), u), v) * 2 - 1;
}

const fbm = (x, y) => valueNoise(x, y) * 0.55 + valueNoise(x * 2.1 + 7, y * 2.1) * 0.28 + valueNoise(x * 4.3, y * 4.3 + 3) * 0.17;

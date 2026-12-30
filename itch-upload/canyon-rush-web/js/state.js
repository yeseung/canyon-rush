/* 여러 모듈이 함께 보는 게임 상태 */
const Phase = {
    LOADING: 'loading',
    TITLE: 'title',
    COUNTDOWN: 'countdown',
    PLAYING: 'playing',
    PAUSED: 'paused',
    FAILED: 'failed',
    ENDING: 'ending',
};

const game = {
    phase: Phase.LOADING,
    clock: 0, // 게임 속 시간(초). 슬로모션이면 천천히 흐른다
    timeScale: 1,
    phaseTime: 0, // 실패·엔딩이 시작된 뒤 흐른 실제 시간
    countdown: 0,
    timeLeft: 0,
    runTime: 0,
    checkpoint: 0, // 마지막으로 통과한 관문
    autopilot: false,
    outside: false, // 엔딩에서 3인칭 카메라로 바뀐 상태
    landed: false,
    landedAt: 0,
    won: false,
    ringCombo: 0,
    lastRingAt: 0,
    stats: { rings: 0, closeCalls: 0, airTime: 0, hits: 0, topSpeed: 0 },
    reduceMotion: matchMedia('(prefers-reduced-motion:reduce)').matches,
};

const player = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    s: 0,
    lat: 0,
    yaw: 0,
    yawRate: 0,
    pitch: 0,
    pitchRate: 0,
    roll: 0,
    rollRate: 0,
    steer: 0, // -1 왼쪽 ~ 1 오른쪽, 입력을 부드럽게 따라간 값
    slip: 0, // 옆으로 미끄러지는 속도
    carve: 0, // 선회의 격렬함. 물보라와 소리에 쓴다
    boost: 0.5,
    hull: 100,
    boosting: false,
    inWater: true,
    airTime: 0,
    crashed: false,
    leading: false,
    lastHitAt: 0,
    get speed() {
        return Math.hypot(this.vx, this.vz);
    },
};

const rival = {
    x: 0,
    y: 0,
    z: 0,
    vy: 0,
    s: 0,
    lat: 0,
    latRate: 0,
    speed: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    inWater: true,
    wasAirborne: false,
    timeAtSea: 0, // 폭포를 넘은 뒤 흐른 시간
};

// 화면에 겹치는 효과의 세기(0~1). 매 프레임 줄어든다
const screenFx = { shake: 0, flash: 0, wet: 0, hurt: 0, underwater: 0, fade: 0 };
const raise = (name, amount, limit = 1) => {
    screenFx[name] = Math.min(limit, screenFx[name] + amount);
};

function decayScreenFx(dt) {
    screenFx.shake *= Math.exp(-dt * 4.5);
    screenFx.flash *= Math.exp(-dt * 3.6);
    screenFx.hurt *= Math.exp(-dt * 2);
    screenFx.wet = Math.max(0, screenFx.wet - dt * 0.34);
    screenFx.underwater = Math.max(0, screenFx.underwater - dt);
}

const addBoost = (amount) => {
    player.boost = Math.min(1, player.boost + amount);
};
const repairHull = (amount) => {
    player.hull = Math.min(100, player.hull + amount);
};

// 플레이어를 s에 세우고 라이벌을 조금 앞에 둔다
function placeRacers(s, speed) {
    const spot = Track.toWorld(s, 0, {}),
        heading = Track.headingAt(s);
    Object.assign(player, {
        x: spot.x,
        y: Track.waterHeight(s, 0, game.clock),
        z: spot.z,
        vx: Math.sin(heading) * speed,
        vy: 0,
        vz: -Math.cos(heading) * speed,
        s,
        lat: 0,
        yaw: heading,
        yawRate: 0,
        pitch: 0,
        pitchRate: 0,
        roll: 0,
        rollRate: 0,
        boost: 0.5,
        hull: 100,
        inWater: true,
        airTime: 0,
        crashed: false,
        leading: false,
    });
    const rivalS = s + CONFIG.rival.startGap;
    Object.assign(rival, {
        s: rivalS,
        lat: 0,
        speed: speed + 4,
        y: Track.waterHeight(rivalS, 0, game.clock),
        vy: 0,
        timeAtSea: 0,
    });
    screenFx.hurt = 0;
    WakeMap.clearRipples();
}

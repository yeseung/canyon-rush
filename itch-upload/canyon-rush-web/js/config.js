/* 게임 전체 설정. 난이도와 코스를 바꾸려면 이 파일부터 본다. */
const CONFIG = {
    track: {
        length: 3000, // 강 길이(m)
        lead: 100, // 출발선 뒤로 미리 만들어 두는 길이(m)
        chunk: 50, // 지형을 나누는 단위(m)
        fallHeight: 30, // 마지막 폭포 높이(m)
        drops: [
            [300, 1.7],
            [585, 2.2],
            [930, 2.6],
            [1270, 2],
            [1590, 3],
            [1905, 2.4],
            [2210, 3.2],
            [2480, 2.4],
        ], // 급류 낙하 [위치, 높이]
    },
    race: {
        sectionLength: 1000, // 관문 간격(m)
        sectionTimes: [36, 30, 29], // 구간마다 주어지는 시간(초)
        gateRepair: 35, // 관문 통과 시 선체 회복
        ringsForBonus: 40, // 등급 가산점을 받는 링 개수
        runTimes: [82, 89], // 등급 가산점을 받는 기록(초): 2점, 1점
    },
    physics: {
        step: 1 / 120,
        maxStepsPerFrame: 14,
        gravity: 13,
        thrust: 18.5,
        boostThrust: 31,
        drag: 0.0174,
        grip: 6.2,
        turnRate: 1.9,
        boostDrain: 0.36,
        boostRegen: 0.03,
        hullRegen: 3,
        hullRegenDelay: 4,
        damage: { wall: 0.55, rock: 1.15, log: 0.7, rival: 1, max: 15 },
    },
    rival: { cruise: 31, targetGap: 28, finalSprint: 32.5, startGap: 26 },
    storage: { best: 'canyon-best', language: 'canyon-language' },
};

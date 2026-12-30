/* 화면 크기에 맞추고, 느린 기기에서는 화질을 낮춰 속도를 지킨다 */
const Quality = (() => {
    const isMobile = matchMedia('(pointer:coarse)').matches;
    const MAX_RATIO = Math.min(devicePixelRatio || 1, isMobile ? 1.35 : 1.6);
    const CHECK_INTERVAL = 2.5,
        SLOW_FRAME = 23,
        FAST_FRAME = 13.5; // 초, ms, ms
    let renderer,
        width = 0,
        height = 0,
        ratio = Math.min(MAX_RATIO, isMobile ? 1 : 1.25);
    let foliage = 1,
        frameTime = 16,
        sinceCheck = 0,
        hasLowered = false;

    function resize(force = false) {
        if (!force && innerWidth === width && innerHeight === height) return;
        width = innerWidth;
        height = innerHeight;
        const w = Math.round(width * ratio),
            h = Math.round(height * ratio);
        renderer.setSize(w, h, false);
        GameCamera.camera.aspect = width / height;
        PostFx.resize(w, h);
        Particles.setPixelScale(height * ratio);
    }

    // 해상도 → 식생과 입자 → 다시 해상도 순으로 줄인다
    function lower() {
        hasLowered = true;
        if (ratio > 0.8) ratio *= 0.85;
        else if (foliage > 0.45) {
            foliage = Math.max(0.45, foliage - 0.2);
            World.setFoliageDensity(foliage);
            Particles.amount = 0.65;
        } else ratio *= 0.88;
    }

    function adapt(frameSeconds) {
        frameTime = lerp(frameTime, frameSeconds * 1000, 0.05);
        sinceCheck += frameSeconds;
        if (sinceCheck < CHECK_INTERVAL) return;
        if (frameTime > SLOW_FRAME && (ratio > 0.55 || foliage > 0.45)) lower();
        else if (frameTime < FAST_FRAME && ratio < MAX_RATIO && !hasLowered) ratio = Math.min(MAX_RATIO, ratio * 1.08);
        else return;
        sinceCheck = 0;
        resize(true);
    }

    return {
        isMobile,
        resize,
        adapt,
        foliagePerChunk: isMobile ? 1700 : 3300,
        init(targetRenderer) {
            renderer = targetRenderer;
            renderer.setPixelRatio(1); // 배율은 resize에서 직접 곱한다
        },
    };
})();

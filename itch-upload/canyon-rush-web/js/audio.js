/* 소리. 녹음 파일 없이 Web Audio로 실시간 합성한다. */
const Sound = (() => {
    const VOLUME = 0.85;
    let context,
        master,
        underwaterFilter,
        sfx,
        musicBus,
        enabled = true;
    const buffers = {},
        loops = {},
        engine = {},
        rivalEngine = {};

    const isReady = () => Boolean(context);
    const now = (delay = 0) => (context ? context.currentTime + delay : 0);

    /* ---------- 노드 도우미 ---------- */
    function createGain(value, destination) {
        const gain = context.createGain();
        gain.gain.value = value;
        gain.connect(destination);
        return gain;
    }

    function createFilter(type, frequency, q, destination) {
        const filter = context.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        filter.Q.value = q;
        filter.connect(destination);
        return filter;
    }

    function createOscillator(type, frequency, destination) {
        const oscillator = context.createOscillator();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        oscillator.connect(destination);
        oscillator.start();
        return oscillator;
    }

    function createNoiseBuffer(isPink) {
        const length = context.sampleRate * 3,
            buffer = context.createBuffer(1, length, context.sampleRate),
            data = buffer.getChannelData(0);
        let low = 0,
            middle = 0,
            high = 0;
        for (let i = 0; i < length; i++) {
            const white = Math.random() * 2 - 1;
            if (isPink) {
                low = 0.997 * low + white * 0.03;
                middle = 0.96 * middle + white * 0.1;
                high = 0.6 * high + white * 0.25;
                data[i] = (low * 2.2 + middle + high * 0.5) * 0.75;
            } else data[i] = white;
        }
        return buffer;
    }

    function playLoop(buffer, destination, rate = 1) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.value = rate;
        source.connect(destination);
        source.start(0, Math.random() * 2);
    }

    /* ---------- 초기화 ---------- */
    function createOutput() {
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.003;
        limiter.connect(context.destination);
        master = createGain(enabled ? VOLUME : 0, limiter);
        underwaterFilter = createFilter('lowpass', 20000, 0.4, master);
        sfx = createGain(1, underwaterFilter);
        musicBus = createGain(0.5, master);
    }

    // 협곡에 울리는 잔향
    function createCanyonReverb() {
        const length = (context.sampleRate * 2.2) | 0,
            impulse = context.createBuffer(2, length, context.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
            const data = impulse.getChannelData(channel);
            for (let i = 0; i < length; i++)
                data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2) * (i < context.sampleRate * 0.02 ? 0 : 1);
        }
        const convolver = context.createConvolver();
        convolver.buffer = impulse;
        convolver.connect(master);
        sfx.connect(createGain(0.32, convolver));
    }

    // 배음을 섞어 찌그러뜨린 4기통 배기음
    function createEngine() {
        const shaper = context.createWaveShaper(),
            curve = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 512 - 1) * 2.6);
        shaper.curve = curve;
        engine.gain = createGain(0, sfx);
        const body = createFilter('peaking', 320, 1.1, engine.gain);
        body.gain.value = 7;
        engine.filter = createFilter('lowpass', 900, 0.9, body);
        shaper.connect(engine.filter);
        engine.oscillators = [
            [0.5, 0.5, 'sawtooth'],
            [1, 0.55, 'sawtooth'],
            [1.506, 0.2, 'square'],
            [2.01, 0.22, 'sawtooth'],
            [0.25, 0.35, 'triangle'],
        ].map(([ratio, gain, type]) => ({ ratio, node: createOscillator(type, 60 * ratio, createGain(gain * 0.5, shaper)) }));
        const burble = createGain(0, shaper);
        playLoop(buffers.pink, burble, 0.7);
        engine.pulse = createOscillator('square', 30, createGain(0.25, burble.gain));
    }

    function createAmbience() {
        loops.water = createGain(0, sfx);
        playLoop(buffers.pink, createFilter('bandpass', 650, 0.4, loops.water));
        loops.rapid = createGain(0, sfx);
        playLoop(buffers.pink, createFilter('lowpass', 420, 0.3, loops.rapid), 0.6);
        loops.spray = createGain(0, sfx);
        loops.sprayFilter = createFilter('bandpass', 3200, 0.5, loops.spray);
        playLoop(buffers.white, loops.sprayFilter);
        loops.wind = createGain(0, sfx);
        loops.windFilter = createFilter('bandpass', 900, 0.9, loops.wind);
        playLoop(buffers.white, loops.windFilter);
        loops.waterfall = createGain(0, sfx);
        playLoop(buffers.pink, createFilter('lowpass', 2400, 0.3, loops.waterfall), 1.2);
    }

    function createRivalEngine() {
        const panner = context.createStereoPanner ? context.createStereoPanner() : null;
        if (panner) panner.connect(sfx);
        rivalEngine.pan = panner && panner.pan;
        rivalEngine.gain = createGain(0, panner || sfx);
        const filter = createFilter('lowpass', 700, 0.7, rivalEngine.gain);
        rivalEngine.oscillators = [0.5, 1, 1.5].map((ratio) => ({
            ratio,
            node: createOscillator('sawtooth', 70 * ratio, createGain(0.3, filter)),
        }));
    }

    // 브라우저 규칙 때문에 사용자의 클릭 안에서 불러야 한다
    function init() {
        if (context) {
            context.resume();
            return;
        }
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        try {
            context = new AudioContext();
        } catch (e) {
            return;
        }
        buffers.white = createNoiseBuffer(false);
        buffers.pink = createNoiseBuffer(true);
        createOutput();
        createCanyonReverb();
        createEngine();
        createAmbience();
        createRivalEngine();
    }

    function toggleMute() {
        enabled = !enabled;
        if (context) master.gain.setTargetAtTime(enabled ? VOLUME : 0, context.currentTime, 0.05);
    }

    // 달리는 상태에 맞춰 이어지는 소리들을 조절한다
    function update({ rpm, speed, boosting, airborne, carve, rapid, waterfall, underwater, rivalNear, rivalSpeed, rivalPan }) {
        if (!context) return;
        const t = context.currentTime;
        const set = (param, value, smoothing = 0.06) => param.setTargetAtTime(value, t, smoothing);
        const frequency = 42 + rpm * 118;
        for (const { node, ratio } of engine.oscillators) set(node.frequency, frequency * ratio, 0.035);
        set(engine.pulse.frequency, frequency * 0.5);
        set(engine.filter.frequency, 380 + rpm * 1500 + (boosting ? 900 : 0) + (airborne ? 700 : 0));
        set(engine.gain.gain, 0.1 + rpm * 0.16 + (airborne ? 0.04 : 0));
        set(loops.water.gain, airborne ? 0.02 : 0.06 + speed * 0.42);
        set(loops.rapid.gain, 0.12 + rapid * 0.45);
        set(loops.spray.gain, airborne ? 0 : carve * 0.26, 0.05);
        set(loops.sprayFilter.frequency, 2200 + carve * 2200);
        set(loops.wind.gain, speed * speed * 0.12 + (airborne ? 0.12 : 0));
        set(loops.windFilter.frequency, 500 + speed * 1100);
        set(loops.waterfall.gain, waterfall * 0.75);
        set(underwaterFilter.frequency, underwater ? 520 : 20000, 0.09);
        set(rivalEngine.gain.gain, rivalNear * 0.3);
        for (const { node, ratio } of rivalEngine.oscillators) set(node.frequency, (120 + rivalSpeed * 20) * ratio);
        if (rivalEngine.pan) set(rivalEngine.pan, rivalPan);
    }

    /* ---------- 한 번 울리는 소리 ---------- */
    // 필터 주파수가 from에서 to로 움직이는 잡음
    function noise({
        filter = 'bandpass',
        from,
        to = from,
        q = 0.5,
        gain,
        duration,
        buffer = 'white',
        rate = 1,
        at = 0,
        attack = 0.012,
        destination = sfx,
    }) {
        if (!context) return;
        const t = Math.max(context.currentTime, at),
            source = context.createBufferSource(),
            envelope = createGain(0, destination);
        source.buffer = buffers[buffer];
        source.playbackRate.value = rate;
        const biquad = createFilter(filter, from, q, envelope);
        biquad.frequency.setValueAtTime(from, t);
        if (to !== from) biquad.frequency.exponentialRampToValueAtTime(to, t + duration);
        if (attack) {
            envelope.gain.setValueAtTime(0, t);
            envelope.gain.linearRampToValueAtTime(gain, t + attack);
        } else envelope.gain.setValueAtTime(gain, t);
        envelope.gain.exponentialRampToValueAtTime(0.001, t + duration);
        source.connect(biquad);
        source.start(t, Math.random() * 2);
        source.stop(t + duration + 0.05);
    }

    function tone({ wave = 'sine', from, to = from, gain, duration, at = 0, destination = sfx }) {
        if (!context) return;
        const t = Math.max(context.currentTime, at),
            oscillator = context.createOscillator(),
            envelope = createGain(0, destination);
        oscillator.type = wave;
        oscillator.frequency.setValueAtTime(from, t);
        if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, t + duration);
        envelope.gain.setValueAtTime(0, t);
        envelope.gain.linearRampToValueAtTime(gain, t + 0.008);
        envelope.gain.exponentialRampToValueAtTime(0.001, t + duration);
        oscillator.connect(envelope);
        oscillator.start(t);
        oscillator.stop(t + duration + 0.05);
    }

    // strength는 충격의 세기(대략 0~1.6)
    const effects = {
        splash(strength) {
            noise({ filter: 'lowpass', from: 900, to: 180, gain: 0.9 * strength, duration: 0.7, buffer: 'pink', rate: 0.8 });
            noise({ from: 3800, to: 900, gain: 0.4 * strength, duration: 0.9 });
            tone({ from: 110, to: 38, gain: 0.6 * strength, duration: 0.28 });
        },
        crash(strength) {
            tone({ from: 150, to: 34, gain: 0.9 * strength, duration: 0.32 });
            noise({ filter: 'lowpass', from: 2600, to: 200, q: 0.8, gain: 0.8 * strength, duration: 0.22 });
            tone({ wave: 'square', from: 430, to: 120, gain: 0.14 * strength, duration: 0.12 });
            noise({ from: 1500, to: 600, q: 2, gain: 0.4 * strength, duration: 0.4, buffer: 'pink', at: now(0.03) });
        },
        bump: () => tone({ from: 300, to: 90, gain: 0.2, duration: 0.12 }),
        boost() {
            noise({ from: 400, to: 4200, q: 0.8, gain: 0.5, duration: 0.7 });
            tone({ wave: 'sawtooth', from: 90, to: 300, gain: 0.16, duration: 0.6 });
        },
        ring(combo) {
            const pitch = [659, 784, 988, 1175, 1319][combo % 5];
            tone({ from: pitch, gain: 0.2, duration: 0.35 });
            tone({ wave: 'triangle', from: pitch * 2, gain: 0.09, duration: 0.5, at: now(0.05) });
        },
        closeCall: () => noise({ from: 700, to: 2600, q: 1.4, gain: 0.55, duration: 0.35 }),
        countdown(isStart) {
            const pitch = isStart ? 880 : 440,
                duration = isStart ? 0.6 : 0.2;
            tone({ wave: 'square', from: pitch, gain: 0.13, duration });
            tone({ from: pitch / 2, gain: 0.25, duration });
        },
        fanfare() {
            [523, 659, 784, 1047].forEach((pitch, i) => {
                tone({ wave: 'triangle', from: pitch, gain: 0.22, duration: 0.5, at: now(i * 0.07) });
                tone({ from: pitch * 2, gain: 0.07, duration: 0.6, at: now(i * 0.07) });
            });
        },
        fail: () => tone({ wave: 'sawtooth', from: 220, to: 50, gain: 0.25, duration: 1.2 }),
        greatLeap: () => noise({ filter: 'lowpass', from: 300, to: 2600, q: 0.6, gain: 0.7, duration: 2.2, buffer: 'pink' }),
        firework: () => noise({ filter: 'lowpass', from: 900, to: 120, q: 0.6, gain: 0.35, duration: 0.7, buffer: 'pink' }),
        bird() {
            const pitch = 2200 + Math.random() * 1800,
                start = now();
            for (let i = 0; i < 2 + Math.random() * 4; i++)
                tone({
                    from: pitch * (1 + Math.random() * 0.2),
                    to: pitch * (0.75 + Math.random() * 0.5),
                    gain: 0.03,
                    duration: 0.11,
                    at: start + i * 0.13,
                });
        },
    };

    return {
        init,
        isReady,
        now,
        update,
        toggleMute,
        noise,
        tone,
        createGain,
        createFilter,
        ...effects,
        suspend: () => {
            if (context) context.suspend();
        },
        resume: () => {
            if (context) context.resume();
        },
        isEnabled: () => enabled,
        isRunning: () => isReady() && context.state === 'running',
        getContext: () => context,
        getMusicBus: () => musicBus,
    };
})();

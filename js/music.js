/* 음악. 단계가 오를수록 악기가 쌓이는 추격 리듬과, 느린 엔딩 곡을 연주한다. */
const Music = (() => {
    const LOOKAHEAD = 0.16; // 이만큼 앞의 음까지 미리 예약한다(초)
    const RACE_BPM = 148,
        ENDING_BPM = 92;
    const RACE_ROOTS = [33, 33, 36, 31];
    const BASS_LINE = [0, 0, 12, 0, 0, 10, 0, 12, 0, 0, 12, 7, 0, 10, 12, 3];
    const ARPEGGIO = [0, 3, 7, 10, 12, 10, 7, 3];
    const ENDING_CHORDS = [
        [60, 64, 67, 71],
        [57, 60, 64, 69],
        [65, 69, 72, 76],
        [67, 71, 74, 79],
    ];
    const ENDING_MELODY = { 0: 79, 6: 76, 8: 74, 12: 76 };
    let mode = 'title',
        step = 0,
        nextTime = 0; // mode: title · race · ending · off

    const pitch = (note) => 440 * Math.pow(2, (note - 69) / 12);
    const play = (options) => Sound.tone({ destination: Sound.getMusicBus(), ...options });
    const hiss = (options) => Sound.noise({ destination: Sound.getMusicBus(), attack: 0, ...options });

    const kick = (at, gain) => play({ from: 150, to: 40, gain, duration: 0.22, at });
    const hat = (at, gain) => hiss({ filter: 'highpass', from: 8000, q: 0.8, gain, duration: 0.045, at });
    function snare(at, gain) {
        hiss({ from: 1900, q: 0.7, gain, duration: 0.17, at });
        play({ wave: 'triangle', from: 220, to: 140, gain: gain * 0.6, duration: 0.1, at });
    }
    function bass(frequency, at, duration, gain) {
        const context = Sound.getContext(),
            oscillator = context.createOscillator();
        const envelope = Sound.createGain(0, Sound.getMusicBus()),
            filter = Sound.createFilter('lowpass', 900, 6, envelope);
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = frequency;
        filter.frequency.setValueAtTime(1100, at);
        filter.frequency.exponentialRampToValueAtTime(160, at + duration);
        envelope.gain.setValueAtTime(gain, at);
        envelope.gain.exponentialRampToValueAtTime(0.01, at + duration);
        oscillator.connect(filter);
        oscillator.start(at);
        oscillator.stop(at + duration);
    }

    function playEndingStep(beat, bar, at, unit) {
        const chord = ENDING_CHORDS[bar % 4];
        if (beat === 0) {
            for (const note of chord) {
                play({ wave: 'triangle', from: pitch(note - 12), gain: 0.13, duration: unit * 18, at });
                play({ from: pitch(note), gain: 0.09, duration: unit * 18, at });
            }
            play({ from: pitch(chord[0] - 24), gain: 0.34, duration: unit * 15, at });
        }
        if (beat % 2 === 0)
            play({ wave: 'triangle', from: pitch(chord[((beat / 2) * 3) % 4] + 12), gain: 0.1, duration: 0.7, at });
        if (bar % 2 && ENDING_MELODY[beat]) play({ from: pitch(ENDING_MELODY[beat]), gain: 0.17, duration: 1.1, at });
        if (bar > 1 && (beat === 0 || beat === 10)) kick(at, 0.5);
        if (bar > 1 && beat === 8) snare(at, 0.25);
    }

    function playRaceStep(level, beat, bar, at, unit) {
        const root = RACE_ROOTS[bar % 4];
        if (beat === 0 || beat === 6 || (beat === 10 && bar % 2)) kick(at, level ? 0.85 : 0.35);
        if (level === 0) {
            if (beat === 0)
                for (const offset of [0, 7, 15])
                    play({ wave: 'triangle', from: pitch(root + 24 + offset), gain: 0.08, duration: unit * 15, at });
            return;
        }
        if (beat === 4 || beat === 12) snare(at, 0.42);
        if (beat % 2 === 0) hat(at, beat % 4 ? 0.1 : 0.05);
        bass(pitch(root + BASS_LINE[beat]), at, unit * 0.9, 0.3 + level * 0.03);
        if (level >= 2 && beat % 2 === 0)
            play({ wave: 'square', from: pitch(root + 36 + ARPEGGIO[(beat / 2 + bar) % 8]), gain: 0.045, duration: 0.16, at });
        if (level >= 3 && (beat === 0 || beat === 3 || beat === 6))
            play({ wave: 'sawtooth', from: pitch(root + 24 + (beat ? 7 : 0)), gain: 0.09, duration: 0.3, at });
    }

    // 매 프레임 불러 가까운 미래의 음을 예약한다. level은 긴장도 0~3
    function update(level) {
        if (!Sound.isRunning()) return;
        const unit = 60 / (mode === 'ending' ? ENDING_BPM : RACE_BPM) / 4; // 16분음표
        if (nextTime < Sound.now()) nextTime = Sound.now(0.05);
        while (nextTime < Sound.now(LOOKAHEAD)) {
            const beat = step % 16,
                bar = Math.floor(step / 16),
                at = nextTime;
            step++;
            nextTime += unit;
            if (mode === 'ending') playEndingStep(beat, bar, at, unit);
            else if (mode !== 'off') playRaceStep(level, beat, bar, at, unit);
        }
    }

    function setMode(next) {
        if (next === 'ending') step = 0;
        mode = next;
    }

    return { update, setMode };
})();

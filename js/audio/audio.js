// audio.js — Web Audio API synthesized sound effects + ambient drone
export class AudioSystem {
    constructor() {
        this.ctx = null;
        this.initialized = false;
        this.masterGain = null;
        this.ambientGain = null;
        this.ambientOscillators = [];
        this.enabled = true;
    }

    init() {
        if (this.initialized) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = 0.3;
            this.masterGain.connect(this.ctx.destination);

            this.ambientGain = this.ctx.createGain();
            this.ambientGain.gain.value = 0;
            this.ambientGain.connect(this.masterGain);

            this.initialized = true;
        } catch (e) {
            console.warn('Web Audio API not available:', e);
            this.enabled = false;
        }
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    // Start ambient underworld drone
    startAmbient() {
        if (!this.initialized || !this.enabled) return;

        // Deep drone
        const osc1 = this.ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.value = 55; // Low A
        const gain1 = this.ctx.createGain();
        gain1.gain.value = 0.08;
        osc1.connect(gain1);
        gain1.connect(this.ambientGain);
        osc1.start();

        // Subtle harmonic
        const osc2 = this.ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.value = 82.5;
        const gain2 = this.ctx.createGain();
        gain2.gain.value = 0.04;
        osc2.connect(gain2);
        gain2.connect(this.ambientGain);
        osc2.start();

        // Very slow LFO on drone
        const lfo = this.ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.15;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 5;
        lfo.connect(lfoGain);
        lfoGain.connect(osc1.frequency);
        lfo.start();

        this.ambientOscillators = [osc1, osc2, lfo];

        // Fade in
        this.ambientGain.gain.setTargetAtTime(0.6, this.ctx.currentTime, 2.0);
    }

    stopAmbient() {
        for (const osc of this.ambientOscillators) {
            try { osc.stop(); } catch (e) { }
        }
        this.ambientOscillators = [];
    }

    // Rope creak — filtered noise
    playRopeCreak(tension) {
        if (!this.initialized || !this.enabled) return;
        if (tension < 5) return;

        const duration = 0.1 + tension * 0.01;
        const now = this.ctx.currentTime;

        // Noise burst
        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * 0.3;
        }

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;

        // Bandpass filter for creak character
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 800 + tension * 100;
        filter.Q.value = 5;

        const gain = this.ctx.createGain();
        gain.gain.value = Math.min(0.15, tension * 0.01);
        gain.gain.setTargetAtTime(0, now + duration * 0.3, duration * 0.3);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        source.start(now);
        source.stop(now + duration);
    }

    // Impact sound — pitch varies with mass
    playImpact(mass, velocity) {
        if (!this.initialized || !this.enabled) return;
        const intensity = Math.abs(velocity) / 500;
        if (intensity < 0.1) return;

        const now = this.ctx.currentTime;
        const duration = 0.15 + mass * 0.05;

        // Low frequency thud
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 150 / (1 + mass * 0.3); // Heavier = deeper
        osc.frequency.setTargetAtTime(40, now, duration * 0.5);

        const gain = this.ctx.createGain();
        gain.gain.value = Math.min(0.2, intensity * 0.15);
        gain.gain.setTargetAtTime(0, now + 0.02, duration * 0.4);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + duration);
    }

    // Jump whoosh
    playJump(totalMass) {
        if (!this.initialized || !this.enabled) return;

        const now = this.ctx.currentTime;
        const duration = 0.2;

        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 200;
        osc.frequency.linearRampToValueAtTime(400 - totalMass * 15, now + duration);

        const gain = this.ctx.createGain();
        gain.gain.value = 0.06;
        gain.gain.setTargetAtTime(0, now + duration * 0.5, duration * 0.3);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + duration);
    }

    // Position swap sound
    playSwap() {
        if (!this.initialized || !this.enabled) return;

        const now = this.ctx.currentTime;

        // Quick rising tone
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 300;
        osc.frequency.linearRampToValueAtTime(600, now + 0.1);

        const gain = this.ctx.createGain();
        gain.gain.value = 0.08;
        gain.gain.setTargetAtTime(0, now + 0.08, 0.05);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.2);
    }

    // Death sound
    playDeath() {
        if (!this.initialized || !this.enabled) return;

        const now = this.ctx.currentTime;

        // Descending tone
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 300;
        osc.frequency.linearRampToValueAtTime(60, now + 0.8);

        const gain = this.ctx.createGain();
        gain.gain.value = 0.12;
        gain.gain.setTargetAtTime(0, now + 0.4, 0.3);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 1);
    }

    // Wind whoosh
    playWindLoop(active) {
        // Wind is handled through ambient system
    }

    setMasterVolume(v) {
        if (this.masterGain) {
            this.masterGain.gain.value = v;
        }
    }
}

class DojoAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    
    // Wind nodes
    this.windNoise = null;
    this.windFilter = null;
    this.windGain = null;
    this.windInterval = null;
    
    // Master gain for audio controls
    this.masterGain = null;
  }

  init() {
    if (this.ctx) return;
    
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContextClass();
      
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.enabled ? 0.8 : 0, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
      
      this.startWindAmbient();
    } catch (e) {
      console.warn("Web Audio API não é suportado pelo navegador:", e);
    }
  }

  toggle(state) {
    this.enabled = state;
    if (this.masterGain && this.ctx) {
      const targetGain = this.enabled ? 0.8 : 0;
      this.masterGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
    }
    // If enabled and context is suspended, resume it
    if (this.enabled && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  createNoiseBuffer() {
    if (!this.ctx) return null;
    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  startWindAmbient() {
    if (!this.ctx || !this.masterGain) return;
    
    const noiseBuffer = this.createNoiseBuffer();
    if (!noiseBuffer) return;
    
    this.windNoise = this.ctx.createBufferSource();
    this.windNoise.buffer = noiseBuffer;
    this.windNoise.loop = true;
    
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 2.0;
    this.windFilter.frequency.setValueAtTime(350, this.ctx.currentTime);
    
    this.windGain = this.ctx.createGain();
    this.windGain.gain.setValueAtTime(0.04, this.ctx.currentTime);
    
    this.windNoise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    
    this.windNoise.start(0);
    
    // Simulate natural gust variations
    let lastFreq = 350;
    this.windInterval = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state === 'suspended') return;
      
      const targetFreq = 180 + Math.random() * 450;
      const targetGain = 0.01 + Math.random() * 0.05;
      const time = 1.5 + Math.random() * 2;
      
      this.windFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, time / 3);
      this.windGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, time / 2);
    }, 2000);
  }

  updateWindForce(force) {
    if (!this.windGain || !this.ctx) return;
    // force is 0 to 10
    const baseGain = (force / 10) * 0.08;
    this.windGain.gain.setTargetAtTime(baseGain, this.ctx.currentTime, 0.5);
    
    if (this.windFilter) {
      const baseFreq = 200 + (force * 40);
      this.windFilter.frequency.setTargetAtTime(baseFreq, this.ctx.currentTime, 0.5);
    }
  }

  playSwoosh() {
    this.init();
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    
    // White Noise for the air slice
    const noiseBuffer = this.createNoiseBuffer();
    const noiseNode = this.ctx.createBufferSource();
    noiseNode.buffer = noiseBuffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.5;
    
    // Sweeps the filter frequency up and down extremely fast
    filter.frequency.setValueAtTime(120, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + 0.06);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.18);
    
    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.01, now);
    gainNode.gain.linearRampToValueAtTime(0.6, now + 0.05);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    
    noiseNode.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.masterGain);
    
    noiseNode.start(now);
    noiseNode.stop(now + 0.25);
  }

  playCut() {
    this.init();
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    
    const now = this.ctx.currentTime;
    
    // 1. Metal Katana Ring (Slight metallic chime)
    const frequencies = [440, 680, 1150, 1920];
    const ringGains = [];
    
    frequencies.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      
      const gain = this.ctx.createGain();
      // higher frequencies decay faster
      const decay = 0.05 + (0.15 / (idx + 1));
      
      gain.gain.setValueAtTime(0.15 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      
      osc.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start(now);
      osc.stop(now + decay + 0.05);
    });

    // 2. Wood Crack / Snapping sound
    const crackOsc = this.ctx.createOscillator();
    crackOsc.type = 'triangle';
    crackOsc.frequency.setValueAtTime(250, now);
    crackOsc.frequency.exponentialRampToValueAtTime(60, now + 0.08);
    
    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.8, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    
    crackOsc.connect(crackGain);
    crackGain.connect(this.masterGain);
    
    crackOsc.start(now);
    crackOsc.stop(now + 0.1);

    // 3. Short high-frequency noise burst for impact crunch
    const noiseBuffer = this.createNoiseBuffer();
    const noiseNode = this.ctx.createBufferSource();
    noiseNode.buffer = noiseBuffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    
    noiseNode.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    
    noiseNode.start(now);
    noiseNode.stop(now + 0.08);
  }
}

// Global reference
window.audioEngine = new DojoAudioEngine();

import type * as THREE from 'three';

export type AudioZoneName =
  | 'Marina'
  | 'Mylapore'
  | 'Park Town'
  | 'T. Nagar'
  | 'Chennai';

function createPinkNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
    b6 = white * 0.115926;
  }
  return buffer;
}

const BRONZE_BELL_RATIOS = [0.5, 1.0, 1.19, 1.5, 2.0, 2.76, 3.41];
const BRONZE_BELL_WEIGHTS = [0.22, 1.0, 0.68, 0.42, 0.36, 0.24, 0.14];

function strikeBronzeBell(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  baseFreq: number,
  amp: number,
  decay: number
): void {
  // Subtle metallic strike clapper ping
  const pingOsc = ctx.createOscillator();
  const pingGain = ctx.createGain();
  pingOsc.type = 'triangle';
  pingOsc.frequency.setValueAtTime(baseFreq * 4.2, startTime);
  pingOsc.frequency.exponentialRampToValueAtTime(
    baseFreq * 2.4,
    startTime + 0.045
  );
  pingGain.gain.setValueAtTime(0.0001, startTime);
  pingGain.gain.exponentialRampToValueAtTime(amp * 0.45, startTime + 0.003);
  pingGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.065);
  pingOsc.connect(pingGain);
  pingGain.connect(dest);
  pingOsc.start(startTime);
  pingOsc.stop(startTime + 0.08);

  BRONZE_BELL_RATIOS.forEach((ratio, idx) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = baseFreq * ratio;
    const peak = Math.max(0.0005, amp * BRONZE_BELL_WEIGHTS[idx]);
    const partialDecay = Math.max(0.45, decay * (1 - idx * 0.1));
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(peak, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + partialDecay);
    osc.connect(env);
    env.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + partialDecay + 0.05);
  });
}

let aradhanaCtx: AudioContext | null = null;
let activeAradhanaBus: GainNode | null = null;

/**
 * Plays a devotional South Indian Kovil Bell Aradhana sequence
 * (sanctum Kovil Mani, rhythmic Kai Mani chimes, sacred Sangu conch swell,
 * and soft Tanpura drone) when Kapaleeshwarar Temple is clicked.
 */
export function playKovilAradhana(): void {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;

    if (!aradhanaCtx || aradhanaCtx.state === 'closed') {
      aradhanaCtx = new AudioCtor();
    }
    const ctx = aradhanaCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    if (activeAradhanaBus) {
      const prevBus = activeAradhanaBus;
      prevBus.gain.cancelScheduledValues(now);
      prevBus.gain.setValueAtTime(prevBus.gain.value, now);
      prevBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    }

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.34, now);
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(4800, now);
    toneFilter.Q.value = 0.65;
    bus.connect(toneFilter);
    toneFilter.connect(ctx.destination);
    activeAradhanaBus = bus;

    // 1. Deep sanctum Kovil Mani (opening & closing resonant bronze bell tolls)
    strikeBronzeBell(ctx, bus, now + 0.01, 440, 0.24, 2.9);
    strikeBronzeBell(ctx, bus, now + 2.65, 440, 0.22, 2.6);

    // 2. Rhythmic Deeparadhana Kai Mani (hand bell) chimes
    const chimeTimes = [0.34, 0.66, 0.98, 1.32, 1.68, 2.08];
    chimeTimes.forEach((offset, idx) => {
      const freq = idx % 2 === 0 ? 784 : 880;
      const amp = idx % 2 === 0 ? 0.12 : 0.095;
      strikeBronzeBell(ctx, bus, now + offset, freq, amp, 0.95);
    });

    // 3. Sacred Sangu (Shankha conch) resonant swell
    const conchFilter = ctx.createBiquadFilter();
    conchFilter.type = 'bandpass';
    conchFilter.frequency.setValueAtTime(520, now + 0.12);
    conchFilter.Q.value = 4.2;
    const conchGain = ctx.createGain();
    conchGain.gain.setValueAtTime(0.0001, now + 0.12);
    conchGain.gain.linearRampToValueAtTime(0.075, now + 0.58);
    conchGain.gain.setValueAtTime(0.07, now + 1.65);
    conchGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);

    const conchSaw = ctx.createOscillator();
    conchSaw.type = 'sawtooth';
    conchSaw.frequency.setValueAtTime(261.63, now + 0.12);
    const conchTri = ctx.createOscillator();
    conchTri.type = 'triangle';
    conchTri.frequency.setValueAtTime(262.9, now + 0.12);

    const vibrato = ctx.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.value = 5.0;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 3.2;
    vibrato.connect(vibGain);
    vibGain.connect(conchSaw.frequency);
    vibGain.connect(conchTri.frequency);

    conchSaw.connect(conchFilter);
    conchTri.connect(conchFilter);
    conchFilter.connect(conchGain);
    conchGain.connect(bus);

    conchSaw.start(now + 0.12);
    conchTri.start(now + 0.12);
    vibrato.start(now + 0.12);
    conchSaw.stop(now + 2.55);
    conchTri.stop(now + 2.55);
    vibrato.stop(now + 2.55);

    // 4. Soft Tanpura Sa-Pa devotional shimmer (G3, D4, G4)
    const tanpuraFreqs: [number, OscillatorType, number][] = [
      [196.0, 'sine', 0.04],
      [293.66, 'triangle', 0.025],
      [392.0, 'sine', 0.022],
    ];
    tanpuraFreqs.forEach(([freq, type, peak]) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, now + 0.05);
      env.gain.linearRampToValueAtTime(peak, now + 0.45);
      env.gain.setValueAtTime(peak * 0.85, now + 2.8);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);
      osc.connect(env);
      env.connect(bus);
      osc.start(now + 0.05);
      osc.stop(now + 4.48);
    });
  } catch {
    /* ignore audio unlock errors */
  }
}

export class ChennaiSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private waveGain: GainNode | null = null;
  private trainGain: GainNode | null = null;
  private trafficGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private bellBusGain: GainNode | null = null;
  private hornBusGain: GainNode | null = null;

  private enabled = false;
  private nextBellAt = 0;
  private nextHornAt = 0;

  private ensureInit(): boolean {
    if (this.ctx) return true;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return false;
      const ctx = new AudioCtor();
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);

      const noiseBuf = createPinkNoiseBuffer(ctx, 4);

      const makeNoiseLoop = (
        filterType: BiquadFilterType,
        freq: number,
        q: number
      ) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start();
        return { filter, gain };
      };

      // 1. Marina Beach Waves (slow surf swell LFO modulating filter & gain)
      const waves = makeNoiseLoop('lowpass', 520, 0.8);
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.15;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 210;
      lfo.connect(lfoDepth);
      lfoDepth.connect(waves.filter.frequency);
      lfo.start();

      // 2. Park Town Train Rumble
      const train = makeNoiseLoop('lowpass', 125, 1.4);

      // 3. T. Nagar / Urban Traffic Hum
      const traffic = makeNoiseLoop('lowpass', 280, 0.7);

      // 4. Monsoon Rain Patter
      const rain = makeNoiseLoop('bandpass', 1850, 0.65);

      // 5. Event buses (Mylapore temple bells & Park Town distant train horn)
      const bellBus = ctx.createGain();
      bellBus.gain.value = 0;
      bellBus.connect(master);

      const hornBus = ctx.createGain();
      hornBus.gain.value = 0;
      hornBus.connect(master);

      this.ctx = ctx;
      this.masterGain = master;
      this.waveGain = waves.gain;
      this.trainGain = train.gain;
      this.trafficGain = traffic.gain;
      this.rainGain = rain.gain;
      this.bellBusGain = bellBus;
      this.hornBusGain = hornBus;
      return true;
    } catch {
      return false;
    }
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      if (!this.ensureInit() || !this.ctx || !this.masterGain) return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(0.45, t, 0.28);
      this.nextBellAt = t + 0.8;
      this.nextHornAt = t + 3.2;
    } else if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(0, t, 0.18);
    }
  }

  private triggerTempleBell(now: number): void {
    if (!this.ctx || !this.bellBusGain) return;
    const partials = [
      { ratio: 1.0, weight: 0.085, decay: 2.5 },
      { ratio: 1.19, weight: 0.055, decay: 2.2 },
      { ratio: 2.0, weight: 0.032, decay: 1.85 },
      { ratio: 2.76, weight: 0.02, decay: 1.5 },
    ];
    const baseFreq = 528;
    partials.forEach(({ ratio, weight, decay }) => {
      const osc = this.ctx!.createOscillator();
      const env = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = baseFreq * ratio;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(weight, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(env);
      env.connect(this.bellBusGain!);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    });
  }

  private triggerTrainHorn(now: number): void {
    if (!this.ctx || !this.hornBusGain) return;
    [293.66, 369.99].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const env = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.032, now + 0.12);
      env.gain.setValueAtTime(0.032, now + 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
      osc.connect(env);
      env.connect(this.hornBusGain!);
      osc.start(now);
      osc.stop(now + 1.1);
    });
  }

  public updateSpatial(
    camPos: THREE.Vector3,
    monsoonFactor: number
  ): AudioZoneName {
    const dMarina = Math.hypot(camPos.x - 29, camPos.z - 6, camPos.y * 0.5);
    const dMylapore = Math.hypot(camPos.x - 17.2, camPos.z - 8, camPos.y * 0.5);
    const dParkTown = Math.hypot(camPos.x - -8, camPos.z - -29, camPos.y * 0.5);
    const dTNagar = Math.hypot(camPos.x - -8.5, camPos.z - 8, camPos.y * 0.5);

    const prox = (d: number, radius: number) =>
      Math.max(0, Math.min(1, 1 - (d - 12) / radius));

    const wMarina = 0.08 + prox(dMarina, 46) * 0.42;
    const wMylapore = prox(dMylapore, 36);
    const wParkTown = 0.04 + prox(dParkTown, 40) * 0.34;
    const wTNagar = 0.1 + prox(dTNagar, 55) * 0.24;

    let zone: AudioZoneName = 'Chennai';
    if (dMarina < 38 && dMarina <= dMylapore) zone = 'Marina';
    else if (dMylapore < 34) zone = 'Mylapore';
    else if (dParkTown < 38) zone = 'Park Town';
    else if (dTNagar < 38) zone = 'T. Nagar';

    if (!this.enabled || !this.ctx) return zone;

    const now = this.ctx.currentTime;
    this.waveGain?.gain.setTargetAtTime(wMarina, now, 0.25);
    this.trainGain?.gain.setTargetAtTime(wParkTown, now, 0.25);
    this.trafficGain?.gain.setTargetAtTime(wTNagar, now, 0.25);
    this.rainGain?.gain.setTargetAtTime(monsoonFactor * 0.32, now, 0.25);
    this.bellBusGain?.gain.setTargetAtTime(0.15 + wMylapore * 0.85, now, 0.25);
    this.hornBusGain?.gain.setTargetAtTime(0.1 + wParkTown * 1.4, now, 0.25);

    if (wMylapore > 0.14 && now >= this.nextBellAt) {
      this.triggerTempleBell(now);
      this.nextBellAt = now + 4.4;
    }
    if (wParkTown > 0.1 && now >= this.nextHornAt) {
      this.triggerTrainHorn(now);
      this.nextHornAt = now + 11.5;
    }

    return zone;
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

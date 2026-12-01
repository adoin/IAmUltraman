const toneByEvent = {
  punch:[115,55,.12,'triangle'], kick:[93,40,.19,'square'],
  seal:[275,620,.20,'sine'], launch:[500,114,.32,'sawtooth'],
  hit:[155,48,.17,'triangle'], kill:[168,67,.28,'triangle'],
  telegraph:[220,145,.30,'triangle'], damage:[125,48,.26,'sawtooth'],
  block:[305,140,.17,'triangle'], dodge:[330,68,.15,'sine'],
  cleared:[330,600,.45,'sine'],
};

export class GameAudio {
  enabled = true;
  context = null;

  async unlock() {
    if (!this.enabled) return;
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return;
    this.context ??= new Audio();
    if (this.context.state === 'suspended') await this.context.resume();
  }

  play(kind) {
    const config = toneByEvent[kind];
    if (!this.enabled || !config || this.context?.state !== 'running') return;
    const [high,low,length,type] = config;
    const ctx = this.context;
    const time = ctx.currentTime;
    const voice = ctx.createOscillator();
    const volume = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    voice.type = type;
    voice.frequency.setValueAtTime(high,time);
    voice.frequency.exponentialRampToValueAtTime(low,time+length);
    filter.type = 'lowpass';
    filter.frequency.value = 850;
    volume.gain.setValueAtTime(.001,time);
    volume.gain.exponentialRampToValueAtTime(type==='sawtooth'?.085:.18,time+.015);
    volume.gain.exponentialRampToValueAtTime(.001,time+length);
    voice.connect(filter).connect(volume).connect(ctx.destination);
    voice.start(time);
    voice.stop(time+length);
  }
}

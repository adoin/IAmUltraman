const toneByEvent = {
  sweep:[680,95,.28,'sawtooth'],cleave:[240,38,.32,'triangle'],
  counter:[740,1180,.22,'sine'],reflected:[1200,380,.23,'triangle'],rain:[395,1370,.65,'triangle'],
  punch:[115,55,.12,'triangle'], kick:[93,40,.19,'square'],
  seal:[275,620,.20,'sine'], launch:[500,114,.32,'sawtooth'],
  hit:[155,48,.17,'triangle'], kill:[168,67,.28,'triangle'],
  telegraph:[220,145,.30,'triangle'], damage:[125,48,.26,'sawtooth'],
  block:[305,140,.17,'triangle'], dodge:[330,68,.15,'sine'],
  cleared:[330,600,.45,'sine'], pickup:[340,710,.17,'sine'], upgrade:[390,850,.38,'sine'],
  'ward-block':[590,175,.22,'triangle'], critical:[310,64,.2,'triangle'],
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

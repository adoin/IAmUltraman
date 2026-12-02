const toneByEvent = {
  fistBlade:[860,340,.15,'sine'],heelBlade:[490,830,.20,'triangle'],
  candyFist:[690,1120,.12,'sine'],candyHeel:[460,890,.16,'triangle'],
  lift:[370,890,.31,'sine'],push:[850,340,.22,'triangle'],gather:[310,1050,.37,'sine'],starfall:[1350,110,.45,'triangle'],
  sweep:[680,95,.28,'sawtooth'],cleave:[240,38,.32,'triangle'],
  counter:[740,1180,.22,'sine'],reflected:[1200,380,.23,'triangle'],rain:[395,1370,.65,'triangle'],
  punch:[115,55,.12,'triangle'], kick:[93,40,.19,'square'],
  seal:[275,620,.20,'sine'],
  pulseLaunch:[350,130,.15,'triangle'],lanceLaunch:[1180,340,.18,'sawtooth'],
  burstLaunch:[165,82,.21,'sine'],chainLaunch:[730,325,.14,'square'],
  hit:[155,48,.17,'triangle'], kill:[168,67,.28,'triangle'],
  telegraph:[220,145,.30,'triangle'], damage:[125,48,.26,'sawtooth'],
  block:[305,140,.17,'triangle'], dodge:[330,68,.15,'sine'],
  cleared:[330,600,.45,'sine'], pickup:[340,710,.17,'sine'], upgrade:[390,850,.38,'sine'],
  'ward-block':[590,175,.22,'triangle'], critical:[310,64,.2,'triangle'],
};
// Start pitch, low-end tail, decay, and the center frequency of the contact transient.
const contacts={
  candyFist:[185,63,.15,2050],candyHeel:[130,42,.23,1320],
  punch:[150,58,.13,1450],kick:[108,39,.21,760],pulse:[265,67,.22,1190],
  lance:[490,105,.19,3100],burst:[115,34,.37,680],chain:[385,120,.16,2350],
};

export class GameAudio {
  enabled = true;
  context = null;
  lastImpact=null;

  impact(action,critical) {
    const ctx=this.context,profile=contacts[action.kind];
    if (!this.enabled || ctx?.state!=='running' || !profile || this.lastImpact===action) return;
    this.lastImpact=action;
    const [high,low,decay,snap]=profile,now=ctx.currentTime;
    const body=ctx.createOscillator(),weight=ctx.createGain();
    body.type='triangle';
    body.frequency.setValueAtTime(high,now);body.frequency.exponentialRampToValueAtTime(low,now+decay*.68);
    weight.gain.setValueAtTime(.001,now);weight.gain.exponentialRampToValueAtTime(critical?.32:.24,now+.006);
    weight.gain.exponentialRampToValueAtTime(.001,now+decay);
    body.connect(weight).connect(ctx.destination);body.start(now);body.stop(now+decay);
    if (!this.noise) {
      this.noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.22),ctx.sampleRate);
      const data=this.noise.getChannelData(0);
      for (let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    const grit=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),envelope=ctx.createGain();
    grit.buffer=this.noise;filter.type='bandpass';filter.frequency.setValueAtTime(snap,now);
    filter.frequency.exponentialRampToValueAtTime(snap*.39,now+.085);filter.Q.value=.85;
    envelope.gain.setValueAtTime(.001,now);envelope.gain.linearRampToValueAtTime(.24,now+.004);
    envelope.gain.exponentialRampToValueAtTime(.001,now+Math.min(.19,decay));
    grit.connect(filter).connect(envelope).connect(ctx.destination);grit.start(now);grit.stop(now+.21);
  }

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

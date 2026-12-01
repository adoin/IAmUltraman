export const UPGRADE_GESTURES = ['Closed_Fist','Victory','Open_Palm'];
export const GESTURE_HOLD_MS = 420;

export class UpgradeGestureHold {
  constructor() { this.reset(); }

  reset() {
    this.sampled = false;
    this.blocked = null;
    this.index = -1;
    this.started = 0;
    this.last = 0;
  }

  update(gesture,time) {
    const index = UPGRADE_GESTURES.indexOf(gesture);
    if (!this.sampled) {
      this.sampled = true;
      this.blocked = index;
    }
    if (index!==this.blocked) this.blocked = -1;
    if (index<0 || index===this.blocked) {
      this.index = -1;
      return {index:-1,progress:0};
    }
    if (this.index!==index || time-this.last>300 || time<this.last) this.started=time;
    this.index = index;
    this.last = time;
    return {index,progress:Math.min(1,(time-this.started)/GESTURE_HOLD_MS)};
  }
}

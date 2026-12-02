import {prepareJoint,driveJoint} from './avatar-pose.js';
import {MOVES} from './combat.js';

const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};

export class SweetheartPose {
  constructor(body){
    this.torso=prepareJoint(body,'Torso');
    this.pelvis=prepareJoint(body,'Pelvis');
    this.head=prepareJoint(body,'Head');
    this.joints=['L','R'].map(side=>Object.fromEntries(
      ['Upper','Fore','Palm','Thigh','Shin','Toe','Coat'].map(key=>[key,prepareJoint(body,key+side)])));
    this.accents={};
  }

  sample(action,time,bank,reduced){
    const kind=action?.kind, move=MOVES[kind], age=action?.age??0;
    const contact=move?.release??move?.impact??1, phase=age/contact;
    // Draw in, snap through release, then fold back. The projectile travels during the follow-through.
    const draw=smooth(phase/.54)*(1-smooth((phase-.54)/.46));
    const strike=smooth((phase-.46)/.54)*(1-smooth((age-contact-.035)/Math.max(.1,(move?.end??1)-contact-.035)));
    const breathe=reduced?0:Math.sin(time*2.1);
    const side=action?.side==='left'?-1:1, dir=action?.direction??side;
    let hipYaw=0,twist=0,lean=.025,roll=-bank*.085;
    if(kind==='candyHeel'){
      hipYaw=side*(draw*.26-strike*.58);twist=-hipYaw*.68;
      lean+=strike*.21;roll+=side*(draw*.12+strike*.18);
    }else if(kind==='candyFist'){
      hipYaw=side*(draw*.13-strike*.27);twist=side*(draw*.27-strike*.44);lean-=strike*.15;
    }else if(kind==='push'){
      hipYaw=dir*(draw*.18-strike*.36);twist=dir*(draw*.42-strike*.65);
    }else if(kind==='gather'){lean+=draw*.14-strike*.23;}
    else if(kind==='lift'){roll+=side*(draw*.18-strike*.14);lean+=draw*.16-strike*.13;}
    else if(kind==='starfall'){lean+=draw*.21-strike*.29;}
    driveJoint(this.pelvis,0,hipYaw,roll*.45);
    driveJoint(this.torso,lean,twist,roll*.55);
    driveJoint(this.head,-lean*.51,-(hipYaw+twist)*.44,-roll*.46);
    for(const [i,j] of this.joints.entries()){
      const sign=i?1:-1, active=sign===side, suffix=i?'R':'L';
      let arm=.24+sign*.075,elbow=.44,spread=sign*(.13+breathe*.02),palm=.12;
      let thigh=i?.26:.08,knee=i?-.66:-.32,hipOut=sign*.055-bank*.20,ankle=-.15;
      let armTwist=0;
      switch(kind){
        case 'candyFist':
          if(active){arm+=-.29*draw+1.10*strike;elbow+=1.23*draw-.38*strike;spread+=sign*(.27*draw-.25*strike);}
          else{arm+=.25*draw-.18*strike;elbow+=.45*strike;}
          break;
        case 'candyHeel':
          if(active){
            thigh=.18+.69*draw+1.16*strike;knee=-.33-1.36*draw+.42*strike;
            hipOut+=sign*(.26*draw+.42*strike);ankle+=.32*strike;
          }else{knee-=.35*strike;thigh-=.12*strike;}
          spread+=sign*(active?.54:.84)*(draw+strike);elbow+=active?.24*draw:.36*strike;
          break;
        case 'lift':
          if(active){arm+=-.37*draw+1.60*strike;elbow+=.57*draw+.25*strike;spread+=sign*.28*draw;palm-=.72*strike;}
          else{spread+=sign*.41*strike;knee-=.32*strike;}
          break;
        case 'push':
          if(active){arm+=.85*draw+.67*strike;elbow+=.68*draw-.33*strike;
            spread+=dir*(-.83*draw+.98*strike);armTwist=dir*(.28*draw-.65*strike);}
          else{spread-=dir*.43*strike;elbow+=.32*strike;}
          break;
        case 'gather':
          arm+=.54*draw+.99*strike;spread+=sign*(.98*draw-.96*strike);
          elbow+=.44*strike;palm-=.30*strike;knee-=.26*strike;
          break;
        case 'starfall':
          arm+=2.51*draw+.56*strike;elbow+=.28*draw-.34*strike;
          spread+=sign*(.39*draw+.24*strike);palm+=.57*strike;
          thigh+=.36*draw-.24*strike;knee-=.49*draw;
          break;
      }
      driveJoint(j.Upper,arm,armTwist,spread);driveJoint(j.Fore,elbow);driveJoint(j.Palm,palm);
      driveJoint(j.Coat,.16*thigh+.08*bank,0,sign*(.045+.13*Math.abs(bank)+.22*(active && kind==='candyHeel'?strike:0)));
      driveJoint(j.Thigh,thigh,0,hipOut);driveJoint(j.Shin,knee);driveJoint(j.Toe,ankle);
      // Only accent a recognized stroke. The other limbs and normal camera motion stay player driven.
      const leg=active && kind==='candyHeel',hand=active && kind==='candyFist';
      this.accents['Thigh'+suffix]=leg?.36*strike:0;
      this.accents['Shin'+suffix]=leg?.76*strike:0;
      this.accents['Upper'+suffix]=(hand?.34:move&&!move.basic?.16:0)*strike;
      this.accents['Fore'+suffix]=(hand?.52:move&&!move.basic?.19:0)*strike;
    }
    this.accents.Torso=.20*strike;
    return (kind==='starfall'?.20*draw-.12*strike:kind==='lift'?.10*strike:0);
  }
}

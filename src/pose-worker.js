self.exports = {};
importScripts('../public/vendor/vision_bundle.js');
const { FilesetResolver, PoseLandmarker, GestureRecognizer } = self.exports;
let model,hands,vision,delegate='GPU';
self.onmessage=async({data})=>{
  if(data.type==='init'){
    try{
      vision=await FilesetResolver.forVisionTasks(new URL('../public/vendor/wasm/',self.location.href).href);
      const options={baseOptions:{modelAssetPath:new URL('../public/models/pose_landmarker_lite.task',self.location.href).href,delegate:'GPU'},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.45,minTrackingConfidence:.45};
      try{model=await PoseLandmarker.createFromOptions(vision,options);}catch{options.baseOptions.delegate='CPU';model=await PoseLandmarker.createFromOptions(vision,options);}
      delegate=options.baseOptions.delegate;
      self.postMessage({type:'progress',phase:'warming'});
      // Compile and run the graph before the player grants camera access or enters battle.
      const canvas=new OffscreenCanvas(256,256);canvas.getContext('2d').fillRect(0,0,256,256);
      const bitmap=await createImageBitmap(canvas);
      try{
        model.detectForVideo(bitmap,0);
        // Measure after shader compilation, rather than treating cold startup as steady-state speed.
        const start=performance.now();model.detectForVideo(bitmap,1);
        if(delegate==='GPU'&&performance.now()-start>300){await model.setOptions({baseOptions:{delegate:'CPU'}});delegate='CPU';model.detectForVideo(bitmap,2);}
      }finally{bitmap.close();}
      self.postMessage({type:'ready',delegate});
    }catch(error){self.postMessage({type:'error',message:'姿态模型加载失败，请刷新重试，或先用按键游玩。',detail:String(error)});}
  }
  if(data.type==='prepare-hands'){
    try{
      hands=await GestureRecognizer.createFromOptions(vision,{
        baseOptions:{modelAssetPath:new URL('../public/models/gesture_recognizer.task',self.location.href).href,delegate:'CPU'},
        runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.38,minHandPresenceConfidence:.38,
        cannedGesturesClassifierOptions:{scoreThreshold:.65,maxResults:1},
      });
      self.postMessage({type:'hands-ready'});
    }catch(error){self.postMessage({type:'hands-error',detail:String(error)});}
  }
  if(data.type==='frame'&&model){
    if(data.heroSelect){
      let candidates=[];
      const {width,height}=data.bitmap;
      try{
        const result=hands.recognizeForVideo(data.bitmap,data.time);
        candidates=result.landmarks.map((points,i)=>({points,category:result.gestures[i]?.[0]?.categoryName}));
      }catch(error){hands=null;self.postMessage({type:'hands-error',detail:String(error)});}
      finally{data.bitmap.close();}
      self.postMessage({type:'result',heroSelect:true,candidates,width,height,time:data.time,epoch:data.epoch});
      return;
    }
    if(data.draftId!==undefined){
      let gesture=null;
      try{
        gesture=hands?.recognizeForVideo(data.bitmap,data.time).gestures[0]?.[0]?.categoryName??null;
      }catch{/* Keep the existing body tracker and manual choices available. */}
      finally{data.bitmap.close();}
      self.postMessage({type:'result',epoch:data.epoch,draftId:data.draftId,time:data.time,gesture});
      return;
    }
    try{const start=performance.now();const result=model.detectForVideo(data.bitmap,data.time);const ms=performance.now()-start;
      // Software WebGL can be much slower than the CPU on machines without usable graphics acceleration.
      if(delegate==='GPU'&&ms>300){try{await model.setOptions({baseOptions:{delegate:'CPU'}});delegate='CPU';}catch{/* Keep the working GPU graph if fallback is unavailable. */}}
      let handPoints=[],handCategories=[];
      if(data.sword && hands && result.landmarks.length){
        try{
          const result=hands.recognizeForVideo(data.bitmap,data.time);
          handPoints=result.landmarks;
          handCategories=result.gestures.map(list=>list[0]?.categoryName);
        }
        catch(error){hands=null;self.postMessage({type:'hands-error',detail:String(error)});}
      }
      self.postMessage({type:'result',points:result.landmarks[0]||null,worldPoints:result.worldLandmarks?.[0]??null,
        handPoints,handCategories,time:data.time,epoch:data.epoch,ms,delegate,width:data.bitmap.width,height:data.bitmap.height});}
    catch(error){self.postMessage({type:'frame-error',epoch:data.epoch,detail:String(error)});}
    finally{data.bitmap.close();}
  }
};

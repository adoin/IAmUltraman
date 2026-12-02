# Runtime dependencies and asset sources

## Three.js

Three.js 0.180.0, copyright 2010–2025 Three.js authors, MIT license. The pinned runtime and loader utilities are copied into `public/vendor/three`; see `public/vendor/three/LICENSE`.

## MediaPipe Tasks Vision

Google MediaPipe Tasks Vision 0.10.32, Pose Landmarker Lite, and Gesture Recognizer are used for local motion recognition. Apache License 2.0, copyright Google LLC. See `public/vendor/LICENSE`, the [Pose Landmarker documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) and the [Gesture Recognizer model card](https://huggingface.co/litert-community/MediaPipe-GestureRecognizer).

## Creature and hero assets

Original ImageGen concepts under `art/concepts` were reconstructed as 3D models in Tripo Studio, then reduced, rigged, weighted, and animated in Blender for this project. See [the asset workflow](art/README.md) and the [Tripo Studio terms, section 5.2](https://www.tripo3d.ai/terms). The MIT license applies to the software. Tripo Studio is credited for the generated meshes.

The playable Sword Saint and Warden use original Tripo reconstructions. The Warden uses separate front and rear references and a custom Blender rig. The arena, animations, effects and synthesized sounds are authored for this game. The UI uses system fonts.

魔女甜心采用本项目原创参考图，经 [Tripo 3D](https://studio.tripo3d.com/workspace/generate/19423209-9992-4dc9-86f3-bbc6226c6b9e) 生成带贴图网格，由 Blender 减面和绑定骨骼。星糖、施法动作和法术效果由项目生成。

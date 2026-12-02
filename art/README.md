# 裂域回响 美术

战斗发光图集 `public/fx/combat-emission.webp` 为本项目原创生成。四个区域分别是热爆、电浆、剑痕和金色落点。在 Three.js 中使用加色混合，与三维剑体、轨迹带和冲击波组合。

体感姿态用每段肢体的方向驱动骨骼，保留角色自身的骨长。机甲肩甲独立于上臂，剑圣长袍下摆的蒙皮同时受两腿影响。摄像头的横向站位只控制角色在场地上的位置。

机甲守门人由两张独立的正交参考图生成。前视图的青色目镜和后视图的封闭头甲分别放入 Tripo 的「前」「后」槽。使用 Blender 运行 `blender -b --factory-startup -P art/rig_warden.py -- <原始GLB> 90` 可重建网页用蒙皮模型。拳与脚的落点分别绑定到左右掌骨和足骨。[前视图](concepts/warden-front.png) · [后视图](concepts/warden-back.png) · [Tripo 原始模型](https://studio.tripo3d.com/workspace/generate/58dd37a7-3b1a-47c9-84ab-45a31cbb7ac9)

剑圣的定稿在 `concepts/sword-saint.png`，修正手势后的 Tripo 高模在 `models/sword-saint.glb`。用 Blender 运行 `blender -b --factory-startup -P art/rig_sword_saint.py` 可生成网页用的蒙皮模型和技能动作。左右眼睑的发光网格跟随场内角色的头骨，万剑归宗时点亮。

角色概念图均由内置 ImageGen 生成。每张都是单体、无背景道具、全身中立姿势的建模参考。Tripo Studio 用对应概念输入进行图生 3D，所有素材均为本项目设计。

| 角色 | 概念源 | 提示词的角色部分 |
| --- | --- | --- |
| 炭岩行者 | [cinder-walker.png](concepts/cinder-walker.png) | 裂纹玄武岩、烧结工业陶瓷、铜橙色胸口裂隙，宽而低的双足重装轮廓 |
| 晶爬兽 | [glass-skitter.png](concepts/glass-skitter.png) | 钴蓝晶体与陶瓷种荚，四条分离的支撑足，浅紫发光点 |
| 霜瓷斥候 | [frost-skipper.png](concepts/frost-skipper.png) | 白色哑光陶瓷、蓝灰柔性关节、叶状四足躯体与短传感器 |
| 芦骨潜猎者 | [reed-stalker.png](concepts/reed-stalker.png) | 芦苇编织与橄榄色树皮，琥珀面具，细长双足与钝钳 |
| 锈螳追击手 | [rust-mantis.png](concepts/rust-mantis.png) | 砖红虫甲、象牙色肩壳、黑色六角面板和长钳 |
| 空壳君主 | [hollow-regent.png](concepts/hollow-regent.png) | 骨白与紫黑陶瓷的风暴机械，洋红胸核，粗厚四肢与建筑式冠脊 |
| 玄岩统御者 | [granite-sovereign.png](concepts/granite-sovereign.png) | 裂开的黑花岗岩巨像、青玉矿纹、矩形冠脊与琥珀色核心 |

生成提示共同要求单只原创生物、完整身形、略带角度的正视图、中性灰背景、均匀漫光、分离的肢体和中立绑骨姿势，不含文字、商标或既有角色特征。炭岩行者与空壳君主采用 Tripo v2.5 的着色网格，其余角色采用 P2.0 四边面生成与 Tripo 贴图。

## Blender 工作流

可编辑 Blender 源文件保存在 [rigs](rigs/)。用 Blender 5.2 的后台模式运行 `rig_creature.py` 可重建模型。脚本对 Tripo 导出的模型校正朝向和落地点、减面至网页预算、压缩贴图尺寸，并按四足或双足体型添加十根骨骼及归一化蒙皮权重。在 Blender 内定义待机、推进、预警攻击、硬直和倒地五种独立动作，随同蒙皮网格导出到 GLB。游戏根据每只怪兽的状态选播动作，攻击动画随该敌人的蓄力和出手时间缩放。

```sh
blender -b -t 4 --factory-startup --disable-autoexec --python-exit-code 1 \
  --python art/rig_creature.py -- cinder-walker <tripo-input.glb> public/models/creatures/cinder-walker.glb -90 art/rigs/cinder-walker.blend
```

霜瓷斥候的 Tripo 导出已经朝向正前方，重建时将角度设为 `0`。模型贴图统一压至最多 1024 像素。

运行 `npm test` 可验证每个输出包含有效蒙皮、骨骼关节和五种动作，以及模型体积与三角形预算。使用素材时参阅 [第三方依赖与来源说明](../THIRD_PARTY_NOTICES.md)。

## 魔女甜心

建模使用定稿的[正面](concepts/sweetheart-front.png)与[背面](concepts/sweetheart-back.png)。[Tripo 原始网格](https://studio.tripo3d.com/workspace/generate/19423209-9992-4dc9-86f3-bbc6226c6b9e)保留在工作台。以 Blender 后台运行 `art/rig_sweetheart.py -- <Tripo.glb> 90`，生成带身体和四肢骨骼的网页模型。背后的三颗星糖由游戏单独绘制，随控制命中与星落消耗更新。袖口、手指与两片外裙按网格连通性分配权重，裙片有独立骨骼。

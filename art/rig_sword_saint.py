"""Build the floating hero, pose clips, eyelid highlights and first-person hand from the approved sculpt."""
from pathlib import Path
import math
import sys
import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rig_creature import key_clip, segment_distance

root = Path(__file__).resolve().parents[1]
output = root / 'public/models/heroes'
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 24
bpy.ops.import_scene.gltf(filepath=str(root / 'art/models/sword-saint.glb'),merge_vertices=True)
mesh = next(obj for obj in bpy.context.selected_objects if obj.type == 'MESH')
bpy.context.view_layer.objects.active = mesh
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
mesh.rotation_mode='XYZ'
mesh.rotation_euler.z = -math.pi / 2
bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
mesh.name = 'SwordSaint'
# Reserve the original geometry for the much closer first-person camera.
hand = mesh.copy()
hand.data = mesh.data.copy()
bpy.context.collection.objects.link(hand)
weld=mesh.modifiers.new('Join coincident UV borders','WELD')
weld.merge_threshold=.000002
bpy.ops.object.modifier_apply(modifier=weld.name)
mod = mesh.modifiers.new('Web mesh', 'DECIMATE')
mod.ratio = 26500 / len(mesh.data.polygons)
bpy.ops.object.modifier_apply(modifier=mod.name)
for image in bpy.data.images:
    if max(image.size) > 1536:
        image.scale(1536,1536)
        image.pixels[0] = image.pixels[0]
        image.pack()

def export(name, objects, animated=False):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(output / name), export_format='GLB',
        use_selection=True, export_animations=animated, export_animation_mode='NLA_TRACKS',
        export_image_format='JPEG', export_image_quality=87)

# Extract the raised hand with its actual UVs. The viewmodel supplies the adjoining sleeve.
bm = bmesh.new()
bm.from_mesh(hand.data)
wrist = Vector((-.201,-.104,.754))
direction = Vector((.024,-.072,.069)).normalized()
bmesh.ops.delete(bm,geom=[v for v in bm.verts if (v.co-wrist).length>.136 or
    (v.co-wrist).dot(direction)<-.003 or v.co.x>-.153 or v.co.z<.731],context='VERTS')
turn = direction.rotation_difference(Vector((.10,.84,.53)).normalized())
for v in bm.verts:
    v.co = turn @ (v.co-wrist) * 3.0
bm.to_mesh(hand.data)
bm.free()
bpy.context.view_layer.objects.active=hand
hand_weld=hand.modifiers.new('Join UV borders','WELD')
hand_weld.merge_threshold=.000006
bpy.ops.object.modifier_apply(modifier=hand_weld.name)
hand_detail=hand.modifiers.new('First person detail','DECIMATE')
hand_detail.ratio=min(1,4200/len(hand.data.polygons))
bpy.ops.object.modifier_apply(modifier=hand_detail.name)
if len(hand.data.polygons)<160:
    raise ValueError("Hand crop missed the sculpt")
export('sword-hand.glb',[hand])
bpy.data.objects.remove(hand,do_unlink=True)

# Coordinates are measured on the approved sculpt after turning it toward the camera.
specs=[
    ('Body',(0,0,.34),(.015,-.01,.71),None),
    ('Head',(.026,-.03,.77),(.035,-.045,.945),'Body'),
    ('Hair',(-.07,.01,.80),(-.17,.10,.60),'Head'),
    ('Robe',(0,.0,.34),(-.035,.04,.075),'Body'),
    ('UpperR',(-.057,-.025,.72),(-.14,-.050,.632),'Body'),
    ('ForeR',(-.14,-.050,.632),(-.20,-.105,.755),'UpperR'),
    ('UpperL',(.075,-.03,.72),(.137,-.09,.576),'Body'),
    ('ForeL',(.137,-.09,.576),(.225,-.18,.476),'UpperL')]
data=bpy.data.armatures.new('Sword Saint skeleton')
rig=bpy.data.objects.new('SwordSaintRig',data)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for name,head,tail,parent in specs:
    b=data.edit_bones.new(name)
    b.head,b.tail=head,tail
    if parent: b.parent=data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
groups=[mesh.vertex_groups.new(name=s[0]) for s in specs]
for vertex in mesh.data.vertices:
    pt=vertex.co
    dist=[segment_distance(pt,Vector(h),Vector(t)) for _,h,t,_ in specs]
    if pt.z>.825: dist[1]*=.08
    if pt.z<.39: dist[3]*=.12
    nearest=sorted(range(len(specs)),key=lambda i:dist[i])[:3]
    weights=[(.0014+dist[i])**-2.8 for i in nearest]
    for idx,weight in zip(nearest,weights):
        groups[idx].add([vertex.index],weight/sum(weights),'REPLACE')
skin=mesh.modifiers.new('Hero skin','ARMATURE')
skin.object=rig
mesh.parent=rig
poses={
    'float':{'Body':(.012,0,.008),'Hair':(.06,0,.025),'Robe':(-.03,.025,0)},
    'sweep':{'Body':(0,.1,.16),'UpperR':(.12,.08,-.46),'ForeR':(-.08,0,.25)},
    'cleave':{'UpperR':(-.52,0,0),'ForeR':(-.33,0,0),'Head':(.08,0,0)},
    'counter':{'UpperR':(.02,0,.22),'UpperL':(-.22,0,-.32),'ForeL':(-.30,0,-.12)},
    'rain':{'Head':(-.095,0,0),'UpperR':(-.32,0,.04),'ForeR':(-.27,0,0),'Hair':(.12,0,.04)}
}
for name,bones in poses.items():
    frames=[(1,0),(26,1),(51,0)] if name=='float' else [(1,0),(7,-.2),(14,1),(27,0)]
    key_clip(rig,name,frames,lambda bone,t:tuple(c*t for c in bones.get(bone,(0,0,0))))

# These narrow surfaces sit on the actual eyelids and follow the head bone during the cut-in.
eyes=[]
for label,xc,zc in [('R',.0218,.8885),('L',.055,.8856)]:
    verts=[]; faces=[]
    for i in range(9):
        k=i/4-1
        x=xc+k*.008
        z=zc+.0017*k*k
        ok,hit,_,_=mesh.ray_cast(Vector((x,-.8,z)),Vector((0,1,0)))
        if not ok: raise ValueError('Eye surface missing')
        thick=.00025+.0011*(1-k*k)
        verts.extend([(x,hit.y-.0016,z-thick),(x,hit.y-.0016,z+thick)])
        if i: faces.append((2*i-2,2*i,2*i+1,2*i-1))
    eye_mesh=bpy.data.meshes.new('Eyelid')
    eye_mesh.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new('EyeLight'+label,eye_mesh)
    bpy.context.collection.objects.link(obj)
    group=obj.vertex_groups.new(name='Head');group.add(list(range(len(verts))),1,'REPLACE')
    modifier=obj.modifiers.new('Head skin','ARMATURE');modifier.object=rig
    obj.parent=rig;eyes.append(obj)
export('sword-saint.glb',[rig,mesh,*eyes],True)

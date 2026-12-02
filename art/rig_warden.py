"""Blender -b --factory-startup -P art/rig_warden.py -- <Tripo GLB> <yaw degrees>."""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from rig_creature import segment_distance

source,yaw=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source,merge_vertices=True)
parts=[o for o in bpy.context.selected_objects if o.type=='MESH']
for part in parts:
    matrix=part.matrix_world.copy()
    part.parent=None
    part.matrix_world=matrix
bpy.ops.object.select_all(action='DESELECT')
for part in parts: part.select_set(True)
mesh=parts[0]
bpy.context.view_layer.objects.active=mesh
if len(parts)>1: bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
mesh.rotation_mode='XYZ'
mesh.rotation_euler.z=math.radians(float(yaw))
bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
mesh.name='GatekeeperArmor'
weld=mesh.modifiers.new('Join coincident armor seams','WELD')
weld.merge_threshold=.000002
bpy.ops.object.modifier_apply(modifier=weld.name)
lod=mesh.modifiers.new('Play mesh','DECIMATE')
lod.ratio=min(1,28000/len(mesh.data.polygons))
bpy.ops.object.modifier_apply(modifier=lod.name)
points=[v.co.copy() for v in mesh.data.vertices]
lo=Vector(tuple(min(p[i] for p in points) for i in range(3)))
hi=Vector(tuple(max(p[i] for p in points) for i in range(3)))
height=hi.z-lo.z
base=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
for vertex in mesh.data.vertices: vertex.co=(vertex.co-base)/height
half=(hi.x-lo.x)/height/2
for image in bpy.data.images:
    if max(image.size)>1536:
        image.scale(1536,1536)
        image.pixels[0]=image.pixels[0]
        image.pack()

# Calibrated for the front / rear A-pose, with +Y pointing toward enemies.
specs=[('Pelvis',(0,0,.47),(0,0,.62),None),
       ('Torso',(0,0,.62),(0,0,.845),'Pelvis'),
       ('Helmet',(0,0,.87),(0,0,.99),'Torso')]
for side,sign in [('L',-1),('R',1)]:
    def at(x,y,z):return (sign*x*half,y,z)
    shoulder,elbow,wrist,palm=at(.56,0,.807),at(.77,.002,.650),at(.93,.016,.525),at(.94,.026,.488)
    hip,knee,ankle,toe=at(.28,0,.53),at(.41,.014,.299),at(.49,-.012,.095),at(.50,.05,.043)
    specs.extend([('Shoulder'+side,shoulder,elbow,'Torso'),
                  ('Upper'+side,shoulder,elbow,'Torso'),('Fore'+side,elbow,wrist,'Upper'+side),
                  ('Palm'+side,palm,at(.94,.032,.455),'Fore'+side),
                  ('Thigh'+side,hip,knee,'Pelvis'),('Shin'+side,knee,ankle,'Thigh'+side),
                  ('Toe'+side,toe,at(.50,.085,.036),'Shin'+side)])
rig_data=bpy.data.armatures.new('Warden joints')
rig=bpy.data.objects.new('WardenRig',rig_data)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for name,head,tail,parent in specs:
    bone=rig_data.edit_bones.new(name)
    bone.head,bone.tail=head,tail
    if parent:bone.parent=rig_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
segments={s[0]:(Vector(s[1]),Vector(s[2])) for s in specs}
groups={name:mesh.vertex_groups.new(name=name) for name in segments}
for vertex in mesh.data.vertices:
    pt=vertex.co
    spread=abs(pt.x)/half
    side='L' if pt.x<0 else 'R'
    if pt.z>.872 and spread<.40:
        names=['Helmet']
    elif pt.z>.415 and spread>.71-.82*(pt.z-.5):
        names=[part+side for part in ['Upper','Fore','Palm']]
        if pt.z>.77 and spread<.65:names.append('Torso')
    elif pt.z<.56:
        names=[part+side for part in ['Thigh','Shin','Toe']]
        if pt.z>.44:names.append('Pelvis')
    else:
        names=['Pelvis','Torso']
        if pt.z>.835 and spread<.32:names.append('Helmet')
    weights=sorted([(1/(.0008+segment_distance(pt,*segments[name]))**2.5,name) for name in names],reverse=True)[:3]
    total=sum(w for w,_ in weights)
    # The broad pauldrons float above the shoulder joint. They lift only slightly
    # even when the arm rotates overhead; blend the rim into the upper arm.
    cap=min(1,max(0,(pt.z-.755)/.056))*min(1,max(0,(spread-.31)/.29)) if pt.z<.925 else 0
    if names==['Helmet']:cap=0
    if cap:groups['Shoulder'+side].add([vertex.index],cap,'REPLACE')
    for w,name in weights:
        if cap<1:groups[name].add([vertex.index],(1-cap)*w/total,'REPLACE')
mod=mesh.modifiers.new('Articulated armor','ARMATURE')
mod.object=rig
mesh.parent=rig
bpy.ops.object.select_all(action='DESELECT')
mesh.select_set(True);rig.select_set(True)
out=Path(__file__).resolve().parents[1]/'public/models/heroes/warden.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_animations=False,
                          export_image_format='JPEG',export_image_quality=88)
print('WARDEN',len(mesh.data.polygons),'triangles',len(specs),'joints',out.stat().st_size,'bytes')

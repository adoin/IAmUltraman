"""Blender -b --factory-startup -P art/rig_sweetheart.py -- <Tripo GLB> <yaw degrees>."""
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
mesh.name='SweetheartCostume'
weld=mesh.modifiers.new('Join coincident seams','WELD')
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
specs=[('Pelvis',(0,0,.43),(0,0,.54),None),
       ('Torso',(0,0,.54),(0,0,.686),'Pelvis'),
       ('Head',(0,0,.69),(0,0,.94),'Torso')]
for side,sign in [('L',-1),('R',1)]:
    def at(x,y,z): return (sign*x*half,y,z)
    shoulder,elbow,wrist=at(.34,0,.664),at(.59,0,.552),at(.84,0,.465)
    hip,knee,ankle=at(.16,0,.46),at(.22,.008,.256),at(.25,0,.068)
    specs.extend([('Upper'+side,shoulder,elbow,'Torso'),('Fore'+side,elbow,wrist,'Upper'+side),
                  ('Palm'+side,wrist,at(.98,.01,.412),'Fore'+side),
                  ('Thigh'+side,hip,knee,'Pelvis'),('Shin'+side,knee,ankle,'Thigh'+side),
                  ('Toe'+side,ankle,at(.25,.045,.025),'Shin'+side),
                  ('Coat'+side,at(.41,-.015,.48),at(.67,-.03,.185),'Pelvis')])
rig_data=bpy.data.armatures.new('Sweetheart joints')
rig=bpy.data.objects.new('SweetheartRig',rig_data)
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
# Trace the surface rather than assigning neighboring sleeves, fingers and coat panels by X alone.
vertices=mesh.data.vertices
adjacent=[set() for v in vertices]
for edge in mesh.data.edges:
    a,b=edge.vertices
    adjacent[a].add(b)
    adjacent[b].add(a)
seams={}
for v in vertices:
    key=tuple(round(x,5) for x in v.co)
    if key in seams:
        other=seams[key]
        adjacent[v.index].add(other)
        adjacent[other].add(v.index)
    else:
        seams[key]=v.index

def islands(low,high):
    remaining={v.index for v in vertices if low<=v.co.z<high}
    while remaining:
        stack=[remaining.pop()]
        part=set()
        while stack:
            i=stack.pop()
            part.add(i)
            fresh=remaining & adjacent[i]
            remaining.difference_update(fresh)
            stack.extend(fresh)
        yield part

arms=set()
for part in islands(.30,.602):
    if any(abs(vertices[i].co.x)>half*.90 for i in part):
        arms.update(part)
coat=set()
for part in islands(0,.46):
    bottom=min(vertices[i].co.z for i in part)
    if .12<bottom<.28:
        coat.update(part)
weights=[]
for vertex in vertices:
    pt=vertex.co
    spread=abs(pt.x)/half
    side='L' if pt.x<0 else 'R'
    if vertex.index in coat:
        belt=max(0,min(1,(pt.z-.34)/.12))
        weights.append({'Coat'+side:1-belt,'Pelvis':belt})
        continue
    arm=vertex.index in arms if pt.z<.602 else spread>.79-(pt.z-.45)*2.43
    if pt.z>.707:
        names=['Head']
    elif arm:
        names=[part+side for part in ['Upper','Fore','Palm']]
        if pt.z>.607 and spread<.54:names.append('Torso')
    elif pt.z<.46:
        names=[part+side for part in ['Thigh','Shin','Toe']]
        if pt.z>.395:names.append('Pelvis')
    else:
        names=['Pelvis','Torso']
        if pt.z>.665:names.append('Head')
    influence={name:1/(.00065+segment_distance(pt,*segments[name]))**2.2 for name in names}
    total=sum(influence.values())
    weights.append({k:w/total for k,w in influence.items()})

# Feather boundaries along the mesh, never across the air gap between wrist and hip.
for _ in range(4):
    blended=[]
    for i,current in enumerate(weights):
        neighbors=adjacent[i]
        if not neighbors:
            blended.append(current)
            continue
        result={name:.53*w for name,w in current.items()}
        for j in neighbors:
            for name,w in weights[j].items():
                result[name]=result.get(name,0)+.47*w/len(neighbors)
        top=sorted(result.items(),key=lambda entry:entry[1],reverse=True)[:4]
        total=sum(w for _,w in top)
        blended.append({k:w/total for k,w in top})
    weights=blended
for i,influence in enumerate(weights):
    for name,w in influence.items():
        if w>.00001:groups[name].add([i],w,'REPLACE')
mod=mesh.modifiers.new('Sweetheart skin','ARMATURE')
mod.object=rig
mesh.parent=rig
bpy.ops.object.select_all(action='DESELECT')
mesh.select_set(True);rig.select_set(True)
out=Path(__file__).resolve().parents[1]/'public/models/heroes/sweetheart.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_animations=False,
                          export_image_format='JPEG',export_image_quality=88)
print('SWEETHEART',len(mesh.data.polygons),'triangles',len(specs),'joints',out.stat().st_size,'bytes')

"""Normalize a Tripo GLB, reduce its geometry, rig it and export game clips.

blender -b -t 4 --factory-startup --disable-autoexec --python-exit-code 1 \
  --python art/rig_creature.py -- <id> <input.glb> <output.glb> [heading_degrees] [source.blend]
"""
import math
import pathlib
import sys

import bpy
from mathutils import Vector

PROFILES = {
    "cinder-walker": (23000, "heavy"),
    "glass-skitter": (14000, "crawler"),
    "reed-stalker": (19000, "stalker"),
    "hollow-regent": (26000, "boss"),
    "frost-skipper": (14000, "crawler"),
    "rust-mantis": (18000, "stalker"),
    "granite-sovereign": (26000, "boss"),
}


def profile_bones(style, width, depth):
    body = [
        ("body", (0, 0, .39), (0, 0, .72), None, 1.0),
        ("head", (0, 0, .72), (0, 0, .94), "body", .88),
    ]
    if style == "crawler":
        body = [("body", (0, depth*.27, .50), (0, -depth*.27, .65), None, .9),
                ("head", (0, -depth*.20, .49), (0, -depth*.43, .60), "body", .84)]
        for side, sign in (("L", 1), ("R", -1)):
            for group, facing in (("Fore", -1), ("Hind", 1)):
                x, y = width*sign, depth*facing
                upper = f"{group}Upper{side}"
                body.extend([
                    (upper, (x*.14,y*.18,.53), (x*.34,y*.30,.32), "body", 1.06),
                    (f"{group}Lower{side}", (x*.34,y*.30,.32), (x*.47,y*.38,.05), upper, 1.04),
                ])
        return body
    for side, sign in (("L", 1), ("R", -1)):
        x = width*sign
        spread = .39 if style == "stalker" else .43
        body.extend([
            (f"UpperArm{side}", (x*.19,0,.73), (x*.33,-depth*.02,.55), "body", 1.03),
            (f"LowerArm{side}", (x*.33,-depth*.02,.55), (x*spread,-depth*.14,.36), f"UpperArm{side}", 1.04),
            (f"UpperLeg{side}", (x*.12,0,.44), (x*.17,-depth*.06,.24), "body", 1.10),
            (f"LowerLeg{side}", (x*.17,-depth*.06,.24), (x*.19,-depth*.12,.045), f"UpperLeg{side}", 1.08),
        ])
    return body


def segment_distance(point, head, tail):
    delta = tail-head
    along = max(0.0, min(1.0, (point-head).dot(delta)/delta.length_squared))
    return (point-head-delta*along).length_squared


def prepare_mesh(target, orientation):
    meshes = [obj for obj in bpy.context.selected_objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError("GLB contains no mesh")
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world
        obj.select_set(True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if orientation:
        mesh.rotation_mode = "XYZ"
        mesh.rotation_euler.z = math.radians(orientation)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    xyz = list(zip(*(vertex.co.copy() for vertex in mesh.data.vertices)))
    minimum, maximum = Vector(map(min, xyz)), Vector(map(max, xyz))
    center = (minimum+maximum)*.5
    center.z = minimum.z
    height = maximum.z-minimum.z
    if height <= 0:
        raise ValueError("Mesh height must be positive")
    for vertex in mesh.data.vertices:
        vertex.co = (vertex.co-center)/height

    if len(mesh.data.polygons) > target:
        modifier = mesh.modifiers.new("Game topology", "DECIMATE")
        modifier.ratio = target/len(mesh.data.polygons)
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    for face in mesh.data.polygons:
        face.use_smooth = True
    for material in mesh.data.materials:
        if material and material.node_tree:
            shader = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
            if shader and not shader.inputs["Roughness"].is_linked:
                shader.inputs["Roughness"].default_value = .69
    for image in bpy.data.images:
        size = tuple(image.size)
        if not image.has_data or max(size) <= 1024:
            continue
        scale = 1024/max(size)
        image.scale(*(max(1,round(pixels*scale)) for pixels in size))
        # Blender's image resize alone can leave the old packed bytes marked clean.
        image.pixels[0] = image.pixels[0]
        image.pack()
    return mesh, (maximum.x-minimum.x)/height, (maximum.y-minimum.y)/height


def rig_mesh(mesh, style, width, depth):
    data = bpy.data.armatures.new("Creature skeleton")
    rig = bpy.data.objects.new("CreatureRig", data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    specs = profile_bones(style,width,depth)
    groups = {}
    segments = []
    for name, head, tail, parent, priority in specs:
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
        groups[name] = mesh.vertex_groups.new(name=name)
        segments.append((name,Vector(head),Vector(tail),priority))
    bpy.ops.object.mode_set(mode="OBJECT")
    for vertex in mesh.data.vertices:
        point = vertex.co
        ranks = sorted((segment_distance(point,head,tail)/priority,name) for name,head,tail,priority in segments)[:3]
        weights = [(name,1/(.003+measure)**2.8) for measure,name in ranks]
        total = sum(weight for _,weight in weights)
        for name,weight in weights:
            groups[name].add([vertex.index],weight/total,"REPLACE")
    skin = mesh.modifiers.new("Skin", "ARMATURE")
    skin.object = rig
    mesh.parent = rig
    return rig


def key_clip(rig, name, frames, pose):
    animation = rig.animation_data_create()
    action = bpy.data.actions.new(name)
    animation.action = action
    for frame, strength in frames:
        for bone in rig.pose.bones:
            bone.rotation_mode = "XYZ"
            bone.rotation_euler = pose(bone.name,strength)
            bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=bone.name)
    track = animation.nla_tracks.new()
    track.name = name
    animation.action = None
    track.strips.new(name,int(action.frame_range[0]),action)


def animate(rig, style):
    def pose(who, name, value):
        sign = -1 if name.endswith("R") else 1
        upper = "Upper" in name
        paired = upper or "Lower" in name
        if who == "idle":
            return (value*.055,0,value*.025) if name in {"body","head"} else (value*.06 if upper else 0,0,0)
        if who == "advance":
            stride = sign*(-1 if name.startswith("Fore") else 1)
            if "Arm" in name:
                stride *= -.7
            return (stride*value*(.36 if upper else .18),0,0) if paired else (value*.035,0,0)
        if who == "attack":
            if name == "body":
                return (value*(-.28 if style == "crawler" else .25),0,value*.11)
            arm = "Arm" in name or name.startswith("Fore")
            return (value*(-.70 if upper else -.40),0,value*sign*.18) if arm else (value*.08,0,0)
        if who == "stagger":
            return (-value*.38,0,value*.20) if name in {"body","head"} else (value*.17,0,0)
        return (value*.95,0,value*.32) if name == "body" else (value*.50,0,0)

    timings = {
        "idle": [(1,0),(25,1),(49,0)],
        "advance": [(1,0),(7,1),(13,0),(19,-1),(25,0)],
        "attack": [(1,0),(9,-.64),(15,1),(24,0)],
        "stagger": [(1,0),(5,1),(15,0)],
        "fall": [(1,0),(8,.84),(19,1)],
    }
    for name, frames in timings.items():
        key_clip(rig,name,frames,lambda part,value,name=name: pose(name,part,value))


def main():
    kind,source,output,*other = sys.argv[sys.argv.index("--")+1:]
    target,style = PROFILES[kind]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=str(pathlib.Path(source).resolve()))
    mesh,width,depth = prepare_mesh(target,float(other[0]) if other else 0)
    mesh.name = kind
    rig = rig_mesh(mesh,style,width,depth)
    animate(rig,style)
    if len(other) > 1:
        bpy.ops.file.pack_all()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(pathlib.Path(other[1]).resolve()),compress=True)
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    rig.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(pathlib.Path(output).resolve()),export_format="GLB",
                              use_selection=True,export_animations=True,export_animation_mode="NLA_TRACKS",
                              export_image_format="JPEG",export_image_quality=89)
    print(f"{kind}: {len(mesh.data.polygons)} faces, {len(rig.data.bones)} bones, {width:.2f} wide, {depth:.2f} deep")


if __name__ == "__main__":
    main()

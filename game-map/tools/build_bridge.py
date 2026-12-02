"""Build the LocationQuest footbridge and a skinned route pennant in Blender."""
import argparse
from math import pi, sin
from pathlib import Path
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--output-dir", required=True, type=Path)
options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
if bpy.data.filepath:
    raise RuntimeError("Start with --factory-startup and an unnamed scene.")
output = options.output_dir.resolve()
atlas = output / "atlas" / "footbridge.blend"
web = output / "public" / "assets" / "footbridge.glb"
if atlas.exists() or web.exists():
    raise FileExistsError("Choose a new output directory for the bridge build.")
atlas.parent.mkdir(parents=True, exist_ok=True)
web.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def material(name, rgb, metallic=0.0, roughness=0.65):
    item = bpy.data.materials.new(name)
    item.diffuse_color = (*rgb, 1.0)
    item.use_nodes = True
    shader = item.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1.0)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return item

metal = material("River patinated steel", (0.095, 0.33, 0.31), 0.65, 0.35)
joint = material("Fasteners and joints", (0.17, 0.21, 0.20), 0.8, 0.36)
concrete = material("Weathered concrete", (0.56, 0.53, 0.45), roughness=0.93)
deck = [material(f"Concrete deck {i}", (0.41+i*.027, 0.36+i*.028, 0.28+i*.026)) for i in range(4)]
cord = material("Bridge stainless steel", (0.38, 0.4, 0.39), 0.72, 0.42)
glass = material("Bridge lamp glass", (0.77, 0.57, 0.24), 0.0, 0.38)
flag_material = material("Ochre route cloth", (0.85, 0.52, 0.094), roughness=.83)

items = {}

def keep(object, name, mat):
    object.name = name
    object.data.materials.append(mat)
    items.setdefault(mat.name, []).append(object)
    return object

def box(name, xyz, size, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    ob = bpy.context.object
    ob.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        modifier = ob.modifiers.new("Soft edge", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return keep(ob, name, mat)

def beam(name, start, end, radius, mat, vertices=8):
    a, b = Vector(start), Vector(end)
    delta = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=delta.length, location=(a+b)/2)
    ob = bpy.context.object
    ob.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return keep(ob, name, mat)

def height(y):
    return .28 + 4.2 * max(0, min(1, (31-abs(y))/12))

for y in (-21.8, 21.8):
    for x in (-2.45, 2.45):
        box("Pier footing", (x, y, -.85), (2.9, 3.2, 1.2), concrete, .09)
        box("Pier taper", (x, y, 1.05), (1.3, 1.42, 3.8), concrete, .09)
        box("Pier cap", (x, y, 3.02), (2.1, 2.0, .45), concrete, .08)

for i in range(62):
    y = -30.5 + i
    slab = box("Deck segment", (0,y,height(y)-.16),(7.8,1.015,.42),deck[i%4], .018)
    slope=(height(y+.05)-height(y-.05))/.1
    slab.rotation_euler.x=slope
    if i%3==0:
        for x in (-3.20,3.20):
            box("Deck drainage insert",(x,y,height(y)+.067),(.32,.12,.025),joint)

for x in (-3.88,3.88):
    for y in range(-30,31,3):
        h=height(y)
        box("Rail plate",(x,y,h+.12),(.5,.55,.12),joint,.025)
        beam("Palisade",(x,y,h+.06),(x,y,h+1.68),.095,metal)
        for off in (-.15,.15):
            box("Anchor bolt",(x+off,y,h+.215),(.065,.08,.1),cord)
    for y in range(-30,30):
        for elevation, radius, mat in ((1.6,.104,metal),(.87,.037,cord),(.41,.04,cord),(-.30,.215,metal)):
            beam("Long rail",(x,y,height(y)+elevation),(x,y+1,height(y+1)+elevation),radius,mat)

for x in (-3.30,3.30):
    last=None
    for i in range(29):
        y=-20+i*40/28
        pose=(x,y,height(y)+1.0+7.8*(1-(y/20)**2))
        if last:
            beam("Steel arch",last,pose,.25,metal,12)
        if i%3==0:
            beam("Suspension rod",(x,y,height(y)+.10),pose,.058,cord)
        if i in (8,14,20) and x>0:
            beam("Arch cross brace",(-x,y,pose[2]),pose,.14,metal)
        last=pose

for x,y in ((-3.62,-14),(3.62,0),(-3.62,15)):
    h=height(y)
    beam("Bridge lamp mast",(x,y,h+.2),(x,y,h+3.8),.105,metal)
    beam("Lantern bracket",(x,y,h+3.72),(x*.82,y,h+3.72),.085,joint)
    box("Lantern housing",(x*.82,y,h+3.74),(.45,.6,.18),joint,.03)
    box("Lantern glass",(x*.82,y,h+3.63),(.34,.48,.085),glass,.015)

# Merge parts by material to preserve the authored silhouettes and limit draw calls.
for name, group in items.items():
    bpy.ops.object.select_all(action="DESELECT")
    for object in group:
        object.select_set(True)
    bpy.context.view_layer.objects.active = group[0]
    bpy.ops.object.join()
    bpy.context.object.name = name

x, y, h = 3.5, 20, height(20)
beam("Pennant mast", (x,y,h), (x,y,h+5), .052, metal)
verts = [(x - u*.49, y, h+4.8-v*.49) for u in range(7) for v in range(3)]
faces = [(i,i+3,i+4,i+1) for i in range(17) if i%3<2]
mesh = bpy.data.meshes.new("Pennant cloth")
mesh.from_pydata(verts, [], faces)
mesh.update()
object = bpy.data.objects.new("Route pennant", mesh)
bpy.context.collection.objects.link(object)
mesh.materials.append(flag_material)
armature = bpy.data.armatures.new("Wind joints")
rig = bpy.data.objects.new("Pennant rig", armature)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
root = armature.edit_bones.new("FlagRoot")
root.head, root.tail = (x,y,h+4.3), (x-1.47,y,h+4.3)
tip = armature.edit_bones.new("FlagTip")
tip.head, tip.tail = root.tail, (x-2.94,y,h+4.3)
tip.parent, tip.use_connect = root, True
bpy.ops.object.mode_set(mode="OBJECT")
for groupname, influence in (("FlagRoot", lambda u: max(0,min(1,1.4-u/4))),
                             ("FlagTip", lambda u: 1-max(0,min(1,1.4-u/4)))):
    group = object.vertex_groups.new(name=groupname)
    for u in range(7): group.add([u*3+v for v in range(3)],influence(u),"REPLACE")
deform = object.modifiers.new("Wind deformation","ARMATURE")
deform.object = rig
for bone_name, amount, offset in (("FlagRoot",.20,0),("FlagTip",.52,1)):
    pose=rig.pose.bones[bone_name]
    pose.rotation_mode="XYZ"
    for frame in range(1,73,6):
        pose.rotation_euler.z=amount*sin((frame-1)*2*pi/72+offset)
        pose.keyframe_insert(data_path="rotation_euler",frame=frame)
    pose.rotation_euler.z=amount*sin(offset)
    pose.keyframe_insert(data_path="rotation_euler",frame=73)
rig.animation_data.action.name="River breeze"
scene=bpy.context.scene
scene.frame_start,scene.frame_end=1,73
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(atlas))
bpy.ops.export_scene.gltf(filepath=str(web),
                          export_format="GLB",export_animations=True)

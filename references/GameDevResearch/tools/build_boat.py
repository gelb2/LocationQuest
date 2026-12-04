"""Own procedural pipeline fixture. Run in a fresh Blender background process."""
from pathlib import Path
import bpy
import math

root = Path(__file__).resolve().parents[1]
output = root / 'prototypes/harbor-scene/src/assets'
output.mkdir(parents=True, exist_ok=True)
(root / '.local').mkdir(exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, rgb, roughness=.65):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    return m

red = material('paint_oxide', (.35,.09,.055))
cream = material('paint_cream', (.8,.72,.5))
dark = material('roof', (.055,.16,.17))
glass = material('window', (.04,.15,.2), .2)
wood = material('wood', (.34,.22,.1))
rope = material('rail', (.72,.65,.4))

def cube(name, loc, scale, mat, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj=bpy.context.object; obj.name=name; obj.dimensions=scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        mod=obj.modifiers.new('edge_highlights','BEVEL');mod.width=bevel;mod.segments=1
        obj.modifiers.new('weighted_normals','WEIGHTED_NORMAL')
    return obj

# Blender Z-up, bow -Y; glTF export maps this to Three.js bow +Z.
outline=[(-.85,1.9),(.85,1.9),(1.08,.6),(.82,-1.5),(0,-2.65),(-.82,-1.5),(-1.08,.6)]
verts=[(x*.7,y*.9,.05) for x,y in outline]+[(x,y,.85) for x,y in outline]
n=len(outline);faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
mesh=bpy.data.meshes.new('hull');mesh.from_pydata(verts,[],faces);mesh.update()
obj=bpy.data.objects.new('hull',mesh);bpy.context.collection.objects.link(obj);obj.data.materials.append(red)
cube('deck',(0,0,.87),(1.78,3.45,.12),wood)
cube('wheelhouse',(0,.55,1.45),(1.4,1.45,1.05),cream)
cube('roof',(0,.55,2.03),(1.65,1.7,.16),dark)
cube('front_window',(0,-.185,1.66),(1.08,.035,.42),glass,.005)
for x in [-.71,.71]:
    cube('side_window',(x,.45,1.65),(.025,.85,.4),glass,.005)
    cube('side_rail',(x*1.35,-.45,1.14),(.065,2.05,.065),rope)
    for y in [-1.3,-.3,.55]:cube('rail_post',(x*1.35,y,1),(.06,.06,.35),rope)
cube('mast',(0,-.85,2.05),(.11,.11,2.55),wood)
cube('mast_cross',(0,-.85,3.05),(1.5,.09,.09),wood)
cube('chimney',(.4,.8,2.3),(.22,.24,.52),dark)
for x,y in [(-.4,-1.35),(.42,-1.25),(-.42,1.5)]:
    cube('crate',(x,y,1.08),(.43,.43,.32),cream)
for x in [-1.04,1.04]:
    for y in [-.3,.7]:
        bpy.ops.mesh.primitive_torus_add(major_radius=.19,minor_radius=.065,major_segments=12,minor_segments=6,location=(x,y,.65),rotation=(0,math.pi/2,0))
        bpy.context.object.name='fender';bpy.context.object.data.materials.append(dark)

bpy.ops.wm.save_as_mainfile(filepath=str(root/'.local/boat.blend'))
bpy.ops.export_scene.gltf(filepath=str(output/'boat.glb'),export_format='GLB',export_apply=True,export_animations=False)
print('EXPORTED', output/'boat.glb')

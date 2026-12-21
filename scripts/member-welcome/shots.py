"""Cinematic close-ups of the Platinum card for the welcome film (2026-12-21, owner: "cinematic shots dalo card ke").
Opens box.blend, holds the scene at its last state (card facing the camera) and adds three shots after it:
  A (frames 200-223, 1 s): a low raking glide across the card face, a glint running over the metal
  B (frames 224-247, 1 s): macro from the ruby ribbon up to the bird, focus pulled with it
  C (frames 248-267, ~0.8 s): swings round from the side and settles exactly into the hero frame, where the name is engraved
Usage: python3 shots.py OUT.blend [test]
"""
import bpy, math, sys
from mathutils import Vector, Matrix, Quaternion

OUT = sys.argv[-2] if sys.argv[-1] == 'test' else sys.argv[-1]
TEST = sys.argv[-1] == 'test'
bpy.ops.wm.open_mainfile(filepath='/home/user/box/box.blend')
sc = bpy.context.scene
sc.frame_set(150); bpy.context.view_layer.update()
card = bpy.data.objects['Card']; cam = bpy.data.objects['Cam']; tgt = bpy.data.objects['CamTarget']
CW, CH = 0.17, 0.17 * 860 / 1408
M = card.matrix_world.copy()
def W(x, y, z): return M @ Vector((x, y, z))
centre = W(0, 0, 0)

# a real edge: the card gets its thickness and a brushed platinum rim for the close-ups (face-on it doesn't show)
rim = bpy.data.materials.new('Card_Rim'); rim.use_nodes = True
b = rim.node_tree.nodes.get('Principled BSDF')
b.inputs['Base Color'].default_value = (0.78, 0.8, 0.84, 1); b.inputs['Metallic'].default_value = 1.0; b.inputs['Roughness'].default_value = 0.22
card.data.materials.append(rim)
# (2026-12-21: a solidified edge drew a square outline round the rounded card in the hero frame; the swing is only
#  24 degrees, so the card stays a plane, as in the main film)
if False:
  sol = card.modifiers.new('Thick', 'SOLIDIFY'); sol.thickness = 0.0016; sol.offset = -1; sol.material_offset_rim = 1; sol.use_rim = True
  bev = card.modifiers.new('Soft', 'BEVEL'); bev.width = 0.0004; bev.segments = 2; bev.limit_method = 'ANGLE'

def new_cam(name, lens, fstop):
    cd = bpy.data.cameras.new(name); cd.lens = lens; cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 36
    cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop
    o = bpy.data.objects.new(name, cd); sc.collection.objects.link(o)
    t = bpy.data.objects.new(name + '_T', None); sc.collection.objects.link(t)
    c = o.constraints.new('TRACK_TO'); c.target = t; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    cd.dof.focus_object = t
    return o, t
def key(o, f, loc):
    o.location = loc; o.keyframe_insert('location', frame=f)

# Shot A: raking glide, left to right, low over the face
ca, ta = new_cam('ShotA', 38, 1.6)
key(ca, 200, W(-0.115, -0.050, 0.050)); key(ca, 223, W(0.010, -0.060, 0.058))
key(ta, 200, W(-0.045, 0.004, 0)); key(ta, 223, W(0.040, -0.004, 0))
ld = bpy.data.lights.new('Glint', 'AREA'); ld.shape = 'RECTANGLE'; ld.size = 0.006; ld.size_y = 0.12; ld.color = (1.0, 0.9, 0.78)
gl = bpy.data.objects.new('Glint', ld); sc.collection.objects.link(gl)
gc = gl.constraints.new('TRACK_TO'); gc.target = ta; gc.track_axis = 'TRACK_NEGATIVE_Z'; gc.up_axis = 'UP_Y'
key(gl, 199, W(0.12, 0.07, 0.06)); key(gl, 200, W(0.12, 0.07, 0.06)); key(gl, 223, W(-0.02, 0.07, 0.06)); key(gl, 224, W(-0.02, 0.07, 0.06))
ld.energy = 0; ld.keyframe_insert('energy', frame=199)
ld.energy = 2.5; ld.keyframe_insert('energy', frame=200); ld.keyframe_insert('energy', frame=223)
ld.energy = 0; ld.keyframe_insert('energy', frame=224)

# Shot B: macro, ribbon up to the bird
cb, tb = new_cam('ShotB', 70, 2.0)
key(cb, 224, W(0.115, -0.075, 0.085)); key(cb, 247, W(0.090, -0.020, 0.075))
key(tb, 224, W(0.058, -0.032, 0)); key(tb, 247, W(0.046, 0.024, 0))

# Shot C: the main camera swings in from the right and lands exactly on the hero frame
end_cam = cam.location.copy(); end_tgt = tgt.location.copy()
rel = end_cam - centre
rot = Matrix.Rotation(math.radians(24), 3, 'Z') @ Matrix.Rotation(math.radians(-6), 3, Vector((1, 0, 0)))
start_cam = centre + (rot @ rel) * 0.72
key(cam, 247, end_cam); key(cam, 248, start_cam); key(cam, 267, end_cam)
key(tgt, 247, end_tgt); key(tgt, 248, centre); key(tgt, 267, end_tgt)

for o in (ca, ta, cb, tb, gl, cam, tgt):
    ad = o.animation_data
    if ad and ad.action:
        fcs = getattr(ad.action, 'fcurves', None) or [fc for layer in getattr(ad.action, 'layers', []) for strip in layer.strips for bag in strip.channelbags for fc in bag.fcurves]
        for fc in fcs:
            for kp in fc.keyframe_points:
                kp.interpolation = 'BEZIER'
for o in (gl,):
    pass
# hard cuts: constant between 247->248 and 223->224 for the light handled by duplicate keys; cameras switch by markers
for f, o in ((200, ca), (224, cb), (248, cam)):
    m = sc.timeline_markers.new(f'cut{f}', frame=f); m.camera = o
sc.frame_start, sc.frame_end = 200, 267
sc.cycles.samples = 28
sc.render.filepath = '/home/user/box/shots/s'
bpy.ops.wm.save_as_mainfile(filepath=OUT)
if TEST:
    sc.render.resolution_percentage = 35; sc.cycles.samples = 12
    for f in (200, 212, 223, 224, 236, 247, 248, 258, 267):
        sc.frame_set(f); sc.render.filepath = f'/home/user/box/shots/test_{f}.png'; bpy.ops.render.render(write_still=True)

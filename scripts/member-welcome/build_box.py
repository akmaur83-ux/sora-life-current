"""SORA Platinum welcome film: a navy leather box with champagne-gold trim on white marble; the lid opens on wine
satin and the Platinum card rises out to face the camera. bpy 5.3.  Usage:
  python3 build_box.py OUT.blend            build the scene
Writes card_rect.json (where the card ends on screen, as fractions of the frame) beside OUT.blend.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix, Quaternion
from bpy_extras.object_utils import world_to_camera_view

OUT = sys.argv[-1]
HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = '/home/user/fonts/'
BIRD = json.load(open(os.path.join(HERE, 'bird.json')))
FPS = 24
DUR = 6.0
RES = (720, 1280)
def F(t): return int(round(t * FPS)) + 1

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y = RES
sc.render.resolution_percentage = 100
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, F(DUR) - 1
sc.render.engine = 'CYCLES'
cy = sc.cycles
cy.device = 'CPU'
cy.samples = 48
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.03
cy.use_denoising = True
cy.max_bounces = 6
cy.glossy_bounces = 3
cy.transmission_bounces = 2
cy.volume_bounces = 0
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.sample_clamp_indirect = 4.0
sc.render.use_motion_blur = False
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.render.image_settings.file_format = 'PNG'

world = bpy.data.worlds.new('W'); sc.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.0004, 0.0005, 0.001, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0

# ---------------------------------------------------------------- materials
def pbsdf(m):
    return m.node_tree.nodes['Principled BSDF']

def mat(name, base, metal=0.0, rough=0.4, coat=0.0, coat_rough=0.05, spec=0.5, aniso=0.0, sheen=0.0, sheen_tint=None, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = pbsdf(m)
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Anisotropic'].default_value = aniso
    b.inputs['Sheen Weight'].default_value = sheen
    if sheen_tint: b.inputs['Sheen Tint'].default_value = (*sheen_tint, 1)
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = emit_str
    return m

def leather(name, base):
    m = mat(name, base, rough=0.42, coat=0.25, coat_rough=0.25)
    nt = m.node_tree; b = pbsdf(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 420.0
    noi = nt.nodes.new('ShaderNodeTexNoise'); noi.inputs['Scale'].default_value = 60.0; noi.inputs['Detail'].default_value = 8.0
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector']); nt.links.new(tc.outputs['Object'], noi.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMath'); mix.operation = 'ADD'
    nt.links.new(vor.outputs['Distance'], mix.inputs[0]); nt.links.new(noi.outputs['Fac'], mix.inputs[1])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.0006
    nt.links.new(mix.outputs['Value'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    # slight tonal variation so it reads as hide, not plastic
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (base[0] * 0.7, base[1] * 0.7, base[2] * 0.75, 1)
    ramp.color_ramp.elements[1].color = (base[0] * 1.25, base[1] * 1.2, base[2] * 1.2, 1)
    nt.links.new(noi.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m

def marble(name):
    m = mat(name, (0.82, 0.81, 0.79), rough=0.22, coat=0.6, coat_rough=0.08)
    nt = m.node_tree; b = pbsdf(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 2.2
    noise.inputs['Detail'].default_value = 12.0; noise.inputs['Distortion'].default_value = 1.4
    wave = nt.nodes.new('ShaderNodeTexWave'); wave.inputs['Scale'].default_value = 1.3
    wave.inputs['Distortion'].default_value = 10.0; wave.inputs['Detail'].default_value = 7.0
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector']); nt.links.new(noise.outputs['Color'], wave.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB'); cr = ramp.color_ramp
    cr.elements[0].position = 0.0; cr.elements[0].color = (0.16, 0.16, 0.17, 1)
    cr.elements[1].position = 0.06; cr.elements[1].color = (0.50, 0.49, 0.47, 1)
    e = cr.elements.new(0.025); e.color = (0.55, 0.55, 0.56, 1)
    nt.links.new(wave.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m

NAVY = (0.0045, 0.0085, 0.030)
M_LEATHER = leather('Navy_Leather', NAVY)
M_LEATHER_IN = leather('Navy_Leather_Inside', (0.005, 0.009, 0.033))
M_GOLD = mat('Champagne_Gold', (0.93, 0.72, 0.45), metal=1.0, rough=0.2)
M_GOLD_TEXT = mat('Gold_Foil', (0.95, 0.74, 0.46), metal=1.0, rough=0.28)
M_SATIN = mat('Wine_Satin', (0.085, 0.0015, 0.012), rough=0.22, aniso=0.8, sheen=0.8, sheen_tint=(0.95, 0.3, 0.42), coat=0.25, coat_rough=0.12)
M_MARBLE = marble('White_Marble')
M_GLOW = mat('Bokeh', (1, 0.7, 0.4), emit=(1.0, 0.62, 0.3), emit_str=18.0)

def card_material():
    m = bpy.data.materials.new('Platinum_Card'); m.use_nodes = True
    nt = m.node_tree; b = pbsdf(m)
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(os.path.join(HERE, 'lux-platinum.png'))
    tex.interpolation = 'Cubic'
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = 0.25; b.inputs['Coat Weight'].default_value = 0.6; b.inputs['Coat Roughness'].default_value = 0.04
    b.inputs['Metallic'].default_value = 0.35
    return m
M_CARD = card_material()

# ---------------------------------------------------------------- geometry helpers
def cube(name, size, loc, m, bevel=0.0, parent=None, segs=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m)
    if bevel:
        bv = o.modifiers.new('bevel', 'BEVEL'); bv.width = bevel; bv.segments = segs; bv.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    if parent:
        o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o

def frame_strips(prefix, x0, x1, y0, y1, z, w, h, m, parent=None):
    """A thin rectangular gold rim: four strips along the edges of a rectangle, at height z."""
    cx, cyy = (x0 + x1) / 2, (y0 + y1) / 2
    L, D = x1 - x0, y1 - y0
    out = [cube(prefix + '_F', (L + w, w, h), (cx, y0, z), m, 0.0006, parent),
           cube(prefix + '_B', (L + w, w, h), (cx, y1, z), m, 0.0006, parent),
           cube(prefix + '_L', (w, D, h), (x0, cyy, z), m, 0.0006, parent),
           cube(prefix + '_R', (w, D, h), (x1, cyy, z), m, 0.0006, parent)]
    return out

def text(name, body, fontfile, size, loc, rot, m, parent=None, extrude=0.00025, spacing=1.0):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body
    cu.font = bpy.data.fonts.load(FONTS + fontfile)
    cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = extrude
    cu.space_character = spacing
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o

def bird(name, height, loc, rot, m, parent=None):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = 0.0003
    for poly in BIRD['bird']:
        sp = cu.splines.new('POLY'); sp.points.add(len(poly) - 1)
        for i, (x, y) in enumerate(poly):
            sp.points[i].co = (x * height, y * height, 0, 1)
        sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; o.data.materials.append(m)
    if parent: o.parent = parent
    return o

# ---------------------------------------------------------------- the table
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0.6, 0))
tbl = bpy.context.object; tbl.name = 'Marble'; tbl.data.materials.append(M_MARBLE)

# ---------------------------------------------------------------- the box
W, D, H, T = 0.30, 0.20, 0.062, 0.008   # outer width, depth, height, wall thickness
y0, y1 = -D / 2, D / 2
cube('Box_Bottom', (W, D, 0.006), (0, 0, 0.003), M_LEATHER, 0.002)
cube('Box_Front', (W, T, H), (0, y0 + T / 2, H / 2), M_LEATHER, 0.0025)
cube('Box_Back', (W, T, H), (0, y1 - T / 2, H / 2), M_LEATHER, 0.0025)
cube('Box_Left', (T, D - 2 * T, H), (-W / 2 + T / 2, 0, H / 2), M_LEATHER, 0.0025)
cube('Box_Right', (T, D - 2 * T, H), (W / 2 - T / 2, 0, H / 2), M_LEATHER, 0.0025)
cube('Box_Inner_Floor', (W - 2 * T, D - 2 * T, 0.016), (0, 0, 0.014), M_LEATHER_IN)
# the gold rim along the top of the walls, a gold line round the base, and the clasp plate on the front
frame_strips('Rim', -W / 2 + 0.0015, W / 2 - 0.0015, y0 + 0.0015, y1 - 0.0015, H - 0.0006, 0.0034, 0.0016, M_GOLD)
cube('Base_Line', (W + 0.0012, 0.0012, 0.0016), (0, y0 - 0.0002, 0.012), M_GOLD, 0.0003)
clasp = cube('Clasp', (0.05, 0.0035, 0.011), (0, y0 - 0.0014, H - 0.0075), M_GOLD, 0.0012)

# the wine satin: a fine plane, folded by two displacements, smoothed
bpy.ops.mesh.primitive_grid_add(x_subdivisions=300, y_subdivisions=200, size=1, location=(0, 0, 0.0405))
satin = bpy.context.object; satin.name = 'Satin'
satin.scale = (W - 2 * T + 0.01, D - 2 * T + 0.01, 1); bpy.ops.object.transform_apply(scale=True)
satin.data.materials.append(M_SATIN)
import math as _m
CARD_W, CARD_H, CARD_Z = 0.17, 0.17 * 860 / 1408, 0.044
SW, SD = W - 2 * T + 0.01, D - 2 * T + 0.01
for v in satin.data.vertices:
    x, y = v.co.x, v.co.y
    # long soft waves, crossed by sharper creases, warped so nothing repeats
    wx = x + 0.012 * _m.sin(2 * _m.pi * y / 0.13 + 0.7)
    wy = y + 0.010 * _m.sin(2 * _m.pi * x / 0.17 + 1.9)
    a = 0.0055 * _m.sin(2 * _m.pi * (wx * 0.86 + wy * 0.5) / 0.085)
    b = 0.0040 * _m.sin(2 * _m.pi * (wx * -0.4 + wy * 0.92) / 0.06 + 1.1)
    crease = 0.0085 * (1 - abs(_m.sin(2 * _m.pi * (wx * 0.95 - wy * 0.3) / 0.11 + 0.4))) ** 2
    # tucked up against the walls
    ex = max(0.0, abs(x) - (SW / 2 - 0.022)) / 0.022
    ey = max(0.0, abs(y) - (SD / 2 - 0.022)) / 0.022
    edge = 0.007 * min(1.0, max(ex, ey)) ** 2
    folds = 0.0355 + 0.8 * (a + b + crease) + edge
    # the card's bed: a flat hollow under the card, a soft roll of satin over its edges, pleats pulled towards it
    cxx, cyy, hx, hy, zc = 0.0, -0.004, CARD_W / 2, CARD_H / 2, CARD_Z
    sd = max(abs(x - cxx) - hx, abs(y - cyy) - hy)
    def sstep(e0, e1, t):
        k = min(1.0, max(0.0, (t - e0) / (e1 - e0))); return k * k * (3 - 2 * k)
    w = sstep(-0.004, 0.024, sd)
    roll = 0.0056 * _m.exp(-((sd - 0.0018) / 0.0042) ** 2)
    ang = _m.atan2(y - cyy, x - cxx)
    pleat = 0.0018 * _m.sin(ang * 16 + sd / 0.006) * sstep(0.003, 0.02, sd) * (1 - sstep(0.05, 0.1, sd))
    fine = 0.0007 * _m.sin(2 * _m.pi * (wx * 0.3 + wy * 0.95) / 0.016) * _m.sin(2 * _m.pi * (wx * 0.9 - wy * 0.2) / 0.027)
    v.co.z = (1 - w) * (zc - 0.0012) + w * (folds + fine) + roll + pleat
ss = satin.modifiers.new('smooth', 'SUBSURF'); ss.levels = 1; ss.render_levels = 1
for p in satin.data.polygons: p.use_smooth = True

# ---------------------------------------------------------------- the lid (origin on the hinge)
lid = bpy.data.objects.new('Lid', None); sc.collection.objects.link(lid)
lid.location = (0, y1, H)
LT = 0.013
lid_body = cube('Lid_Body', (W + 0.003, D + 0.003, LT), (0, -D / 2, LT / 2), M_LEATHER, 0.003)
lid_body.parent = lid
for o in frame_strips('LidRim', -W / 2 - 0.0005, W / 2 + 0.0005, -D - 0.0005, 0.0005, LT - 0.0007, 0.0034, 0.0018, M_GOLD):
    o.parent = lid
lc = cube('Lid_Clasp', (0.05, 0.0036, 0.008), (0, -D - 0.0018, LT / 2), M_GOLD, 0.0012); lc.parent = lid
# outside of the lid: the bird and the name, in gold foil
bird('Lid_Bird', 0.040, (0, -D / 2 + 0.028, LT + 0.0002), (0, 0, 0), M_GOLD_TEXT, lid)
text('Lid_Name', 'SORA LIFESTYLE', 'Cinzel[wght].ttf', 0.016, (0, -D / 2 - 0.016, LT + 0.0002), (0, 0, 0), M_GOLD_TEXT, lid, spacing=1.15)
# inside of the lid (faces down when closed, faces the camera when open)
IN_Z = -0.0002
bird('In_Bird', 0.044, (0, -D / 2 - 0.036, IN_Z), (math.pi, 0, 0), M_GOLD_TEXT, lid)
text('In_Name', 'SORA LIFESTYLE', 'Cinzel[wght].ttf', 0.021, (0, -D / 2 - 0.004, IN_Z), (math.pi, 0, 0), M_GOLD_TEXT, lid, spacing=1.15)
text('In_Line', 'PLATINUM MEMBERSHIP', 'Cinzel[wght].ttf', 0.0085, (0, -D / 2 + 0.017, IN_Z), (math.pi, 0, 0), M_GOLD_TEXT, lid, spacing=1.6)
dv = cube('In_Divider', (0.07, 0.0006, 0.0004), (0, -D / 2 + 0.03, IN_Z), M_GOLD_TEXT); dv.parent = lid
dm = cube('In_Diamond', (0.0035, 0.0035, 0.0006), (0, -D / 2 + 0.03, IN_Z), M_GOLD_TEXT); dm.rotation_euler = (0, 0, math.radians(45)); dm.parent = lid
for o in frame_strips('InRim', -W / 2 + 0.012, W / 2 - 0.012, -D + 0.012, -0.012, IN_Z - 0.0003, 0.0012, 0.0006, M_GOLD):
    o.parent = lid

def key_rot_x(o, t, deg):
    o.rotation_euler = (math.radians(deg), 0, 0); o.keyframe_insert('rotation_euler', frame=F(t))
key_rot_x(lid, 0.0, 0); key_rot_x(lid, 1.0, 0); key_rot_x(lid, 1.15, -3)
key_rot_x(lid, 2.45, -108); key_rot_x(lid, 2.7, -104)

# ---------------------------------------------------------------- camera, focus, light
cam_data = bpy.data.cameras.new('Cam'); cam_data.lens = 42; cam_data.sensor_fit = 'VERTICAL'; cam_data.sensor_height = 36
cam_data.dof.use_dof = True; cam_data.dof.aperture_fstop = 3.2
cam = bpy.data.objects.new('Cam', cam_data); sc.collection.objects.link(cam); sc.camera = cam
target = bpy.data.objects.new('CamTarget', None); sc.collection.objects.link(target)
target.location = (0, 0.03, 0.06)
tc = cam.constraints.new('TRACK_TO'); tc.target = target; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
CAM_START, CAM_END = (0.0, -0.78, 0.56), (0.0, -0.60, 0.44)
cam.location = CAM_START; cam.keyframe_insert('location', frame=F(0))
cam.location = CAM_END; cam.keyframe_insert('location', frame=F(3.2))
focus = bpy.data.objects.new('Focus', None); sc.collection.objects.link(focus)
cam_data.dof.focus_object = focus

def area(name, loc, size, energy, color, rot_target=(0, 0, 0.04)):
    ld = bpy.data.lights.new(name, 'AREA'); ld.size = size; ld.energy = energy; ld.color = color
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
    t = o.constraints.new('TRACK_TO'); e = bpy.data.objects.new(name + '_T', None); sc.collection.objects.link(e); e.location = rot_target
    t.target = e; t.track_axis = 'TRACK_NEGATIVE_Z'; t.up_axis = 'UP_Y'
    return o
def spot(name, loc, energy, color, size_deg, blend=0.7, radius=0.12, aim=(0, 0, 0.05)):
    ld = bpy.data.lights.new(name, 'SPOT'); ld.energy = energy; ld.color = color; ld.spot_size = math.radians(size_deg)
    ld.spot_blend = blend; ld.shadow_soft_size = radius
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
    t = o.constraints.new('TRACK_TO'); e = bpy.data.objects.new(name + '_T', None); sc.collection.objects.link(e); e.location = aim
    t.target = e; t.track_axis = 'TRACK_NEGATIVE_Z'; t.up_axis = 'UP_Y'
    return o
spot('Key', (-0.45, -0.42, 0.95), 48, (1.0, 0.85, 0.68), 21, 0.95, 0.2, aim=(0, 0.02, 0.04))
spot('Rim', (0.25, 0.75, 0.6), 45, (1.0, 0.75, 0.5), 30, 0.6, 0.1)
spot('Top', (0.0, 0.25, 0.9), 5, (0.95, 0.9, 0.85), 26, 0.9, 0.25, aim=(0, 0.02, 0.1))
area('Fill', (0.6, -0.5, 0.3), 0.6, 2.5, (0.7, 0.8, 1.0))
sweep = area('Sweep', (-0.6, -0.2, 0.25), 0.12, 0, (1.0, 0.85, 0.65))
sweep.data.energy = 0; sweep.data.keyframe_insert('energy', frame=F(0.2))
sweep.data.energy = 10; sweep.location = (-0.5, -0.25, 0.22); sweep.keyframe_insert('location', frame=F(0.2)); sweep.data.keyframe_insert('energy', frame=F(0.6))
sweep.location = (0.55, -0.25, 0.22); sweep.keyframe_insert('location', frame=F(1.8))
sweep.data.energy = 0; sweep.data.keyframe_insert('energy', frame=F(2.2))
# a soft glow out of the box when it opens
glow_ld = bpy.data.lights.new('BoxGlow', 'POINT'); glow_ld.color = (1.0, 0.6, 0.62); glow_ld.shadow_soft_size = 0.2
glow = bpy.data.objects.new('BoxGlow', glow_ld); sc.collection.objects.link(glow); glow.location = (0, 0.06, 0.16)
glow_ld.energy = 0; glow_ld.keyframe_insert('energy', frame=F(1.4))
glow_ld.energy = 2.2; glow_ld.keyframe_insert('energy', frame=F(2.6))
glow_ld.energy = 1.2; glow_ld.keyframe_insert('energy', frame=F(5.0))
# warm lights far behind, out of focus: the room
import random
random.seed(7)
for i in range(14):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=random.uniform(0.006, 0.014), location=(random.uniform(-1.4, 1.4), random.uniform(1.8, 3.2), random.uniform(0.25, 1.3)))
    s = bpy.context.object; s.data.materials.append(M_GLOW); s.name = f'Bokeh{i}'

# ---------------------------------------------------------------- the card
CW, CH = 0.17, 0.17 * 860 / 1408
bpy.ops.mesh.primitive_plane_add(size=1)
card = bpy.context.object; card.name = 'Card'; card.scale = (CW, CH, 1); bpy.ops.object.transform_apply(scale=True)
card.data.materials.append(M_CARD)
card.rotation_mode = 'QUATERNION'

# where the card ends: centred across the frame, centre 27% down from the top, 78% of the frame wide, facing the camera
sc.frame_set(F(3.2))
bpy.context.view_layer.update()
cmw = cam.matrix_world.copy()
vfov = 2 * math.atan(cam_data.sensor_height / 2 / cam_data.lens)
hfov = 2 * math.atan(math.tan(vfov / 2) * RES[0] / RES[1])
FRAC_W, CY = 0.78, 0.27
dist = CW / (FRAC_W * 2 * math.tan(hfov / 2))
frame_h = 2 * dist * math.tan(vfov / 2)
local = Vector((0, (0.5 - CY) * frame_h, -dist))
end_loc = cmw @ local
end_rot = cmw.to_quaternion()

start_loc = Vector((0.0, -0.004, CARD_Z))
start_rot = Quaternion((1, 0, 0), math.radians(0)) @ Quaternion((0, 0, 1), math.radians(-2))
lift_loc = Vector((0.0, -0.02, 0.10))
lift_rot = start_rot.slerp(end_rot, 0.25)
mid_loc = start_loc.lerp(end_loc, 0.7) + Vector((0, 0, 0.03))
mid_rot = start_rot.slerp(end_rot, 0.75)

def key_card(t, loc, rot):
    card.location = loc; card.rotation_quaternion = rot
    card.keyframe_insert('location', frame=F(t)); card.keyframe_insert('rotation_quaternion', frame=F(t))
key_card(0.0, start_loc, start_rot)
key_card(3.0, start_loc, start_rot)
key_card(3.6, lift_loc, lift_rot)
key_card(4.4, mid_loc, mid_rot)
key_card(5.0, end_loc, end_rot)
key_card(DUR, end_loc, end_rot)

# focus: on the box, then follows the card
focus.location = (0, 0.0, 0.05); focus.keyframe_insert('location', frame=F(0))
focus.location = (0, 0.0, 0.05); focus.keyframe_insert('location', frame=F(3.0))
focus.location = end_loc; focus.keyframe_insert('location', frame=F(4.8))

for ob in bpy.data.objects:
    if ob.animation_data and ob.animation_data.action:
        for fc in ob.animation_data.action.fcurves if hasattr(ob.animation_data.action, 'fcurves') else []:
            for kp in fc.keyframe_points:
                kp.interpolation = 'BEZIER'; kp.easing = 'AUTO'

# ---------------------------------------------------------------- where the card lands on screen
sc.frame_set(F(5.0)); bpy.context.view_layer.update()
pts = [card.matrix_world @ Vector((sx * CW / 2, sy * CH / 2, 0)) for sx in (-1, 1) for sy in (-1, 1)]
ndc = [world_to_camera_view(sc, cam, p) for p in pts]
xs = [v.x for v in ndc]; ys = [1 - v.y for v in ndc]
rect = {'left': min(xs), 'right': max(xs), 'top': min(ys), 'bottom': max(ys)}
json.dump(rect, open(os.path.join(os.path.dirname(os.path.abspath(OUT)), 'card_rect.json'), 'w'), indent=1)
print('CARD RECT', rect)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))

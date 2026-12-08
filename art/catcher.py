import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


layout = json.loads(sys.argv[sys.argv.index('--') + 1])
arm = layout['arm']
x, z = layout['field']['x'], layout['field']['z']
root_path = Path.cwd()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 0.1


def material(name, rgba, metal=0, rough=0.35, emission=0):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.diffuse_color = rgba
    surface = mat.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = rgba
    surface.inputs['Metallic'].default_value = metal
    surface.inputs['Roughness'].default_value = rough
    surface.inputs['Alpha'].default_value = rgba[3]
    if emission:
        surface.inputs['Emission Color'].default_value = rgba
        surface.inputs['Emission Strength'].default_value = emission
    return mat


enamel = material('Warm white powder coat', (0.78, 0.81, 0.82, 1), 0.14, 0.31)
graphite = material('Graphite trim', (0.029, 0.049, 0.06, 1), 0.15)
satin = material('Brushed stainless steel', (0.53, 0.63, 0.67, 1), 0.84, 0.28)
chrome = material('Polished tip steel', (0.66, 0.74, 0.79, 1), 0.92, 0.19)
rubber = material('Rubber and tray liner', (0.023, 0.032, 0.039, 1), 0, 0.77)
glass = material('Cabinet safety glass', (0.67, 0.84, 0.90, 0.075), 0, 0.09)
acrylic = material('Clear moulded arm', (0.58, 0.83, 0.87, 0.68), 0.1, 0.23)
led = material('Cool cyan indicator', (0.12, 0.84, 0.91, 1), 0, 0.32, 2.0)
white_led = material('White LED diffuser', (0.88, 0.96, 1, 1), 0, 0.28, 2.0)
mint = material('Mint enamel insert', (0.065, 0.32, 0.35, 1), 0.16)
amber = material('Amber indicator', (1, 0.46, 0.13, 1), 0, 0.34, 0.6)
silicone = material('Silicone sleeve material sample', (0.34, 0.62, 0.52, 1), 0, 0.74)


def xyz(point):
    return Vector((point[0], -point[2], point[1]))


def group(name, point=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz(point)
    obj.empty_display_size = 0.1
    return obj


def finish(obj, name, parent, mat, bevel=0):
    obj.name = name
    obj.parent = parent
    obj.data.materials.append(mat)
    if bevel:
        rounding = obj.modifiers.new('Machined edge radius', 'BEVEL')
        rounding.width = bevel
        rounding.segments = 3
        normals = obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
        normals.keep_sharp = True
    return obj


def block(name, dims, point, mat, parent, edge=0.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(point))
    obj = bpy.context.object
    obj.dimensions = (dims[0], dims[2], dims[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, parent, mat, edge)


def rod(name, a, b, radius, mat, parent, vertices=24):
    aa, bb = xyz(a), xyz(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=(bb - aa).length, location=(aa + bb) / 2)
    obj = bpy.context.object
    obj.rotation_euler = (bb - aa).to_track_quat('Z', 'Y').to_euler()
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return finish(obj, name, parent, mat)


def diagonal_plate(name, a, b, width, depth, mat, parent, edge):
    dx, dy = b[0] - a[0], b[1] - a[1]
    obj = block(name, (width, math.hypot(dx, dy), depth), ((a[0]+b[0])/2, (a[1]+b[1])/2, 0), mat, parent, edge)
    obj.rotation_euler.y = -math.atan2(-dx, dy)
    return obj


def moulded_arm(pts, parent):
    shoulder, elbow, wrist = [Vector(p) for p in pts]
    entry = elbow.lerp(shoulder, 0.14)
    exit_point = elbow.lerp(wrist, 0.10)
    curve = [shoulder]
    for i in range(7):
        t = i / 6
        curve.append((1-t)**2 * entry + 2*(1-t)*t * elbow + t*t * exit_point)
    curve.append(wrist)
    vertices, faces = [], []
    thickness = arm['hw']
    for i, point in enumerate(curve):
        tangent = (curve[min(i+1, len(curve)-1)] - curve[max(0, i-1)]).normalized()
        normal = Vector((-tangent.y, tangent.x))
        taper = i / (len(curve) - 1)
        depth = (1-taper) * arm['dz'][0] + taper * arm['dz'][1]
        for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
            edge = point + a * thickness * normal
            vertices.append(xyz((edge.x, edge.y, b * depth)))
    faces.append((3, 2, 1, 0))
    for start in range(0, len(vertices)-4, 4):
        faces.extend((start+k, start+(k+1)%4, start+4+(k+1)%4, start+4+k) for k in range(4))
    faces.append(tuple(range(len(vertices)-4, len(vertices))))
    mesh = bpy.data.meshes.new('Rounded polycarbonate arm mesh')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('Rounded polycarbonate arm', mesh)
    scene.collection.objects.link(obj)
    return finish(obj, 'Rounded polycarbonate arm', parent, acrylic, 0.028)


cabinet = group('Cabinet')
front, back = z + 0.24, z + 0.24 - 10.45
bottom, roof = -7.76, 12.20
depth, middle = front - back, (front + back) / 2
block('Cabinet plinth', (8.65, 0.45, depth), (0, bottom + 0.44, middle), graphite, cabinet, 0.09)
block('Formed steel roof', (8.65, 0.37, depth), (0, roof - 0.185, middle), enamel, cabinet, 0.1)
block('Rear equipment panel', (8.40, 18.8, 0.22), (0, 2.25, back + 0.14), enamel, cabinet)
block('Rear display surface', (8.15, 10.12, 0.17), (0, 5.13, -z - 0.26), enamel, cabinet, 0.055)
block('Upper fascia housing', (8.52, 1.05, 0.52), (0, 11.52, front - 0.16), graphite, cabinet, 0.1)
block('Top cyan diffuser', (7.98, 0.055, 0.055), (0, 11.13, front + 0.11), led, cabinet, 0.014)
block('Under-deck trim', (8.54, 0.32, 0.42), (0, -0.72, front - 0.13), graphite, cabinet, 0.045)
block('Sloped fascia', (8.44, 0.52, 0.91), (0, -0.49, front - 0.18), enamel, cabinet, 0.055)

for side in (-1, 1):
    px = side * 4.19
    for pz in (front - 0.035, back + 0.15):
        block('Powder-coated upright', (0.21, 11.65, 0.20), (px, 5.79, pz), enamel, cabinet, 0.028)
        rod('Levelling foot', (side * 3.87, bottom, pz), (side * 3.87, bottom + 0.26, pz), 0.19, rubber, cabinet)
    block('Side upper sill', (0.20, 0.18, depth - 0.29), (px, 11.83, middle), enamel, cabinet)
    block('Side lower sill', (0.24, 0.23, depth - 0.26), (px, -0.59, middle), graphite, cabinet)
    block('Side under-deck panel', (0.16, 6.51, depth - 0.26), (px, -3.91, middle), enamel, cabinet, 0.05)
    block('Side glazing', (0.055, 11.16, depth - 0.31), (px + side * 0.07, 5.64, middle), glass, cabinet, 0)
    block('Door seal', (0.042, 11.15, 0.056), (side * 4.055, 5.65, front + 0.015), graphite, cabinet, 0.006)
    block('Cabinet linear interior light', (0.074, 10.35, 0.075), (side * 3.95, 5.57, -z - 0.15), white_led, cabinet)
    block('Front aperture stile', (1.40, 6.25, 0.45), (side * 3.57, -3.94, front - 0.07), enamel, cabinet, 0.075)
    block('Pickup opening liner', (0.11, 2.42, 0.861), (side * 2.87, -4.54, front - 0.49), rubber, cabinet)
    block('Exterior handle', (0.12, 0.58, 0.09), (side * 3.89, 1.25, front + 0.12), satin, cabinet, 0.036)
    for v in (1.0, 1.5):
        rod('Door handle screw', (side * 3.89, v, front + 0.13), (side * 3.89, v, front + 0.18), 0.027, chrome, cabinet)

block('Front glazing', (8.11, 11.18, 0.055), (0, 5.63, front), glass, cabinet, 0)
block('Pickup aperture lintel', (5.73, 2.46, 0.43), (0, -2.05, front - 0.06), enamel, cabinet, 0.07)
block('Pickup aperture sill', (5.75, 1.39, 0.47), (0, -6.44, front - 0.06), enamel, cabinet, 0.07)
block('Pickup opening roof', (5.74, 0.16, 0.82), (0, -3.35, front - 0.50), rubber, cabinet)
block('Pickup tray', (5.72, 0.18, 1.08), (0, -5.72, front - 0.43), rubber, cabinet)
block('Pickup lip', (5.69, 0.10, 0.14), (0, -5.60, front + 0.16), satin, cabinet, 0.032)
block('Pickup status lamp', (0.67, 0.060, 0.062), (0, -3.17, front + 0.165), led, cabinet)
block('Control display bezel', (2.86, 0.15, 0.62), (0, -0.18, front - 0.04), graphite, cabinet, 0.06)
block('Control display face', (2.57, 0.018, 0.42), (0, -0.097, front - 0.04), mint, cabinet, 0.008)
for xx in (-1.88, 1.88, 2.48):
    rod('Operator button ring', (xx, -0.24, front - 0.04), (xx, -0.11, front - 0.04), 0.19, graphite, cabinet)
    rod('Operator button cap', (xx, -0.11, front - 0.04), (xx, -0.06, front - 0.04), 0.151, led if xx < 2 else amber, cabinet)

rail_y = 11.0
for pz in (-z + 0.2, z - 0.2):
    block('Fixed X rail bracket', (8.34, 0.16, 0.16), (0, rail_y + 0.12, pz), graphite, cabinet)
    rod('Fixed X linear rail', (-x, rail_y, pz), (x, rail_y, pz), 0.062, satin, cabinet)
gantry = group('Gantry')
block('Gantry extrusion', (0.32, 0.18, 2*z - 0.30), (0, 0, 0), satin, gantry, 0.03)
block('Gantry cable channel', (0.16, 0.10, 2*z - 0.57), (0, 0.135, 0), graphite, gantry)
for pz in (-z + 0.23, z - 0.23):
    block('Gantry end carriage', (0.57, 0.17, 0.40), (0, 0.055, pz), graphite, gantry)
trolley = group('Trolley')
block('Trolley stamped housing', (0.97, 0.32, 0.78), (0, 0, 0), enamel, trolley, 0.09)
block('Trolley lower collar', (0.65, 0.14, 0.62), (0, -0.18, 0), graphite, trolley, 0.055)
for v in (-0.26, -0.13, 0, 0.13, 0.26):
    block('Trolley vent', (0.072, 0.035, 0.018), (v, 0.025, 0.387), graphite, trolley, 0.005)

head = group('Head')
block('Head rear cover', (1.18, 0.70, 0.60), (0, 0.065, -0.10), graphite, head, 0.19)
block('Clear perimeter shell', (1.26, 0.71, 0.66), (0, 0.065, 0.075), acrylic, head, 0.20)
block('White moulded front cover', (1.09, 0.58, 0.24), (0, 0.075, 0.35), enamel, head, 0.115)
block('Front identifier plate', (0.54, 0.135, 0.021), (0, 0.075, 0.476), graphite, head, 0.036)
for xx, mat in [(-0.16, amber), (0, led), (0.16, led)]:
    rod('Head indicator', (xx, 0.076, 0.485), (xx, 0.076, 0.501), 0.037, mat, head)
rod('Suspension flange', (0, 0.35, 0), (0, 0.50, 0), 0.18, satin, head)
for side in (-1, 1):
    p = side * arm['px'], arm['py'], 0
    rod('Hinge housing', (p[0], p[1], -0.25), (p[0], p[1], 0.25), 0.17, graphite, head)
    rod('Hinge cover fastener', (p[0], p[1], 0.24), (p[0], p[1], 0.28), 0.058, chrome, head)

for side, name in [(1, 'RightArm'), (-1, 'LeftArm')]:
    part = group(name)
    pts = [(side * u, v) for u, v in arm['pts']]
    moulded_arm(pts[:3], part)
    diagonal_plate(name + 'Tip', pts[2], pts[3], 0.06, layout['tipWidth'], chrome, part, 0.008)
    for index, a in enumerate(pts[:3]):
        rad = 0.048 if index == 2 else 0.084
        dz = arm['dz'][min(index, 1)]
        rod('Pivot pin' if index < 2 else 'Tip screw', (a[0], a[1], -dz - 0.014), (a[0], a[1], dz + 0.014), rad, satin, part)
    group(name + 'TipContact', (*pts[-1], 0), part)

clamp = group('RailClamp')
block('Rail clamp bracket', (0.15, 0.30, 0.34), (0, -0.05, 0), graphite, clamp, 0.035)
block('Rail clamp foot', (0.22, 0.075, 0.40), (0, -0.22, 0), satin, clamp, 0.017)
radius = layout['barRadius']
rod('Rail end collar', (-0.09, 0, 0), (0.09, 0, 0), radius + 0.035, satin, clamp)
rod('Clamp lever', (0, -0.08, 0.14), (0, 0.075, 0.22), 0.032, graphite, clamp, 12)

asset_names = ('Cabinet', 'Gantry', 'Trolley', 'Head', 'RightArm', 'LeftArm', 'RailClamp')
bpy.ops.object.select_all(action='DESELECT')
for name in asset_names:
    obj = bpy.data.objects[name]
    obj.select_set(True)
    for child in obj.children_recursive:
        child.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(root_path / 'src/assets/catcher.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
)

# Place the exported parts for an editable assembly view in Blender.
gantry.location = xyz((-2.9, rail_y - 0.12, 0))
trolley.location = xyz((-2.9, rail_y - 0.30, 2.1))
head.location = xyz((-2.9, 4.5, 2.1))
for side, name in [(1, 'RightArm'), (-1, 'LeftArm')]:
    part = bpy.data.objects[name]
    part.location = xyz((-2.9 + side*arm['px'], 4.5 + arm['py'], 2.1))
    part.rotation_euler.y = -side * math.radians(19)
assembly = group('Assembly reference')
rod('Telescoping column', (-2.9, 5, 2.1), (-2.9, rail_y - 0.45, 2.1), 0.10, satin, assembly)
def installed_clamps(y, pz):
    for xx in (-x, x):
        copy = group('Installed rail clamp', (xx, y, pz), assembly)
        for piece in clamp.children:
            duplicate = piece.copy()
            copy.users_collection[0].objects.link(duplicate)
            duplicate.parent = copy


half_span = layout['bridge']['halfSpan']
sleeve_end = layout['sleeveEnd']
for pz in (-half_span, half_span):
    for a, b, mat in [(-x, -sleeve_end, satin), (-sleeve_end, sleeve_end, silicone), (sleeve_end, x, satin)]:
        rod('Bridge rail', (a, 0, pz), (b, 0, pz), radius, mat, assembly)
    installed_clamps(0, pz)
clamp.hide_set(True)
for item in clamp.children:
    item.hide_set(True)
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.region_3d.view_location = xyz((0, 2.2, -1.0))
            area.spaces.active.region_3d.view_distance = 29
            area.spaces.active.region_3d.view_rotation = Vector((-0.31, 1.0, -0.18)).to_track_quat('-Z', 'Y')
            area.spaces.active.shading.color_type = 'MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(root_path / 'art/catcher.blend'))

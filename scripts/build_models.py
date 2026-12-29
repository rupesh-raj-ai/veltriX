import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

OUTPUT_DIR = "/workspace/assets/models"
os.makedirs(OUTPUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.65, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def finalize_mesh(obj, mat=None, flat=True):
    """Apply transforms, add UV map, bake simple vertical AO into COLOR_0, set shading."""
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)

    mesh = obj.data
    if mat is not None:
        if len(mesh.materials) == 0:
            mesh.materials.append(mat)
        else:
            mesh.materials[0] = mat

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # Ensure UV layer
    uv_layer = bm.loops.layers.uv.verify()
    # Simple box projection UVs
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * 0.5 + 0.5, co.y * 0.5 + 0.5)
            elif ax >= ay and ax >= az:
                loop[uv_layer].uv = (co.y * 0.5 + 0.5, co.z * 0.5 + 0.5)
            else:
                loop[uv_layer].uv = (co.x * 0.5 + 0.5, co.z * 0.5 + 0.5)

    # Bake subtle vertical AO into COLOR_0
    if len(bm.verts) > 0:
        zs = [v.co.z for v in bm.verts]
        z_min, z_max = min(zs), max(zs)
        z_span = max(z_max - z_min, 0.001)
        color_layer = bm.loops.layers.color.new("Col")
        for face in bm.faces:
            face.smooth = not flat
            for loop in face.loops:
                t = (loop.vert.co.z - z_min) / z_span
                ao = 0.86 + 0.14 * t
                loop[color_layer] = (ao, ao, ao, 1.0)

    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return obj


def add_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    finalize_mesh(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def add_cylinder(name, radius, depth, verts=10, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    finalize_mesh(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def add_cone(name, r1, r2, depth, verts=8, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    finalize_mesh(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def add_ico(name, radius, subdiv=1, loc=(0, 0, 0), scale=(1, 1, 1), mat=None, parent=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    finalize_mesh(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def add_tube(name, p1, p2, radius, verts=8, mat=None, parent=None):
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    length = diff.length
    mid = (v1 + v2) * 0.5
    quat = diff.normalized().to_track_quat('Z', 'Y')
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=length, location=mid)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_euler = quat.to_euler()
    finalize_mesh(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def make_empty(name, loc=(0, 0, 0), parent=None):
    empty = bpy.data.objects.new(name, None)
    empty.location = loc
    bpy.context.collection.objects.link(empty)
    if parent:
        empty.parent = parent
    return empty


def build_wheel(name, center, radius, tire_r, mat_tire, mat_rim, mat_spoke, parent):
    pivot = make_empty(name, loc=center, parent=parent)
    # Build torus-like low-poly tire around local X axis (wheel rolls along Y in Blender -> Z in Three)
    # In Blender: X = right, Y = forward (exported to Three: X = right, Y = up, Z = -Y_blender -> wait: glTF maps Blender +Y to -Z, +Z to +Y)
    # Let's build the bike facing -Y in Blender so in Three.js it faces +Z, OR facing +Y in Blender so in Three.js it faces -Z (away from camera!).
    # Wait: in Three.js camera looks down -Z, and bike moving forward along +Z or -Z:
    # Let's make bike face +Y in Blender -> in glTF/Three.js, Blender (X, Y, Z) becomes Three (X, Z, -Y).
    # So Blender +Y is Three -Z (straight ahead away from a camera at +Z looking at origin!).
    # Let's verify: Camera behind bike at (0, 2.5, 4.5) looking at (0, 1.0, 0) looks toward -Z.
    # So facing +Y in Blender = facing -Z in Three.js = facing AWAY from camera, ready to race forward!
    # Let's keep that consistent:
    # Rear wheel at y = -0.58, Front wheel at y = +0.58, ground at z = 0.0!

    # Tire (torus rotated 90 deg around Y so axle is X)
    bpy.ops.mesh.primitive_torus_add(
        major_segments=16,
        minor_segments=8,
        major_radius=radius - tire_r,
        minor_radius=tire_r,
        location=(0, 0, 0),
        rotation=(0, math.pi / 2, 0),
    )
    tire = bpy.context.active_object
    tire.name = f"{name}_Tire"
    finalize_mesh(tire, mat_tire)
    tire.parent = pivot

    # Rim
    bpy.ops.mesh.primitive_torus_add(
        major_segments=16,
        minor_segments=6,
        major_radius=radius - tire_r * 1.9,
        minor_radius=tire_r * 0.55,
        location=(0, 0, 0),
        rotation=(0, math.pi / 2, 0),
    )
    rim = bpy.context.active_object
    rim.name = f"{name}_Rim"
    finalize_mesh(rim, mat_rim)
    rim.parent = pivot

    # Hub
    add_cylinder(f"{name}_Hub", 0.038, 0.09, verts=8, loc=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mat_spoke, parent=pivot)

    # Spokes (6 spokes)
    for i in range(6):
        ang = i * (math.pi / 3)
        dy = math.cos(ang) * (radius - tire_r * 2.0)
        dz = math.sin(ang) * (radius - tire_r * 2.0)
        add_tube(f"{name}_Spoke{i}", (0, -dy, -dz), (0, dy, dz), 0.008, verts=4, mat=mat_spoke, parent=pivot)

    return pivot


def build_cyclist_bike():
    clear_scene()

    # Materials (named so Three.js can cleanly recolor rivals & unlockable bikes!)
    mat_frame = make_mat("BikeFrameMat", (0.08, 0.72, 0.76), roughness=0.32, metallic=0.35)       # Teal
    mat_accent = make_mat("BikeAccentMat", (0.98, 0.80, 0.14), roughness=0.35, metallic=0.25)     # Yellow
    mat_tire = make_mat("TireMat", (0.14, 0.14, 0.16), roughness=0.88, metallic=0.0)
    mat_rim = make_mat("RimMat", (0.78, 0.82, 0.86), roughness=0.35, metallic=0.6)
    mat_metal = make_mat("MetalMat", (0.25, 0.27, 0.30), roughness=0.4, metallic=0.7)
    mat_seat = make_mat("SeatMat", (0.16, 0.14, 0.18), roughness=0.75, metallic=0.0)

    mat_skin = make_mat("SkinMat", (0.91, 0.68, 0.54), roughness=0.65)
    mat_shirt = make_mat("ShirtMat", (0.94, 0.16, 0.48), roughness=0.6)                           # Pink shirt
    mat_shorts = make_mat("ShortsMat", (0.22, 0.14, 0.28), roughness=0.7)                         # Dark shorts
    mat_helmet = make_mat("HelmetMat", (0.96, 0.96, 0.98), roughness=0.28, metallic=0.05)         # White helmet
    mat_hair = make_mat("HairMat", (0.45, 0.22, 0.11), roughness=0.7)                             # Brown ponytail
    mat_shoe = make_mat("ShoeMat", (0.18, 0.18, 0.22), roughness=0.65)

    root = make_empty("CyclistBikeRoot", (0, 0, 0))

    wheel_r = 0.36
    tire_r = 0.048
    rear_y = -0.56
    front_y = 0.56
    bb_y = -0.06
    bb_z = 0.34
    seat_y = -0.24
    seat_z = 0.88
    head_top_y = 0.38
    head_top_z = 0.90
    head_bot_y = 0.44
    head_bot_z = 0.72

    # Wheels
    build_wheel("RearWheel", (0, rear_y, wheel_r), wheel_r, tire_r, mat_tire, mat_rim, mat_metal, root)
    build_wheel("FrontWheel", (0, front_y, wheel_r), wheel_r, tire_r, mat_tire, mat_rim, mat_metal, root)

    # Frame group
    frame = make_empty("BikeFrame", (0, 0, 0), parent=root)
    # Main diamond tubes
    add_tube("SeatTube", (0, bb_y, bb_z), (0, seat_y, seat_z), 0.028, mat=mat_frame, parent=frame)
    add_tube("DownTube", (0, bb_y, bb_z), (0, head_bot_y, head_bot_z), 0.030, mat=mat_frame, parent=frame)
    add_tube("TopTube", (0, seat_y + 0.02, seat_z - 0.06), (0, head_top_y, head_top_z - 0.04), 0.026, mat=mat_frame, parent=frame)
    add_tube("HeadTube", (0, head_bot_y, head_bot_z), (0, head_top_y, head_top_z), 0.032, mat=mat_accent, parent=frame)

    # Chainstays & Seatstays (left & right)
    for sx in (-1, 1):
        add_tube(f"Chainstay_{sx}", (sx * 0.045, bb_y, bb_z), (sx * 0.065, rear_y, wheel_r), 0.018, mat=mat_frame, parent=frame)
        add_tube(f"Seatstay_{sx}", (sx * 0.03, seat_y + 0.02, seat_z - 0.08), (sx * 0.065, rear_y, wheel_r), 0.016, mat=mat_accent, parent=frame)

    # Saddle
    add_tube("SeatPost", (0, seat_y, seat_z), (0, seat_y - 0.03, seat_z + 0.11), 0.020, mat=mat_metal, parent=frame)
    add_box("Saddle", (0.14, 0.26, 0.055), loc=(0, seat_y - 0.02, seat_z + 0.13), mat=mat_seat, parent=frame)

    # Handlebars & Front Fork (pivoted at head tube)
    steer_pivot = make_empty("Handlebars", (0, head_top_y, head_top_z), parent=root)
    for sx in (-1, 1):
        add_tube(
            f"Fork_{sx}",
            (sx * 0.045, head_bot_y - head_top_y, head_bot_z - head_top_z),
            (sx * 0.065, front_y - head_top_y, wheel_r - head_top_z),
            0.019,
            mat=mat_accent,
            parent=steer_pivot,
        )
    mat_torch_body = make_mat("TorchBodyMat", (0.16, 0.18, 0.22), roughness=0.4, metallic=0.6)
    mat_torch_lens = make_mat("TorchLensMat", (1.0, 0.96, 0.78), roughness=0.15, metallic=0.0, emission=(1.0, 0.94, 0.68), emission_strength=2.2)

    add_tube("Stem", (0, 0, 0), (0, 0.04, 0.11), 0.022, mat=mat_metal, parent=steer_pivot)
    add_tube("BarCenter", (-0.30, 0.04, 0.12), (0.30, 0.04, 0.12), 0.018, mat=mat_metal, parent=steer_pivot)
    add_tube("GripL", (-0.32, 0.02, 0.12), (-0.21, 0.04, 0.12), 0.024, mat=mat_accent, parent=steer_pivot)
    add_tube("GripR", (0.21, 0.04, 0.12), (0.32, 0.02, 0.12), 0.024, mat=mat_accent, parent=steer_pivot)

    # Front Torchlight / Headlight mounted on handlebar center (faces +Y in Blender -> -Z in Three.js)
    torch_mount = make_empty("BikeTorch", (0, 0.09, 0.13), parent=steer_pivot)
    add_cylinder("TorchHousing", 0.046, 0.13, verts=10, loc=(0, 0.02, 0), rot=(math.pi / 2, 0, 0), mat=mat_torch_body, parent=torch_mount)
    add_cylinder("TorchLens", 0.040, 0.025, verts=10, loc=(0, 0.088, 0), rot=(math.pi / 2, 0, 0), mat=mat_torch_lens, parent=torch_mount)

    # Crank & Pedals (pivoted at bottom bracket)
    crank_pivot = make_empty("Crank", (0, bb_y, bb_z), parent=root)
    add_cylinder("Chainring", 0.095, 0.02, verts=12, loc=(0.05, 0, 0), rot=(0, math.pi / 2, 0), mat=mat_metal, parent=crank_pivot)
    add_tube("CrankArmL", (-0.07, 0, 0), (-0.09, 0.0, -0.15), 0.016, mat=mat_metal, parent=crank_pivot)
    add_tube("CrankArmR", (0.07, 0, 0), (0.09, 0.0, 0.15), 0.016, mat=mat_metal, parent=crank_pivot)
    add_box("PedalL", (0.09, 0.09, 0.025), loc=(-0.13, 0.0, -0.15), mat=mat_seat, parent=crank_pivot)
    add_box("PedalR", (0.09, 0.09, 0.025), loc=(0.13, 0.0, 0.15), mat=mat_seat, parent=crank_pivot)

    # Rider (pivoted at hips over saddle)
    hip_y = seat_y - 0.01
    hip_z = seat_z + 0.18
    rider_root = make_empty("RiderBody", (0, hip_y, hip_z), parent=root)

    # Pelvis / Shorts
    add_box("Pelvis", (0.28, 0.22, 0.16), loc=(0, 0.0, 0.02), mat=mat_shorts, parent=rider_root)

    # Torso (leaning forward toward handlebars)
    torso = make_empty("Torso", (0, 0.02, 0.08), parent=rider_root)
    torso.rotation_euler = (-0.48, 0, 0)  # Lean forward (+Y is forward, negative X rot tilts +Z toward +Y)
    add_cone("Chest", 0.13, 0.18, 0.42, verts=6, loc=(0, 0, 0.22), mat=mat_shirt, parent=torso)

    # Neck & Head
    head_pivot = make_empty("Head", (0, 0.02, 0.47), parent=torso)
    head_pivot.rotation_euler = (0.36, 0, 0)  # Tilt head back up to look ahead
    add_cylinder("Neck", 0.055, 0.10, verts=8, loc=(0, 0, 0.02), mat=mat_skin, parent=head_pivot)
    add_ico("HeadSphere", 0.125, subdiv=2, loc=(0, 0.01, 0.14), scale=(0.95, 1.05, 1.08), mat=mat_skin, parent=head_pivot)

    # White Cycling Helmet (sleek low-poly dome + brim)
    add_ico("HelmetDome", 0.145, subdiv=2, loc=(0, 0.02, 0.18), scale=(1.02, 1.18, 0.88), mat=mat_helmet, parent=head_pivot)
    add_box("HelmetVisor", (0.16, 0.10, 0.025), loc=(0, 0.14, 0.18), rot=(0.2, 0, 0), mat=mat_helmet, parent=head_pivot)

    # Ponytail (sways behind helmet!)
    ponytail = make_empty("Ponytail", (0, -0.12, 0.13), parent=head_pivot)
    add_cone("HairUpper", 0.065, 0.045, 0.18, verts=6, loc=(0, -0.04, -0.07), rot=(0.45, 0, 0), mat=mat_hair, parent=ponytail)
    add_cone("HairLower", 0.045, 0.015, 0.18, verts=6, loc=(0, -0.08, -0.21), rot=(0.25, 0, 0), mat=mat_hair, parent=ponytail)

    # Arms reaching from shoulders to handlebars
    for sx, side in ((-1, "L"), (1, "R")):
        sh = (sx * 0.19, 0.0, 0.38)
        el = (sx * 0.25, 0.22, 0.25)
        ha = (sx * 0.27, 0.44, 0.14)
        # Sleeve
        add_tube(f"Sleeve_{side}", sh, (sh[0] + (el[0]-sh[0])*0.45, sh[1] + (el[1]-sh[1])*0.45, sh[2] + (el[2]-sh[2])*0.45), 0.056, verts=7, mat=mat_shirt, parent=torso)
        # Upper arm + Forearm
        add_tube(f"UpperArm_{side}", sh, el, 0.044, verts=7, mat=mat_skin, parent=torso)
        add_tube(f"Forearm_{side}", el, ha, 0.036, verts=7, mat=mat_skin, parent=torso)
        add_ico(f"Hand_{side}", 0.042, subdiv=1, loc=ha, mat=mat_skin, parent=torso)

    # Articulated Legs (Left & Right Thigh + Calf pivots for smooth pedaling animation!)
    for sx, side in ((-1, "Left"), (1, "Right")):
        hip_piv = make_empty(f"{side}Thigh", (sx * 0.11, 0.02, -0.02), parent=rider_root)
        # Short leg cuff
        add_tube(f"{side}ShortCuff", (0, 0, 0), (0, 0.08, -0.14), 0.074, verts=7, mat=mat_shorts, parent=hip_piv)
        # Thigh
        add_tube(f"{side}ThighMesh", (0, 0, 0), (0, 0.16, -0.28), 0.060, verts=7, mat=mat_skin, parent=hip_piv)
        # Calf pivoted at knee
        knee_piv = make_empty(f"{side}Calf", (0, 0.16, -0.28), parent=hip_piv)
        add_tube(f"{side}CalfMesh", (0, 0, 0), (0, -0.06, -0.34), 0.046, verts=7, mat=mat_skin, parent=knee_piv)
        add_box(f"{side}Shoe", (0.08, 0.18, 0.065), loc=(0, 0.0, -0.37), mat=mat_shoe, parent=knee_piv)

    out_path = os.path.join(OUTPUT_DIR, "cyclist_bike.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_lights=False,
        export_cameras=False,
        export_apply=False,
    )
    print(f"Exported {out_path}")


def build_tropical_props():
    clear_scene()

    mat_trunk = make_mat("PalmTrunkMat", (0.52, 0.32, 0.18), roughness=0.85)
    mat_frond = make_mat("PalmFrondMat", (0.28, 0.72, 0.18), roughness=0.65)
    mat_frond_dark = make_mat("PalmFrondDarkMat", (0.18, 0.56, 0.14), roughness=0.7)
    mat_coconut = make_mat("CoconutMat", (0.34, 0.20, 0.10), roughness=0.8)

    mat_tent_white = make_mat("TentWhiteMat", (0.97, 0.96, 0.92), roughness=0.6)
    mat_tent_accent = make_mat("TentAccentMat", (0.98, 0.74, 0.12), roughness=0.55)
    mat_pole = make_mat("PoleMat", (0.24, 0.24, 0.28), roughness=0.5, metallic=0.4)

    mat_rock = make_mat("RockMat", (0.78, 0.74, 0.76), roughness=0.88)
    mat_wood = make_mat("WoodPostMat", (0.48, 0.28, 0.15), roughness=0.82)
    mat_wood_cap = make_mat("WoodCapMat", (0.64, 0.42, 0.24), roughness=0.75)

    mat_thatch = make_mat("ThatchMat", (0.86, 0.66, 0.30), roughness=0.88)
    mat_hut_wall = make_mat("HutWallMat", (0.76, 0.52, 0.28), roughness=0.8)

    mat_ramp_wood = make_mat("RampWoodMat", (0.96, 0.56, 0.14), roughness=0.55)
    mat_ramp_stripe = make_mat("RampStripeMat", (0.12, 0.88, 0.84), roughness=0.35, emission=(0.12, 0.95, 0.90), emission_strength=0.6)
    mat_ramp_side = make_mat("RampSideMat", (0.96, 0.26, 0.42), roughness=0.55)

    mat_cash_green = make_mat("CashGreenMat", (0.16, 0.76, 0.30), roughness=0.45, emission=(0.12, 0.65, 0.24), emission_strength=0.35)
    mat_cash_band = make_mat("CashBandMat", (0.98, 0.84, 0.18), roughness=0.35, metallic=0.3, emission=(0.95, 0.78, 0.15), emission_strength=0.4)

    # 1. PalmTree (origin at base z=0)
    palm = make_empty("PalmTree", (0, 0, 0))
    seg_pts = [
        (0.0, 0.0, 0.0),
        (0.10, 0.05, 1.3),
        (0.28, 0.12, 2.7),
        (0.52, 0.20, 4.1),
        (0.76, 0.28, 5.4),
        (0.95, 0.34, 6.5),
    ]
    for i in range(len(seg_pts) - 1):
        r_bot = 0.26 - i * 0.028
        r_top = 0.26 - (i + 1) * 0.028
        p1, p2 = Vector(seg_pts[i]), Vector(seg_pts[i + 1])
        diff = p2 - p1
        mid = (p1 + p2) * 0.5
        quat = diff.normalized().to_track_quat('Z', 'Y')
        bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=r_bot, radius2=r_top, depth=diff.length + 0.08, location=mid)
        seg = bpy.context.active_object
        seg.name = f"PalmSeg_{i}"
        seg.rotation_euler = quat.to_euler()
        finalize_mesh(seg, mat_trunk)
        seg.parent = palm

    top = seg_pts[-1]
    # Coconuts
    for ci in range(3):
        ang = ci * 2.1
        add_ico(f"Coconut_{ci}", 0.16, subdiv=1, loc=(top[0] + math.cos(ang)*0.18, top[1] + math.sin(ang)*0.18, top[2] - 0.15), mat=mat_coconut, parent=palm)

    # Fronds (8 drooping low-poly leaves)
    for fi in range(8):
        ang = fi * (math.pi * 2 / 8) + (0.2 if fi % 2 else 0)
        fmat = mat_frond if fi % 2 == 0 else mat_frond_dark
        frond_piv = make_empty(f"FrondPiv_{fi}", top, parent=palm)
        frond_piv.rotation_euler = (0.35 + (fi % 2) * 0.22, 0, ang)
        # 3 segments per frond drooping outward
        add_box(f"LeafA_{fi}", (0.52, 1.1, 0.07), loc=(0, 0.55, 0.12), rot=(0.22, 0, 0), mat=fmat, parent=frond_piv)
        add_box(f"LeafB_{fi}", (0.44, 1.05, 0.06), loc=(0, 1.50, 0.08), rot=(-0.22, 0, 0), mat=fmat, parent=frond_piv)
        add_cone(f"LeafC_{fi}", 0.24, 0.02, 0.95, verts=4, loc=(0, 2.30, -0.25), rot=(-1.95, 0, 0), mat=fmat, parent=frond_piv)

    # 2. BeachTent (origin at z=0)
    tent = make_empty("BeachTent", (0, 0, 0))
    for px in (-1.35, 1.35):
        for py in (-1.35, 1.35):
            add_cylinder(f"TentPole_{px}_{py}", 0.055, 2.35, verts=6, loc=(px, py, 1.175), mat=mat_pole, parent=tent)
    # Pyramid striped roof (4 triangular faces split into alternating wedges)
    for wi in range(8):
        ang = wi * (math.pi / 4)
        ang_next = (wi + 1) * (math.pi / 4)
        mesh = bpy.data.meshes.new(f"TentWedgeMesh_{wi}")
        bm = bmesh.new()
        r = 1.95
        v0 = bm.verts.new((0, 0, 3.25))
        v1 = bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, 2.30))
        v2 = bm.verts.new((math.cos(ang_next) * r, math.sin(ang_next) * r, 2.30))
        bm.faces.new((v0, v1, v2))
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"TentWedge_{wi}", mesh)
        bpy.context.collection.objects.link(obj)
        finalize_mesh(obj, mat_tent_accent if wi % 2 == 0 else mat_tent_white)
        obj.parent = tent

    # 3. Rock (faceted coastal boulder, origin at z=0)
    rock = make_empty("Rock", (0, 0, 0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(0, 0, 0.58))
    rm = bpy.context.active_object
    rm.name = "RockMesh"
    rm.scale = (1.35, 1.05, 0.72)
    finalize_mesh(rm, mat_rock)
    # Flatten bottom slightly so it sits firmly on z=0
    bm = bmesh.new()
    bm.from_mesh(rm.data)
    for v in bm.verts:
        if v.co.z < 0:
            v.co.z = 0
    bm.to_mesh(rm.data)
    bm.free()
    rm.parent = rock

    # 4. TikiHut (origin at z=0)
    hut = make_empty("TikiHut", (0, 0, 0))
    add_box("HutBase", (2.6, 2.4, 2.2), loc=(0, 0, 1.1), mat=mat_hut_wall, parent=hut)
    add_cone("HutRoof", 2.25, 0.12, 1.65, verts=6, loc=(0, 0, 2.95), mat=mat_thatch, parent=hut)
    add_box("HutDoor", (0.75, 0.12, 1.4), loc=(0, 1.22, 0.7), mat=mat_wood, parent=hut)

    # 5. FencePost (origin at z=0)
    post = make_empty("FencePost", (0, 0, 0))
    add_box("PostBody", (0.24, 0.24, 1.25), loc=(0, 0, 0.625), mat=mat_wood, parent=post)
    add_box("PostCap", (0.30, 0.30, 0.10), loc=(0, 0, 1.28), mat=mat_wood_cap, parent=post)

    # 6. JumpRamp (origin at z=0, faces +Y in Blender -> -Z in Three.js)
    ramp = make_empty("JumpRamp", (0, 0, 0))
    # Wedge prism
    mesh = bpy.data.meshes.new("RampWedgeMesh")
    bm = bmesh.new()
    w, l, h = 1.9, 4.2, 1.15
    v0 = bm.verts.new((-w, -l/2, 0))
    v1 = bm.verts.new((w, -l/2, 0))
    v2 = bm.verts.new((w, l/2, 0))
    v3 = bm.verts.new((-w, l/2, 0))
    v4 = bm.verts.new((-w, l/2, h))
    v5 = bm.verts.new((w, l/2, h))
    bm.faces.new((v0, v1, v5, v4))  # slope
    bm.faces.new((v3, v2, v5, v4))  # back
    bm.faces.new((v0, v4, v3))      # left
    bm.faces.new((v1, v2, v5))      # right
    bm.faces.new((v0, v3, v2, v1))  # bottom
    bm.to_mesh(mesh)
    bm.free()
    ramp_obj = bpy.data.objects.new("RampWedge", mesh)
    bpy.context.collection.objects.link(ramp_obj)
    finalize_mesh(ramp_obj, mat_ramp_wood)
    ramp_obj.parent = ramp

    # Glowing boost chevrons on slope
    slope_ang = math.atan2(h, l)
    for ci in range(3):
        t = 0.24 + ci * 0.26
        yy = -l/2 + t * l
        zz = t * h + 0.03
        add_box(f"RampChevron_{ci}", (2.4, 0.32, 0.04), loc=(0, yy, zz), rot=(slope_ang, 0, 0), mat=mat_ramp_stripe, parent=ramp)
    # Side rails
    for sx in (-1, 1):
        add_tube(f"RampRail_{sx}", (sx * (w + 0.06), -l/2, 0.08), (sx * (w + 0.06), l/2, h + 0.08), 0.09, verts=6, mat=mat_ramp_side, parent=ramp)

    # 7. CashBundle (origin centered at z=0.45 so floating nicely, base >= 0)
    cash = make_empty("CashBundle", (0, 0, 0))
    add_box("BillStack", (0.76, 0.42, 0.24), loc=(0, 0, 0.14), mat=mat_cash_green, parent=cash)
    add_box("BillBand", (0.20, 0.44, 0.26), loc=(0, 0, 0.14), mat=mat_cash_band, parent=cash)

    out_path = os.path.join(OUTPUT_DIR, "tropical_props.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_lights=False,
        export_cameras=False,
        export_apply=False,
    )
    print(f"Exported {out_path}")


def build_biome_props():
    clear_scene()

    # Forest materials
    mat_bark = make_mat("BarkMat", (0.34, 0.21, 0.12), roughness=0.88)
    mat_pine_dark = make_mat("PineDarkMat", (0.10, 0.34, 0.16), roughness=0.78)
    mat_pine_mid = make_mat("PineMidMat", (0.16, 0.46, 0.20), roughness=0.74)
    mat_leaf_a = make_mat("LeafAMat", (0.20, 0.56, 0.18), roughness=0.72)
    mat_leaf_b = make_mat("LeafBMat", (0.32, 0.66, 0.22), roughness=0.70)
    mat_moss = make_mat("MossMat", (0.24, 0.48, 0.18), roughness=0.85)

    # City & Overbridge materials
    mat_pole = make_mat("LampPoleMat", (0.26, 0.29, 0.35), roughness=0.45, metallic=0.65)
    mat_lamp = make_mat("StreetLampMat", (1.0, 0.92, 0.65), roughness=0.2, emission=(1.0, 0.90, 0.55), emission_strength=2.0)
    mat_bldg_wall = make_mat("BuildingWallMat", (0.48, 0.54, 0.64), roughness=0.72, metallic=0.12)
    mat_bldg_trim = make_mat("BuildingTrimMat", (0.24, 0.28, 0.36), roughness=0.6, metallic=0.25)
    mat_window = make_mat("WindowGlowMat", (0.95, 0.90, 0.65), roughness=0.25, metallic=0.2, emission=(0.95, 0.88, 0.58), emission_strength=0.9)

    # Mountain materials
    mat_crag_dark = make_mat("CragDarkMat", (0.34, 0.36, 0.41), roughness=0.9)
    mat_crag_light = make_mat("CragLightMat", (0.50, 0.52, 0.57), roughness=0.86)

    # TrafficCar materials (CarBodyMat is recolored per car instance in Three.js)
    mat_car_body = make_mat("CarBodyMat", (0.88, 0.20, 0.24), roughness=0.32, metallic=0.35)
    mat_car_glass = make_mat("CarGlassMat", (0.16, 0.24, 0.34), roughness=0.18, metallic=0.55)
    mat_car_bumper = make_mat("CarBumperMat", (0.18, 0.20, 0.24), roughness=0.65, metallic=0.2)
    mat_car_tire = make_mat("CarTireMat", (0.11, 0.11, 0.13), roughness=0.88)
    mat_car_rim = make_mat("CarRimMat", (0.78, 0.82, 0.88), roughness=0.3, metallic=0.7)
    mat_car_headlight = make_mat("CarHeadlightMat", (1.0, 0.97, 0.82), roughness=0.15, emission=(1.0, 0.95, 0.72), emission_strength=2.6)
    mat_car_taillight = make_mat("CarTaillightMat", (1.0, 0.12, 0.16), roughness=0.2, emission=(1.0, 0.10, 0.14), emission_strength=2.0)

    # 1. TrafficCar (facing +Y in Blender -> -Z in Three.js, grounded at z=0)
    car = make_empty("TrafficCar", (0, 0, 0))
    # Lower chassis body
    add_box("CarChassis", (1.92, 4.10, 0.68), loc=(0, 0, 0.66), mat=mat_car_body, parent=car)
    # Tapered cabin / roof
    add_box("CarCabin", (1.64, 2.05, 0.64), loc=(0, -0.18, 1.28), mat=mat_car_body, parent=car)
    # Windshield & side windows
    add_box("CarWindshield", (1.54, 2.12, 0.46), loc=(0, -0.16, 1.26), mat=mat_car_glass, parent=car)
    add_box("CarSideGlass", (1.70, 1.72, 0.42), loc=(0, -0.18, 1.26), mat=mat_car_glass, parent=car)
    # Bumpers & Grille
    add_box("FrontBumper", (1.98, 0.28, 0.30), loc=(0, 2.02, 0.46), mat=mat_car_bumper, parent=car)
    add_box("RearBumper", (1.98, 0.24, 0.30), loc=(0, -2.02, 0.46), mat=mat_car_bumper, parent=car)
    add_box("FrontGrille", (0.86, 0.10, 0.24), loc=(0, 2.06, 0.66), mat=mat_car_bumper, parent=car)
    # Front Headlights (glowing!)
    add_box("HeadlightL", (0.36, 0.12, 0.22), loc=(-0.66, 2.05, 0.72), mat=mat_car_headlight, parent=car)
    add_box("HeadlightR", (0.36, 0.12, 0.22), loc=(0.66, 2.05, 0.72), mat=mat_car_headlight, parent=car)
    # Rear Taillights (glowing red!)
    add_box("TaillightL", (0.40, 0.10, 0.20), loc=(-0.64, -2.06, 0.74), mat=mat_car_taillight, parent=car)
    add_box("TaillightR", (0.40, 0.10, 0.20), loc=(0.64, -2.06, 0.74), mat=mat_car_taillight, parent=car)
    # 4 Wheels (radius 0.36, bottom at z=0)
    for wx in (-0.96, 0.96):
        for wy in (-1.28, 1.28):
            add_cylinder(f"CarWheel_{wx}_{wy}", 0.36, 0.26, verts=12, loc=(wx, wy, 0.36), rot=(0, math.pi / 2, 0), mat=mat_car_tire, parent=car)
            add_cylinder(f"CarRim_{wx}_{wy}", 0.20, 0.28, verts=8, loc=(wx, wy, 0.36), rot=(0, math.pi / 2, 0), mat=mat_car_rim, parent=car)

    # 2. PineTree (multi-tiered evergreen, grounded at z=0)
    pine = make_empty("PineTree", (0, 0, 0))
    add_cylinder("PineTrunk", 0.28, 2.2, verts=7, loc=(0, 0, 1.1), mat=mat_bark, parent=pine)
    add_cone("PineTier1", 2.15, 0.45, 3.0, verts=7, loc=(0, 0, 3.2), mat=mat_pine_dark, parent=pine)
    add_cone("PineTier2", 1.70, 0.32, 2.7, verts=7, loc=(0, 0, 5.1), mat=mat_pine_mid, parent=pine)
    add_cone("PineTier3", 1.18, 0.04, 2.5, verts=7, loc=(0, 0, 6.9), mat=mat_pine_dark, parent=pine)

    # 3. LeafyTree (woodland canopy tree, grounded at z=0)
    leafy = make_empty("LeafyTree", (0, 0, 0))
    add_cylinder("LeafyTrunk", 0.30, 3.0, verts=7, loc=(0, 0, 1.5), mat=mat_bark, parent=leafy)
    add_ico("CrownMain", 1.85, subdiv=1, loc=(0, 0, 4.3), scale=(1.15, 1.1, 0.95), mat=mat_leaf_a, parent=leafy)
    add_ico("CrownSide1", 1.35, subdiv=1, loc=(1.15, 0.5, 3.8), scale=(1.0, 1.0, 0.88), mat=mat_leaf_b, parent=leafy)
    add_ico("CrownSide2", 1.30, subdiv=1, loc=(-1.05, -0.45, 3.9), scale=(1.05, 0.95, 0.9), mat=mat_leaf_b, parent=leafy)
    add_ico("CrownTop", 1.15, subdiv=1, loc=(0.1, -0.2, 5.4), scale=(1.0, 1.0, 0.85), mat=mat_leaf_a, parent=leafy)

    # 4. FallenLog (mossy forest log, grounded at z=0)
    log = make_empty("FallenLog", (0, 0, 0))
    add_cylinder("LogBody", 0.42, 3.6, verts=8, loc=(0, 0, 0.36), rot=(0, math.pi / 2, 0.18), mat=mat_bark, parent=log)
    add_ico("LogMoss1", 0.35, subdiv=1, loc=(-0.5, 0.1, 0.72), scale=(1.6, 0.9, 0.45), mat=mat_moss, parent=log)
    add_ico("LogMoss2", 0.28, subdiv=1, loc=(0.7, -0.05, 0.68), scale=(1.3, 0.8, 0.4), mat=mat_moss, parent=log)

    # 5. Streetlight (urban / overbridge lamp post, arm extends toward +X, grounded at z=0)
    lamp = make_empty("Streetlight", (0, 0, 0))
    add_cylinder("LampBase", 0.22, 0.55, verts=6, loc=(0, 0, 0.275), mat=mat_pole, parent=lamp)
    add_cylinder("LampPole", 0.10, 6.8, verts=6, loc=(0, 0, 3.6), mat=mat_pole, parent=lamp)
    add_box("LampArm", (1.9, 0.14, 0.14), loc=(0.90, 0, 6.85), rot=(0, -0.14, 0), mat=mat_pole, parent=lamp)
    add_box("LampHead", (0.68, 0.34, 0.16), loc=(1.82, 0, 6.95), mat=mat_pole, parent=lamp)
    add_box("LampBulb", (0.56, 0.26, 0.08), loc=(1.82, 0, 6.84), mat=mat_lamp, parent=lamp)

    # 6. SkyscraperA (tall stepped city tower, grounded at z=0)
    sky_a = make_empty("SkyscraperA", (0, 0, 0))
    add_box("TowerBaseA", (7.4, 7.4, 16.0), loc=(0, 0, 8.0), mat=mat_bldg_wall, parent=sky_a)
    add_box("TowerMidA", (5.6, 5.6, 9.0), loc=(0, 0, 20.5), mat=mat_bldg_wall, parent=sky_a)
    add_box("TowerCapA", (6.0, 6.0, 0.8), loc=(0, 0, 25.2), mat=mat_bldg_trim, parent=sky_a)
    add_cylinder("TowerSpireA", 0.16, 4.2, verts=6, loc=(0, 0, 27.6), mat=mat_bldg_trim, parent=sky_a)
    for wz in (3.2, 6.4, 9.6, 12.8, 17.5, 20.5, 23.2):
        w_sz = 7.52 if wz < 15 else 5.72
        add_box(f"WinBandA_{wz}", (w_sz, w_sz, 1.15), loc=(0, 0, wz), mat=mat_window, parent=sky_a)

    # 7. SkyscraperB (mid-rise city block, grounded at z=0)
    sky_b = make_empty("SkyscraperB", (0, 0, 0))
    add_box("TowerBaseB", (8.8, 6.8, 13.0), loc=(0, 0, 6.5), mat=mat_bldg_wall, parent=sky_b)
    add_box("TowerRoofB", (9.2, 7.2, 0.7), loc=(0, 0, 13.35), mat=mat_bldg_trim, parent=sky_b)
    add_box("RoofUnitB", (2.4, 2.0, 1.3), loc=(-1.6, 0.5, 14.3), mat=mat_bldg_trim, parent=sky_b)
    for wz in (2.8, 5.8, 8.8, 11.4):
        add_box(f"WinBandB_{wz}", (8.92, 6.92, 1.10), loc=(0, 0, wz), mat=mat_window, parent=sky_b)

    # 8. MountainBoulder (sharp jagged alpine crag, grounded at z=0)
    crag = make_empty("MountainBoulder", (0, 0, 0))
    add_cone("CragMain", 2.1, 0.25, 4.2, verts=6, loc=(0, 0, 2.1), rot=(0.08, -0.05, 0.3), mat=mat_crag_dark, parent=crag)
    add_cone("CragSub", 1.4, 0.18, 2.8, verts=5, loc=(1.1, -0.4, 1.4), rot=(-0.1, 0.12, 1.1), mat=mat_crag_light, parent=crag)

    # 9. TrafficTruck (low-poly cargo truck facing +Y in Blender -> -Z in Three.js, grounded at z=0)
    mat_truck_cab = make_mat("TruckCabMat", (0.15, 0.45, 0.85), roughness=0.34, metallic=0.30)
    mat_truck_cargo = make_mat("TruckCargoMat", (0.94, 0.95, 0.97), roughness=0.52, metallic=0.08)
    mat_truck_stripe = make_mat("TruckStripeMat", (0.96, 0.62, 0.10), roughness=0.40, metallic=0.15)
    mat_truck_amber = make_mat("TruckMarkerMat", (1.0, 0.72, 0.12), roughness=0.2, emission=(1.0, 0.68, 0.10), emission_strength=2.2)

    truck = make_empty("TrafficTruck", (0, 0, 0))
    # Heavy chassis frame
    add_box("TruckChassis", (2.10, 6.40, 0.34), loc=(0, 0.0, 0.58), mat=mat_car_bumper, parent=truck)
    # Front cab
    add_box("TruckCabLower", (2.14, 1.85, 1.05), loc=(0, 2.25, 1.24), mat=mat_truck_cab, parent=truck)
    add_box("TruckCabUpper", (2.06, 1.45, 0.85), loc=(0, 2.10, 2.12), mat=mat_truck_cab, parent=truck)
    # Cab windshield & side windows
    add_box("TruckWindshield", (1.92, 0.14, 0.62), loc=(0, 2.80, 2.08), mat=mat_car_glass, parent=truck)
    add_box("TruckSideGlass", (2.10, 1.10, 0.58), loc=(0, 2.08, 2.08), mat=mat_car_glass, parent=truck)
    # Front grille, bumper & glowing headlights
    add_box("TruckFrontBumper", (2.22, 0.30, 0.36), loc=(0, 3.22, 0.56), mat=mat_car_bumper, parent=truck)
    add_box("TruckFrontGrille", (1.20, 0.12, 0.48), loc=(0, 3.18, 1.08), mat=mat_car_bumper, parent=truck)
    add_box("TruckHeadlightL", (0.38, 0.14, 0.24), loc=(-0.78, 3.20, 0.90), mat=mat_car_headlight, parent=truck)
    add_box("TruckHeadlightR", (0.38, 0.14, 0.24), loc=(0.78, 3.20, 0.90), mat=mat_car_headlight, parent=truck)
    # Roof amber marker lights
    for mx in (-0.65, 0.0, 0.65):
        add_box(f"TruckMarker_{mx}", (0.18, 0.14, 0.12), loc=(mx, 2.75, 2.58), mat=mat_truck_amber, parent=truck)
    # Large rear cargo box + colored side stripe
    add_box("TruckCargoBox", (2.28, 4.45, 2.38), loc=(0, -1.02, 1.94), mat=mat_truck_cargo, parent=truck)
    add_box("TruckCargoStripe", (2.34, 4.48, 0.38), loc=(0, -1.02, 1.56), mat=mat_truck_stripe, parent=truck)
    # Rear bumper & glowing taillights
    add_box("TruckRearBumper", (2.22, 0.28, 0.34), loc=(0, -3.26, 0.56), mat=mat_car_bumper, parent=truck)
    add_box("TruckTaillightL", (0.42, 0.12, 0.24), loc=(-0.84, -3.26, 0.96), mat=mat_car_taillight, parent=truck)
    add_box("TruckTaillightR", (0.42, 0.12, 0.24), loc=(0.84, -3.26, 0.96), mat=mat_car_taillight, parent=truck)
    # 6 Heavy truck wheels (radius 0.44, bottom at z=0)
    for wx in (-1.05, 1.05):
        for wy in (2.15, -1.35, -2.42):
            add_cylinder(f"TruckWheel_{wx}_{wy}", 0.44, 0.30, verts=12, loc=(wx, wy, 0.44), rot=(0, math.pi / 2, 0), mat=mat_car_tire, parent=truck)
            add_cylinder(f"TruckRim_{wx}_{wy}", 0.24, 0.32, verts=8, loc=(wx, wy, 0.44), rot=(0, math.pi / 2, 0), mat=mat_car_rim, parent=truck)

    out_path = os.path.join(OUTPUT_DIR, "biome_props.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_lights=False,
        export_cameras=False,
        export_apply=False,
    )
    print(f"Exported {out_path}")


if __name__ == "__main__":
    build_cyclist_bike()
    build_tropical_props()
    build_biome_props()

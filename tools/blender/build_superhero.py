"""
Headless Blender 5.2 build pipeline for the Sentinel Superhero GLB.

Follows the workflow in @0xRhinoX's "How to Make Anything in 3D With Claude and Blender":
  1. Import sculpted CC0 rigged character (Quaternius Universal Base Characters - Superhero_Male_FullBody).
  2. Clean stray meshes, remove duplicate vertices, recalculate normals, normalize UV layers.
  3. Bake 1024x1024 procedural PBR maps (albedo, roughness, hex-weave normal) in T-pose for crisp
     curved superhero suit seams, realistic warm skin, and micro-roughness variation.
  4. Pose the 65-joint armature into a grounded heroic power stance, bake pose, scale to 1.92 m,
     ground feet precisely to z = 0.0, origin at base centre.
  5. Build hard-surface & cloth superhero gear fitted directly to per-region BVHTrees on the posed body:
     Hair, Domino Mask, 3D Beveled Chest Shield Crest, Armored Utility Belt + Pouches,
     Forearm Gauntlet Cuffs, V-Cut Boot Cuffs, and Flowing Solidified Heroic Cape + Shoulder Clasps.
  6. Render 768x768 3-point studio lighting previews (front, 3/4, back, close-up) for visual inspection.
  7. Export named-node web GLB (both uncompressed & Draco-compressed) and report sizes & stats.

Run:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/build_superhero.py
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BASE_GLB = os.environ.get("SUPERHERO_BASE_GLB", "/tmp/superhero-build/quaternius_superhero_base.glb")
WORK_DIR = os.environ.get("SUPERHERO_WORK_DIR", "/tmp/superhero-build")
OUT_GLB_DRACO = os.path.join(ROOT_DIR, "public", "models", "superhero.glb")
OUT_GLB_RAW = os.path.join(WORK_DIR, "superhero_uncompressed.glb")
TARGET_HEIGHT = 1.92
SKIP_BAKE = os.environ.get("SUPERHERO_SKIP_BAKE", "0") == "1"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_cycles(samples=16):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass


def clean_mesh(obj, merge_dist=0.0002):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if merge_dist > 0:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge_dist)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    for poly in obj.data.polygons:
        poly.use_smooth = True


def mesh_diagnostics(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    non_manifold = sum(1 for e in bm.edges if not e.is_manifold)
    boundary = sum(1 for e in bm.edges if e.is_boundary)
    tris = sum(max(0, len(f.verts) - 2) for f in bm.faces)
    bm.free()
    return tris, boundary, non_manifold


def build_region_bvhtree(body, group_prefixes):
    """Build a BVHTree restricted ONLY to polygons weighted to the specified bone prefixes."""
    me = body.data
    allowed_gids = {
        vg.index for vg in body.vertex_groups
        if any(vg.name.startswith(pref) for pref in group_prefixes)
    }
    valid_verts = set()
    for v in me.vertices:
        best_g = None
        best_w = 0.0
        for g in v.groups:
            if g.weight > best_w:
                best_w = g.weight
                best_g = g.group
        if best_g in allowed_gids:
            valid_verts.add(v.index)

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    keep_faces = [f for f in bm.faces if any(v.index in valid_verts for v in f.verts)]
    drop_faces = [f for f in bm.faces if f not in set(keep_faces)]
    if drop_faces:
        bmesh.ops.delete(bm, geom=drop_faces, context="FACES")
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    return bvh


def bvh_closest(bvh, pt):
    loc, norm, _idx, _dist = bvh.find_nearest(pt)
    if loc is None:
        return pt, Vector((0, -1, 0))
    return loc, norm


def build_procedural_body_material_for_bake():
    """Symmetric 3D T-pose procedural shader on SuperHero_Male baked to 1024px PBR maps."""
    mat = bpy.data.materials.new("HeroBodyProceduralBake")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tex_coord.outputs["Object"], sep.inputs["Vector"])

    abs_x = nt.nodes.new("ShaderNodeMath")
    abs_x.operation = "ABSOLUTE"
    nt.links.new(sep.outputs["X"], abs_x.inputs[0])

    def math_node(op, a=None, b=None, clamp=False):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = clamp
        if a is not None:
            if isinstance(a, (int, float)):
                n.inputs[0].default_value = a
            else:
                nt.links.new(a, n.inputs[0])
        if b is not None:
            if isinstance(b, (int, float)):
                n.inputs[1].default_value = b
            else:
                nt.links.new(b, n.inputs[1])
        return n.outputs["Value"]

    def smooth_gt(val, thresh, width=0.005):
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.clamp = True
        mr.interpolation_type = "SMOOTHSTEP"
        mr.inputs["From Min"].default_value = thresh - width
        mr.inputs["From Max"].default_value = thresh + width
        mr.inputs["To Min"].default_value = 0.0
        mr.inputs["To Max"].default_value = 1.0
        nt.links.new(val, mr.inputs["Value"])
        return mr.outputs["Result"]

    def smooth_lt(val, thresh, width=0.005):
        return math_node("SUBTRACT", 1.0, smooth_gt(val, thresh, width), clamp=True)

    def mix_col(fac, col_a, col_b):
        m = nt.nodes.new("ShaderNodeMix")
        m.data_type = "RGBA"
        m.clamp_factor = True
        nt.links.new(fac, m.inputs["Factor"])
        if isinstance(col_a, tuple):
            m.inputs[6].default_value = col_a
        else:
            nt.links.new(col_a, m.inputs[6])
        if isinstance(col_b, tuple):
            m.inputs[7].default_value = col_b
        else:
            nt.links.new(col_b, m.inputs[7])
        return m.outputs[2]

    def mix_val(fac, val_a, val_b):
        m = nt.nodes.new("ShaderNodeMix")
        m.data_type = "FLOAT"
        m.clamp_factor = True
        nt.links.new(fac, m.inputs["Factor"])
        if isinstance(val_a, (int, float)):
            m.inputs[2].default_value = val_a
        else:
            nt.links.new(val_a, m.inputs[2])
        if isinstance(val_b, (int, float)):
            m.inputs[3].default_value = val_b
        else:
            nt.links.new(val_b, m.inputs[3])
        return m.outputs[0]

    X = abs_x.outputs["Value"]
    Y = sep.outputs["Y"]
    Z = sep.outputs["Z"]

    noise_fine = nt.nodes.new("ShaderNodeTexNoise")
    noise_fine.inputs["Scale"].default_value = 110.0
    noise_fine.inputs["Detail"].default_value = 6.0
    noise_fine.inputs["Roughness"].default_value = 0.6
    nt.links.new(tex_coord.outputs["Object"], noise_fine.inputs["Vector"])

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 155.0
    nt.links.new(tex_coord.outputs["Object"], vor.inputs["Vector"])

    noise_macro = nt.nodes.new("ShaderNodeTexNoise")
    noise_macro.inputs["Scale"].default_value = 14.0
    noise_macro.inputs["Detail"].default_value = 4.0
    nt.links.new(tex_coord.outputs["Object"], noise_macro.inputs["Vector"])

    # 1. Head & neck skin mask: crisp V-collar neckline
    front_dip = math_node("MULTIPLY", smooth_lt(Y, 0.02, 0.03), math_node("MULTIPLY", 0.036, smooth_lt(X, 0.095, 0.045)))
    collar_z = math_node("SUBTRACT", Z, math_node("SUBTRACT", 1.530, front_dip))
    head_x_ok = smooth_lt(X, 0.140, 0.012)
    is_skin = math_node("MULTIPLY", smooth_gt(collar_z, 0.0, 0.004), head_x_ok, clamp=True)

    # 2. Crimson Boots: z < 0.425, crisp front V-peak up to 0.462
    shin_front = smooth_lt(Y, 0.01, 0.035)
    shin_center = smooth_lt(math_node("ABSOLUTE", math_node("SUBTRACT", X, 0.114)), 0.052, 0.030)
    boot_peak = math_node("MULTIPLY", 0.036, math_node("MULTIPLY", shin_front, shin_center))
    boot_thresh = math_node("SUBTRACT", Z, math_node("ADD", 0.422, boot_peak))
    is_boot = smooth_lt(boot_thresh, 0.0, 0.004)
    is_sole = smooth_lt(Z, 0.028, 0.003)

    # 3. Crimson Gauntlets/Gloves: forearms & hands (|X| > 0.505 in T-pose)
    arm_band = math_node("MULTIPLY", smooth_gt(Z, 1.25, 0.02), smooth_lt(Z, 1.62, 0.02))
    is_glove = math_node("MULTIPLY", smooth_gt(X, 0.505, 0.005), arm_band, clamp=True)

    # 4. Crimson Trunks / Pelvic Panel
    trunk_low_z = math_node("ADD", 0.855, math_node("MULTIPLY", 0.072, smooth_gt(X, 0.105, 0.045)))
    is_trunks = math_node(
        "MULTIPLY",
        math_node("MULTIPLY", smooth_gt(math_node("SUBTRACT", Z, trunk_low_z), 0.0, 0.004), smooth_lt(Z, 1.055, 0.004)),
        smooth_lt(X, 0.24, 0.01),
        clamp=True,
    )

    # 5. Dark Navy Athletic Side-Rib & Outer-Thigh Tactical Panels
    rib_x = math_node("MULTIPLY", smooth_gt(X, 0.132, 0.008), smooth_lt(X, 0.235, 0.012))
    rib_z = math_node("MULTIPLY", smooth_gt(Z, 1.05, 0.010), smooth_lt(Z, 1.36, 0.015))
    is_side_panel = math_node("MULTIPLY", rib_x, rib_z, clamp=True)

    thigh_stripe = math_node(
        "MULTIPLY",
        smooth_gt(X, 0.172, 0.006),
        math_node("MULTIPLY", smooth_gt(Z, 0.44, 0.008), smooth_lt(Z, 0.90, 0.008)),
        clamp=True,
    )
    is_dark_panel = math_node("MAXIMUM", is_side_panel, thigh_stripe, clamp=True)

    # Crisp gold piping along the V-collar edge
    collar_ring = math_node("MULTIPLY", smooth_gt(collar_z, -0.010, 0.002), smooth_lt(collar_z, 0.001, 0.002))
    is_collar_gold = math_node("MULTIPLY", collar_ring, head_x_ok, clamp=True)

    # Linear RGB palette calibrated for ACESFilmic
    blue_base = mix_col(
        math_node("MULTIPLY", vor.outputs["Distance"], 0.32, clamp=True),
        (0.012, 0.042, 0.185, 1.0),
        (0.022, 0.075, 0.285, 1.0),
    )
    blue_varied = mix_col(
        math_node("MULTIPLY", noise_macro.outputs["Fac"], 0.22, clamp=True),
        blue_base,
        (0.009, 0.034, 0.155, 1.0),
    )
    dark_navy = (0.005, 0.014, 0.062, 1.0)
    crimson_suit = mix_col(
        math_node("MULTIPLY", noise_macro.outputs["Fac"], 0.22, clamp=True),
        (0.38, 0.015, 0.022, 1.0),
        (0.28, 0.009, 0.014, 1.0),
    )
    crimson_leather = mix_col(
        math_node("MULTIPLY", noise_fine.outputs["Fac"], 0.20, clamp=True),
        (0.35, 0.013, 0.019, 1.0),
        (0.45, 0.020, 0.028, 1.0),
    )
    sole_dark = (0.016, 0.018, 0.024, 1.0)
    gold_trim = (0.80, 0.50, 0.08, 1.0)

    skin_base = mix_col(
        math_node("MULTIPLY", noise_macro.outputs["Fac"], 0.24, clamp=True),
        (0.56, 0.29, 0.17, 1.0),
        (0.48, 0.23, 0.13, 1.0),
    )
    is_lips = math_node(
        "MULTIPLY",
        math_node("MULTIPLY", smooth_gt(Z, 1.616, 0.004), smooth_lt(Z, 1.635, 0.004)),
        math_node("MULTIPLY", smooth_lt(X, 0.024, 0.005), smooth_lt(Y, -0.075, 0.01)),
        clamp=True,
    )
    skin_final = mix_col(math_node("MULTIPLY", is_lips, 0.42), skin_base, (0.42, 0.14, 0.11, 1.0))

    col = mix_col(is_dark_panel, blue_varied, dark_navy)
    col = mix_col(is_trunks, col, crimson_suit)
    col = mix_col(is_glove, col, crimson_leather)
    col = mix_col(is_boot, col, crimson_leather)
    col = mix_col(is_sole, col, sole_dark)
    col = mix_col(is_collar_gold, col, gold_trim)
    col = mix_col(is_skin, col, skin_final)
    nt.links.new(col, bsdf.inputs["Base Color"])

    rough_var = math_node("MULTIPLY", math_node("SUBTRACT", noise_fine.outputs["Fac"], 0.5), 0.10)
    rough = math_node("ADD", 0.46, rough_var, clamp=True)
    rough = mix_val(is_dark_panel, rough, math_node("ADD", 0.36, rough_var, clamp=True))
    rough = mix_val(is_trunks, rough, math_node("ADD", 0.50, rough_var, clamp=True))
    rough = mix_val(is_glove, rough, math_node("ADD", 0.30, rough_var, clamp=True))
    rough = mix_val(is_boot, rough, math_node("ADD", 0.28, rough_var, clamp=True))
    rough = mix_val(is_sole, rough, 0.80)
    rough = mix_val(is_collar_gold, rough, 0.22)
    rough = mix_val(is_skin, rough, math_node("ADD", 0.55, math_node("MULTIPLY", rough_var, 0.5), clamp=True))
    nt.links.new(rough, bsdf.inputs["Roughness"])

    not_skin = math_node("SUBTRACT", 1.0, is_skin, clamp=True)
    leather_mask = math_node("MAXIMUM", is_boot, is_glove, clamp=True)
    weave_height = mix_val(leather_mask, vor.outputs["Distance"], noise_fine.outputs["Fac"])
    bump_strength = math_node("MULTIPLY", not_skin, 0.14)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.0025
    nt.links.new(bump_strength, bump.inputs["Strength"])
    nt.links.new(weave_height, bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def bake_body_textures(body_obj, tex_dir):
    albedo_path = os.path.join(tex_dir, "hero_body_albedo.png")
    rough_path = os.path.join(tex_dir, "hero_body_roughness.png")
    normal_path = os.path.join(tex_dir, "hero_body_normal.png")

    if SKIP_BAKE and all(os.path.exists(p) for p in (albedo_path, rough_path, normal_path)):
        print("Reusing existing baked 1024px body textures.")
        return albedo_path, rough_path, normal_path

    while len(body_obj.data.uv_layers) > 1:
        body_obj.data.uv_layers.remove(body_obj.data.uv_layers[-1])
    body_obj.data.uv_layers[0].active = True
    body_obj.data.uv_layers[0].active_render = True

    proc_mat = build_procedural_body_material_for_bake()
    body_obj.data.materials.clear()
    body_obj.data.materials.append(proc_mat)

    set_cycles(samples=8)
    bpy.ops.object.select_all(action="DESELECT")
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj

    nt = proc_mat.node_tree
    img_node = nt.nodes.new("ShaderNodeTexImage")

    def do_bake(bake_type, filename, colorspace, pass_filter=None):
        img = bpy.data.images.new(os.path.basename(filename), width=1024, height=1024, alpha=False)
        img.colorspace_settings.name = colorspace
        img_node.image = img
        for n in nt.nodes:
            n.select = False
        img_node.select = True
        nt.nodes.active = img_node

        kwargs = {"type": bake_type, "margin": 8}
        if pass_filter:
            kwargs["pass_filter"] = pass_filter
        bpy.ops.object.bake(**kwargs)
        img.filepath_raw = filename
        img.file_format = "PNG"
        img.save()
        print(f"  Baked {bake_type} -> {filename}")

    do_bake("DIFFUSE", albedo_path, "sRGB", pass_filter={"COLOR"})
    do_bake("ROUGHNESS", rough_path, "Non-Color")
    do_bake("NORMAL", normal_path, "Non-Color")
    return albedo_path, rough_path, normal_path


def make_baked_body_material(albedo_path, rough_path, normal_path):
    mat = bpy.data.materials.new("HeroBodyPBR")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.06
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_a = nt.nodes.new("ShaderNodeTexImage")
    img_a = bpy.data.images.load(albedo_path, check_existing=True)
    img_a.colorspace_settings.name = "sRGB"
    img_a.pack()
    tex_a.image = img_a
    nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    tex_r = nt.nodes.new("ShaderNodeTexImage")
    img_r = bpy.data.images.load(rough_path, check_existing=True)
    img_r.colorspace_settings.name = "Non-Color"
    img_r.pack()
    tex_r.image = img_r
    nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    tex_n = nt.nodes.new("ShaderNodeTexImage")
    img_n = bpy.data.images.load(normal_path, check_existing=True)
    img_n.colorspace_settings.name = "Non-Color"
    img_n.pack()
    tex_n.image = img_n
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.65
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_pbr_material(name, base_color, roughness=0.45, metallic=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
    return mat


def make_eyes_material(eyes_obj):
    sclera = make_pbr_material("HeroEyeSclera", (0.92, 0.93, 0.95), roughness=0.08, metallic=0.0)
    iris = make_pbr_material("HeroEyeIris", (0.06, 0.28, 0.60), roughness=0.05, metallic=0.05)
    pupil = make_pbr_material("HeroEyePupil", (0.012, 0.015, 0.022), roughness=0.03, metallic=0.0)

    eyes_obj.data.materials.clear()
    eyes_obj.data.materials.append(sclera)
    eyes_obj.data.materials.append(iris)
    eyes_obj.data.materials.append(pupil)

    me = eyes_obj.data
    left_pts = [v.co for v in me.vertices if v.co.x > 0]
    right_pts = [v.co for v in me.vertices if v.co.x < 0]
    lc = sum(left_pts, Vector()) / max(1, len(left_pts))
    rc = sum(right_pts, Vector()) / max(1, len(right_pts))
    for poly in me.polygons:
        c = poly.center
        ec = lc if c.x >= 0 else rc
        d = (c - ec).normalized()
        if d.y < -0.952:
            poly.material_index = 2
        elif d.y < -0.82:
            poly.material_index = 1
        else:
            poly.material_index = 0


def rotate_bone_world(arm, bone_name, axis_vec, angle_deg):
    bpy.context.view_layer.update()
    pb = arm.pose.bones.get(bone_name)
    if not pb:
        return
    head = pb.head.copy()
    rot = Matrix.Rotation(math.radians(angle_deg), 4, Vector(axis_vec).normalized())
    delta = Matrix.Translation(head) @ rot @ Matrix.Translation(-head)
    pb.matrix = delta @ pb.matrix
    bpy.context.view_layer.update()


def pose_heroic_stance(arm):
    """Commanding grounded superhero power stance with clenched fists and clean limb clearance."""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")

    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"

    # Proud chest & slight heroic head turn
    rotate_bone_world(arm, "spine_01", (1, 0, 0), 2.5)
    rotate_bone_world(arm, "spine_02", (1, 0, 0), 3.0)
    rotate_bone_world(arm, "spine_03", (1, 0, 0), 2.5)
    rotate_bone_world(arm, "Head", (0, 0, 1), 5.0)
    rotate_bone_world(arm, "Head", (1, 0, 0), 3.5)

    # Strong shoulder-width stance, feet flat at z = 0
    rotate_bone_world(arm, "thigh_l", (0, 1, 0), -6.5)
    rotate_bone_world(arm, "thigh_l", (0, 0, 1), -8.0)
    rotate_bone_world(arm, "calf_l", (0, 1, 0), 6.5)

    rotate_bone_world(arm, "thigh_r", (0, 1, 0), 6.5)
    rotate_bone_world(arm, "thigh_r", (0, 0, 1), 8.0)
    rotate_bone_world(arm, "calf_r", (0, 1, 0), -6.5)

    # Broad shoulders, arms lowered cleanly with heroic silhouette clearance from hips
    rotate_bone_world(arm, "clavicle_l", (0, 1, 0), 7.0)
    rotate_bone_world(arm, "clavicle_l", (0, 0, 1), 5.0)
    rotate_bone_world(arm, "clavicle_r", (0, 1, 0), -7.0)
    rotate_bone_world(arm, "clavicle_r", (0, 0, 1), -5.0)

    rotate_bone_world(arm, "upperarm_l", (0, 1, 0), 59.0)
    rotate_bone_world(arm, "upperarm_l", (1, 0, 0), 5.0)
    rotate_bone_world(arm, "upperarm_r", (0, 1, 0), -59.0)
    rotate_bone_world(arm, "upperarm_r", (1, 0, 0), 5.0)

    rotate_bone_world(arm, "lowerarm_l", (1, 0, 0), -25.0)
    rotate_bone_world(arm, "lowerarm_l", (0, 1, 0), 14.0)
    rotate_bone_world(arm, "lowerarm_r", (1, 0, 0), -25.0)
    rotate_bone_world(arm, "lowerarm_r", (0, 1, 0), -14.0)

    rotate_bone_world(arm, "hand_l", (0, 1, 0), 6.0)
    rotate_bone_world(arm, "hand_r", (0, 1, 0), -6.0)

    # Clenched heroic fists
    for side, sgn in (("l", 1.0), ("r", -1.0)):
        for finger in ("index", "middle", "ring", "pinky"):
            rotate_bone_world(arm, f"{finger}_01_{side}", (0, 1, 0), sgn * 74.0)
            rotate_bone_world(arm, f"{finger}_02_{side}", (0, 1, 0), sgn * 84.0)
            rotate_bone_world(arm, f"{finger}_03_{side}", (0, 1, 0), sgn * 56.0)
        rotate_bone_world(arm, f"thumb_01_{side}", (1, 0, 0), 22.0)
        rotate_bone_world(arm, f"thumb_01_{side}", (0, 1, 0), sgn * 48.0)
        rotate_bone_world(arm, f"thumb_02_{side}", (0, 1, 0), sgn * 52.0)
        rotate_bone_world(arm, f"thumb_03_{side}", (0, 1, 0), sgn * 42.0)

    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()


def bake_pose_and_normalize(arm, meshes):
    """Apply pose, keep vertex groups on body for regional BVHs, scale to 1.92m and ground z=0."""
    bpy.context.view_layer.update()
    landmarks = {}
    for name in (
        "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head",
        "clavicle_l", "clavicle_r", "upperarm_l", "upperarm_r",
        "lowerarm_l", "lowerarm_r", "hand_l", "hand_r",
        "thigh_l", "thigh_r", "calf_l", "calf_r", "foot_l", "foot_r",
    ):
        pb = arm.pose.bones.get(name)
        if pb:
            landmarks[name] = {
                "head": (arm.matrix_world @ pb.head).copy(),
                "tail": (arm.matrix_world @ pb.tail).copy(),
            }

    for obj in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for mod in list(obj.modifiers):
            if mod.type == "ARMATURE":
                bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.parent = None

    bpy.data.objects.remove(arm, do_unlink=True)

    body = meshes[0]
    coords = [body.matrix_world @ v.co for v in body.data.vertices]
    min_z = min(v.z for v in coords)
    max_z = max(v.z for v in coords)
    cx = 0.5 * (min(v.x for v in coords) + max(v.x for v in coords))
    cy = 0.5 * (min(v.y for v in coords) + max(v.y for v in coords))
    scale = TARGET_HEIGHT / (max_z - min_z)

    xform = Matrix.Scale(scale, 4) @ Matrix.Translation(Vector((-cx, -cy, -min_z)))
    for obj in meshes:
        obj.data.transform(xform @ obj.matrix_world)
        obj.matrix_world = Matrix.Identity(4)
        obj.data.update()

    for k, d in landmarks.items():
        d["head"] = xform @ d["head"]
        d["tail"] = xform @ d["tail"]

    return landmarks


def build_sculpted_hair(body, head_bvh, head_center, hair_mat):
    """Full heroic swept-back hair with natural temple coverage, sideburns, and classic front wave."""
    head_verts = [v.co for v in body.data.vertices if v.co.z > head_center.z - 0.02]
    hx = sum(v.x for v in head_verts) / len(head_verts)
    hy = sum(v.y for v in head_verts) / len(head_verts)
    top_z = max(v.z for v in head_verts)
    min_y = min(v.y for v in head_verts)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=44, v_segments=28, radius=0.14)
    center = Vector((hx, hy + 0.008, top_z - 0.095))

    verts_to_del = []
    for v in bm.verts:
        d = v.co.normalized()
        # Natural hairline: sits smoothly across upper forehead, curves down around temples & sideburns
        # Forehead face zone (-Y): keep hair above d.z ~ 0.14 at center, dropping lower at temples (|d.x| > 0.55)
        if d.y < -0.22:
            # Center forehead hairline + widow's peak dip
            forehead_line = 0.16 - 0.12 * max(0.0, abs(d.x) - 0.35) - 0.03 * math.exp(-(d.x / 0.18) ** 2)
            if d.z < forehead_line:
                verts_to_del.append(v)
                continue
        # Sideburns in front of ears (|d.x| > 0.55, d.y in -0.35..-0.02) go down to d.z = -0.18
        # Ear cutout right over the ear canal (|d.x| > 0.72, d.y in -0.04..0.28, d.z < -0.02)
        if abs(d.x) > 0.70 and -0.05 < d.y < 0.30 and d.z < -0.03:
            verts_to_del.append(v)
            continue
        # Lower nape cutoff behind head
        if d.z < -0.36 - 0.12 * max(0.0, d.y):
            verts_to_del.append(v)
            continue

        probe = center + d * 0.18
        loc, norm = bvh_closest(head_bvh, probe)

        # Taper thickness smoothly near hairline & temples, fuller swept volume on top
        top_vol = max(0.0, d.z) * 0.026
        front_wave = max(0.0, -d.y) * max(0.0, d.z) * 0.015
        side_taper = 0.007 + 0.005 * max(0.0, d.z + 0.2)
        sweep = math.sin((d.x - 0.18) * 14.0 + d.y * 5.0) * 0.004 * max(0.0, d.z + 0.2)
        part_groove = -0.006 * math.exp(-((d.x - 0.28) / 0.10) ** 2) * max(0.0, d.z)
        thick = side_taper + top_vol + front_wave + sweep + part_groove
        v.co = loc + norm * thick

    bmesh.ops.delete(bm, geom=verts_to_del, context="VERTS")
    loose = [v for v in bm.verts if len(v.link_faces) == 0]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")

    me = bpy.data.meshes.new("HairMesh")
    bm.to_mesh(me)
    bm.free()
    hair = bpy.data.objects.new("Hair", me)
    bpy.context.collection.objects.link(hair)
    hair.data.materials.append(hair_mat)

    sol = hair.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.009
    sol.offset = -1.0
    sub = hair.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1

    bpy.ops.object.select_all(action="DESELECT")
    hair.select_set(True)
    bpy.context.view_layer.objects.active = hair
    bpy.ops.object.modifier_apply(modifier="Solidify")
    bpy.ops.object.modifier_apply(modifier="Subsurf")

    # Iconic superhero forehead curl lock
    bm_curl = bmesh.new()
    curl_pts = [
        Vector((hx - 0.010, min_y + 0.014, top_z - 0.036)),
        Vector((hx + 0.004, min_y + 0.002, top_z - 0.046)),
        Vector((hx + 0.011, min_y - 0.004, top_z - 0.058)),
        Vector((hx + 0.004, min_y - 0.003, top_z - 0.068)),
        Vector((hx - 0.006, min_y + 0.001, top_z - 0.064)),
    ]
    radii = [0.0085, 0.0075, 0.006, 0.0042, 0.002]
    rings = []
    segs = 10
    for i, (pt, r) in enumerate(zip(curl_pts, radii)):
        t = (curl_pts[min(i + 1, len(curl_pts) - 1)] - curl_pts[max(i - 1, 0)]).normalized()
        ref = Vector((0, -1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
        u = t.cross(ref).normalized()
        w = t.cross(u).normalized()
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            ring.append(bm_curl.verts.new(pt + u * (math.cos(a) * r) + w * (math.sin(a) * r * 0.7)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            s1 = (s + 1) % segs
            bm_curl.faces.new((rings[i][s], rings[i][s1], rings[i + 1][s1], rings[i + 1][s]))
    bm_curl.faces.new(rings[-1])
    bm_curl.faces.new(list(reversed(rings[0])))

    me_curl = bpy.data.meshes.new("CurlMesh")
    bm_curl.to_mesh(me_curl)
    bm_curl.free()
    curl_obj = bpy.data.objects.new("HairCurl", me_curl)
    bpy.context.collection.objects.link(curl_obj)
    curl_obj.data.materials.append(hair_mat)

    bpy.ops.object.select_all(action="DESELECT")
    hair.select_set(True)
    curl_obj.select_set(True)
    bpy.context.view_layer.objects.active = hair
    bpy.ops.object.join()
    clean_mesh(hair)
    return hair


def build_domino_mask(head_bvh, eyes_obj, mask_mat):
    """Sleek mirror-smooth superhero domino mask with crisp eye cutouts over the real eyes."""
    eye_verts = [v.co for v in eyes_obj.data.vertices]
    left_eye = [v for v in eye_verts if v.x > 0]
    right_eye = [v for v in eye_verts if v.x < 0]
    lc = sum(left_eye, Vector()) / len(left_eye)
    rc = sum(right_eye, Vector()) / len(right_eye)
    mid = 0.5 * (lc + rc)
    eye_sep = (lc - rc).length * 0.5
    x_ax = (lc - rc).normalized()
    z_ax = Vector((0, 0, 1))
    y_ax = x_ax.cross(z_ax).normalized()
    if y_ax.y > 0:
        y_ax = -y_ax
    z_ax = y_ax.cross(x_ax).normalized()

    # Sample clean reference front surface at nose bridge & temples so sockets never dent the mask
    nose_pt, _ = bvh_closest(head_bvh, mid + y_ax * 0.08)
    base_forward = (nose_pt - mid).dot(y_ax)

    bm = bmesh.new()
    nu, nv = 32, 14
    grid = {}
    for iu in range(nu + 1):
        u = (iu / nu) * 2.0 - 1.0
        for iv in range(nv + 1):
            v = (iv / nv) * 2.0 - 1.0
            ax = abs(u)
            half_w = eye_sep * 2.40
            x_local = u * half_w
            # Clean classic heroic domino mask outline
            top_h = 0.023 + 0.010 * math.sin(min(1.0, ax * 1.12) * math.pi * 0.72) - 0.008 * max(0.0, ax - 0.78)
            bot_h = -0.017 - 0.004 * math.exp(-((ax - 0.52) / 0.30) ** 2) + 0.013 * max(0.0, ax - 0.62)
            if ax < 0.20:
                bot_h -= 0.007 * (1.0 - ax / 0.20)
            z_local = bot_h + (v + 1.0) * 0.5 * (top_h - bot_h)

            # Smooth almond eye cutouts centered right on the pupils
            in_eye = False
            for sx in (-1.0, 1.0):
                ex = (x_local - sx * eye_sep) / 0.0215
                ez = (z_local - 0.0005) / 0.0115
                if ex * ex + ez * ez < 1.0:
                    in_eye = True
            if in_eye:
                continue

            # Smooth parametric cylindrical face wrap (never dips into hollow eye sockets!)
            cyl_fwd = base_forward + 0.006 - (x_local * x_local) * 5.2 - (z_local * z_local) * 2.5
            # Slight sculpted nose-bridge protrusion at center
            nose_bump = 0.0055 * math.exp(-(x_local / 0.014) ** 2) * max(0.0, 0.5 - v * 0.5)
            param_pt = mid + x_ax * x_local + z_ax * z_local + y_ax * (cyl_fwd + nose_bump)
            # Only push outward if the real skin surface sticks out past the smooth visor
            surf_pt, surf_n = bvh_closest(head_bvh, param_pt)
            if (surf_pt - mid).dot(y_ax) + 0.004 > (param_pt - mid).dot(y_ax):
                param_pt = surf_pt + y_ax * 0.0045
            grid[(iu, iv)] = bm.verts.new(param_pt)

    for iu in range(nu):
        for iv in range(nv):
            corners = [grid.get((iu, iv)), grid.get((iu + 1, iv)), grid.get((iu + 1, iv + 1)), grid.get((iu, iv + 1))]
            if all(corners):
                bm.faces.new(corners)

    me = bpy.data.meshes.new("MaskMesh")
    bm.to_mesh(me)
    bm.free()
    mask = bpy.data.objects.new("Mask", me)
    bpy.context.collection.objects.link(mask)
    mask.data.materials.append(mask_mat)

    sol = mask.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.004
    sol.offset = 0.0
    sub = mask.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1

    bpy.ops.object.select_all(action="DESELECT")
    mask.select_set(True)
    bpy.context.view_layer.objects.active = mask
    bpy.ops.object.modifier_apply(modifier="Solidify")
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    clean_mesh(mask)
    return mask


def build_chest_emblem(torso_bvh, chest_z, gold_mat, crimson_mat):
    """Razor-crisp 3D pentagonal superhero shield crest + faceted gold 5-point star on smooth chest curvature."""
    # Sample maximum chest prominence across the pectoral arc so the smooth curved emblem sits
    # flush without ever sinking into the central sternum valley!
    samples = []
    for sx in (-0.09, -0.045, 0.0, 0.045, 0.09):
        for dz in (-0.07, 0.0, 0.06):
            loc, _ = bvh_closest(torso_bvh, Vector((sx, -0.45, chest_z + dz)))
            samples.append(loc)
    min_y_chest = min(p.y for p in samples)

    def chest_curved_pt(x, dz, layer_offset):
        # Smooth heroic pectoral curvature: arcs gently back along X and slightly tilts with upper chest
        y_surf = min_y_chest + 1.15 * (x * x) + 0.55 * (dz * dz) + 0.08 * dz
        return Vector((x, y_surf - layer_offset, chest_z + dz))

    def make_layered_poly(name, pts_2d, offset, thickness, mat, dome=0.003, flat_shade=False):
        bm = bmesh.new()
        cx = sum(p[0] for p in pts_2d) / len(pts_2d)
        cz = sum(p[1] for p in pts_2d) / len(pts_2d)
        front_ring = [bm.verts.new(chest_curved_pt(px, pz, offset + thickness)) for px, pz in pts_2d]
        back_ring = [bm.verts.new(chest_curved_pt(px, pz, offset)) for px, pz in pts_2d]
        fc = bm.verts.new(chest_curved_pt(cx, cz, offset + thickness + dome))
        bc = bm.verts.new(chest_curved_pt(cx, cz, offset))

        m = len(pts_2d)
        for i in range(m):
            i1 = (i + 1) % m
            bm.faces.new((fc, front_ring[i], front_ring[i1]))
            bm.faces.new((bc, back_ring[i1], back_ring[i]))
            bm.faces.new((back_ring[i], front_ring[i], front_ring[i1], back_ring[i1]))

        me = bpy.data.meshes.new(name + "Mesh")
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(mat)
        clean_mesh(obj, merge_dist=0.0001)
        if flat_shade:
            for p in obj.data.polygons:
                p.use_smooth = False
        return obj

    # Classic bold superhero shield (~25 cm wide x 21 cm tall)
    outer_shield = [
        (-0.098, 0.090),
        (0.098, 0.090),
        (0.128, 0.040),
        (0.0, -0.118),
        (-0.128, 0.040),
    ]
    inner_shield = [(x * 0.82, z * 0.82 + 0.005) for x, z in outer_shield]

    # Crisp 5-point heroic star inside the crimson shield
    star_pts = []
    for i in range(10):
        a = math.pi * 0.5 + (i / 10.0) * math.tau
        r = 0.068 if i % 2 == 0 else 0.028
        star_pts.append((math.cos(a) * r, math.sin(a) * r + 0.006))

    # Layer strictly back-to-front so zero overlap/submersion can happen!
    outer = make_layered_poly("ChestShieldGold", outer_shield, 0.001, 0.011, gold_mat, dome=0.002, flat_shade=True)
    inner = make_layered_poly("ChestShieldCrimson", inner_shield, 0.011, 0.007, crimson_mat, dome=0.002, flat_shade=False)
    star = make_layered_poly("ChestStarGold", star_pts, 0.018, 0.007, gold_mat, dome=0.007, flat_shade=True)

    bpy.ops.object.select_all(action="DESELECT")
    outer.select_set(True)
    inner.select_set(True)
    star.select_set(True)
    bpy.context.view_layer.objects.active = outer
    bpy.ops.object.join()
    outer.name = "ChestEmblem"
    return outer


def build_utility_belt(torso_bvh, belt_z, gold_mat, crimson_mat, dark_mat):
    """Uninterrupted gold armored utility belt + central buckle + 6 aligned hip pouches."""
    bm = bmesh.new()
    segs = 48
    rows = 5
    belt_h = 0.064
    rings = []
    for ir in range(rows):
        t = (ir / (rows - 1)) * 2.0 - 1.0
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            front_f = max(0.0, -math.sin(a))
            z = belt_z + t * (belt_h * 0.5) - front_f * 0.014
            d = Vector((math.cos(a), math.sin(a), 0.0))
            loc, _ = bvh_closest(torso_bvh, Vector((d.x * 0.45, d.y * 0.45, z)))
            ring.append(bm.verts.new(Vector((loc.x, loc.y, z)) + d * 0.011))
        rings.append(ring)

    for ir in range(rows - 1):
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((rings[ir][s], rings[ir][s1], rings[ir + 1][s1], rings[ir + 1][s]))

    me = bpy.data.meshes.new("BeltStrapMesh")
    bm.to_mesh(me)
    bm.free()
    belt = bpy.data.objects.new("Belt", me)
    bpy.context.collection.objects.link(belt)
    belt.data.materials.append(gold_mat)

    sol = belt.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.016
    sol.offset = 1.0
    bev = belt.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.0025
    bev.segments = 2

    bpy.ops.object.select_all(action="DESELECT")
    belt.select_set(True)
    bpy.context.view_layer.objects.active = belt
    bpy.ops.object.modifier_apply(modifier="Solidify")
    bpy.ops.object.modifier_apply(modifier="Bevel")
    clean_mesh(belt)

    parts = [belt]

    # Central sculpted beveled gold buckle with crimson core inset
    front_loc, _ = bvh_closest(torso_bvh, Vector((0.0, -0.45, belt_z - 0.014)))
    out_n = Vector((0.0, -1.0, 0.0))
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=front_loc + out_n * 0.025)
    buckle = bpy.context.active_object
    buckle.scale = (0.096, 0.024, 0.078)
    bpy.ops.object.transform_apply(scale=True)
    bev = buckle.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.009
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier="Bevel")
    buckle.data.materials.append(gold_mat)
    clean_mesh(buckle)
    parts.append(buckle)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=front_loc + out_n * 0.032)
    buckle_core = bpy.context.active_object
    buckle_core.scale = (0.056, 0.014, 0.044)
    bpy.ops.object.transform_apply(scale=True)
    bev2 = buckle_core.modifiers.new("Bevel", "BEVEL")
    bev2.width = 0.005
    bev2.segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")
    buckle_core.data.materials.append(crimson_mat)
    clean_mesh(buckle_core)
    parts.append(buckle_core)

    # 6 symmetric tactical hip pouches cleanly centered on the belt band
    for side in (-1.0, 1.0):
        for deg, mat_use in ((-55, gold_mat), (-24, dark_mat), (12, gold_mat)):
            ang = math.radians(deg) if side > 0 else math.pi - math.radians(deg)
            front_f = max(0.0, -math.sin(ang))
            pz = belt_z - front_f * 0.014
            hn = Vector((math.cos(ang), math.sin(ang), 0.0)).normalized()
            loc, _ = bvh_closest(torso_bvh, Vector((hn.x * 0.45, hn.y * 0.45, pz)))
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=Vector((loc.x, loc.y, pz)) + hn * 0.026)
            pouch = bpy.context.active_object
            pouch.scale = (0.038, 0.022, 0.060)
            bpy.ops.object.transform_apply(scale=True)
            rot_q = Vector((0, 1, 0)).rotation_difference(hn)
            pouch.rotation_euler = rot_q.to_euler()
            bev_p = pouch.modifiers.new("Bevel", "BEVEL")
            bev_p.width = 0.005
            bev_p.segments = 2
            bpy.ops.object.modifier_apply(modifier="Bevel")
            pouch.data.materials.append(mat_use)
            clean_mesh(pouch)
            parts.append(pouch)

    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = belt
    bpy.ops.object.join()
    belt.name = "Belt"
    return belt


def build_limb_cuffs(arm_bvhs, calf_bvhs, landmarks, crimson_mat, gold_mat):
    """Sleek forearm gauntlets & V-cut boot cuffs snapped ONLY to their own limb BVHTree!"""
    gauntlet_parts = []
    for side in ("l", "r"):
        bvh = arm_bvhs[side]
        elb = landmarks[f"lowerarm_{side}"]["head"]
        wri = landmarks[f"hand_{side}"]["head"]
        axis = (wri - elb).normalized()
        ref = Vector((0, 1, 0)) if abs(axis.y) < 0.9 else Vector((1, 0, 0))
        u_ax = axis.cross(ref).normalized()
        v_ax = axis.cross(u_ax).normalized()

        # Fitted armored forearm bracer cuff (sleek 6-10mm flare, zero distortion)
        bm = bmesh.new()
        segs = 28
        t_vals = (0.12, 0.25, 0.50, 0.78)
        flares = (0.011, 0.007, 0.005, 0.004)
        rings = []
        for t, fl in zip(t_vals, flares):
            center = elb.lerp(wri, t)
            ring = []
            for s in range(segs):
                a = (s / segs) * math.tau
                d = u_ax * math.cos(a) + v_ax * math.sin(a)
                loc, norm = bvh_closest(bvh, center + d * 0.14)
                ring.append(bm.verts.new(loc + d * fl))
            rings.append(ring)
        for ir in range(len(rings) - 1):
            for s in range(segs):
                s1 = (s + 1) % segs
                bm.faces.new((rings[ir][s], rings[ir][s1], rings[ir + 1][s1], rings[ir + 1][s]))

        me = bpy.data.meshes.new(f"Gauntlet_{side}")
        bm.to_mesh(me)
        bm.free()
        g = bpy.data.objects.new(f"Gauntlet_{side}", me)
        bpy.context.collection.objects.link(g)
        g.data.materials.append(crimson_mat)
        sol = g.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = 0.007
        sol.offset = 1.0
        bpy.ops.object.select_all(action="DESELECT")
        g.select_set(True)
        bpy.context.view_layer.objects.active = g
        bpy.ops.object.modifier_apply(modifier="Solidify")
        clean_mesh(g)
        gauntlet_parts.append(g)

        # Brushed gold trim rim at top of gauntlet
        bm_r = bmesh.new()
        r_rings = []
        for t in (0.10, 0.20):
            center = elb.lerp(wri, t)
            ring = []
            for s in range(segs):
                a = (s / segs) * math.tau
                d = u_ax * math.cos(a) + v_ax * math.sin(a)
                loc, _ = bvh_closest(bvh, center + d * 0.14)
                ring.append(bm_r.verts.new(loc + d * 0.015))
            r_rings.append(ring)
        for s in range(segs):
            s1 = (s + 1) % segs
            bm_r.faces.new((r_rings[0][s], r_rings[0][s1], r_rings[1][s1], r_rings[1][s]))
        me_r = bpy.data.meshes.new(f"GauntletTrim_{side}")
        bm_r.to_mesh(me_r)
        bm_r.free()
        gt = bpy.data.objects.new(f"GauntletTrim_{side}", me_r)
        bpy.context.collection.objects.link(gt)
        gt.data.materials.append(gold_mat)
        sol_r = gt.modifiers.new("Solidify", "SOLIDIFY")
        sol_r.thickness = 0.007
        sol_r.offset = 1.0
        bpy.ops.object.select_all(action="DESELECT")
        gt.select_set(True)
        bpy.context.view_layer.objects.active = gt
        bpy.ops.object.modifier_apply(modifier="Solidify")
        clean_mesh(gt)
        gauntlet_parts.append(gt)

    bpy.ops.object.select_all(action="DESELECT")
    for p in gauntlet_parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = gauntlet_parts[0]
    bpy.ops.object.join()
    gauntlets = gauntlet_parts[0]
    gauntlets.name = "Gauntlets"

    # Twin heroic gold V-cut boot cuffs snapped ONLY to their own calf BVHTree!
    boot_parts = []
    for side in ("l", "r"):
        bvh = calf_bvhs[side]
        knee = landmarks[f"calf_{side}"]["head"]
        ank = landmarks[f"foot_{side}"]["head"]
        cuff_z = ank.z + (knee.z - ank.z) * 0.78
        center_xy = ank.lerp(knee, 0.78)

        bm = bmesh.new()
        segs = 32
        rings = []
        for dz, off in ((-0.036, 0.004), (-0.010, 0.007), (0.016, 0.010)):
            ring = []
            for s in range(segs):
                a = (s / segs) * math.tau
                front = max(0.0, -math.sin(a)) ** 1.6
                z = cuff_z + dz + front * 0.036
                d = Vector((math.cos(a), math.sin(a), 0.0))
                loc, _ = bvh_closest(bvh, Vector((center_xy.x, center_xy.y, z)) + d * 0.18)
                ring.append(bm.verts.new(loc + d * off))
            rings.append(ring)
        for ir in range(len(rings) - 1):
            for s in range(segs):
                s1 = (s + 1) % segs
                bm.faces.new((rings[ir][s], rings[ir][s1], rings[ir + 1][s1], rings[ir + 1][s]))

        me = bpy.data.meshes.new(f"BootCuff_{side}")
        bm.to_mesh(me)
        bm.free()
        bc = bpy.data.objects.new(f"BootCuff_{side}", me)
        bpy.context.collection.objects.link(bc)
        bc.data.materials.append(gold_mat)
        sol = bc.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = 0.008
        sol.offset = 1.0
        bpy.ops.object.select_all(action="DESELECT")
        bc.select_set(True)
        bpy.context.view_layer.objects.active = bc
        bpy.ops.object.modifier_apply(modifier="Solidify")
        clean_mesh(bc)
        boot_parts.append(bc)

    bpy.ops.object.select_all(action="DESELECT")
    for p in boot_parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = boot_parts[0]
    bpy.ops.object.join()
    boot_cuffs = boot_parts[0]
    boot_cuffs.name = "BootCuffs"
    return gauntlets, boot_cuffs


def build_flowing_cape(body, torso_bvh, landmarks, cape_mat, gold_mat):
    """Lush flowing crimson cape anchored cleanly at the twin gold shoulder clasps & back collar."""
    neck = landmarks["neck_01"]["head"]
    sh_l = landmarks["upperarm_l"]["head"]
    sh_r = landmarks["upperarm_r"]["head"]

    collar_z = neck.z + 0.004
    shoulder_w = abs(sh_l.x - sh_r.x) * 0.5 + 0.048

    bm = bmesh.new()
    nu = 28
    nv = 24
    grid = []

    for iv in range(nv + 1):
        v = iv / nv
        row = []
        for iu in range(nu + 1):
            u = (iu / nu) * 2.0 - 1.0

            if v <= 0.20:
                # Smoothly blended shoulder mantle from gold clasps over upper back (no sharp shoulder corners)
                t = v / 0.20
                ts = t * t * (3.0 - 2.0 * t)  # smoothstep
                clasp_x = 0.148
                x = u * (clasp_x + (shoulder_w - clasp_x) * ts)
                y_top = 0.090 - 0.125 * (u * u)
                y_end = 0.165 + (1.0 - u * u) * 0.030
                y = y_top * (1.0 - ts) + y_end * ts
                z_top = collar_z + 0.004 - 0.032 * (u * u)
                z_end = collar_z - 0.115 - 0.015 * (u * u)
                z = z_top * (1.0 - ts) + z_end * ts

                loc, norm = bvh_closest(torso_bvh, Vector((x, y, z)))
                # Blend from surface-hugging near clasps to clean hanging drape at v=0.20
                surf_p = loc + norm * (0.011 + 0.014 * ts)
                hang_p = Vector((x, max(y, loc.y + 0.025), z))
                p = surf_p.lerp(hang_p, ts)
                if abs(u) < 0.55:
                    p.y = max(p.y, 0.080 + ts * 0.080)
            else:
                t = (v - 0.20) / 0.80
                half_w = shoulder_w + 0.36 * (t ** 1.06)
                breeze_x = 0.07 * (t ** 1.7)
                x = u * half_w + breeze_x

                scallop = 0.028 * math.cos(u * math.pi * 2.0) * (t ** 2)
                z = (collar_z - 0.115) * (1.0 - t) + 0.22 * t + scallop

                pleat_a = math.sin(u * math.pi * 3.5 + 0.3) * 0.050 * (t ** 0.85)
                pleat_b = math.sin(u * math.pi * 7.0 - 0.6) * 0.018 * (t ** 1.1)
                arch_back = 0.165 + 0.25 * (t ** 1.25) + (1.0 - u * u) * 0.030 * (1.0 - 0.3 * t)
                y = arch_back + pleat_a + pleat_b

                cand = Vector((x, y, z))
                hit, loc, _n, _i = body.closest_point_on_mesh(cand)
                if hit and cand.y < loc.y + 0.028 and abs(cand.x - loc.x) < 0.26:
                    cand.y = loc.y + 0.028
                p = cand

            row.append(bm.verts.new(p))
        grid.append(row)

    for iv in range(nv):
        for iu in range(nu):
            bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))

    me = bpy.data.meshes.new("CapeMesh")
    bm.to_mesh(me)
    bm.free()
    cape = bpy.data.objects.new("Cape", me)
    bpy.context.collection.objects.link(cape)
    cape.data.materials.append(cape_mat)

    sub = cape.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    sol = cape.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.008
    sol.offset = 0.5

    bpy.ops.object.select_all(action="DESELECT")
    cape.select_set(True)
    bpy.context.view_layer.objects.active = cape
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    bpy.ops.object.modifier_apply(modifier="Solidify")
    clean_mesh(cape)

    # Twin brushed-gold circular superhero shoulder clasps anchoring the cape corners
    clasp_parts = [cape]
    for sx in (-1.0, 1.0):
        loc, norm = bvh_closest(torso_bvh, Vector((sx * 0.148, -0.055, collar_z - 0.030)))
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.025, depth=0.012, location=loc + norm * 0.015)
        clasp = bpy.context.active_object
        rot_q = Vector((0, 0, 1)).rotation_difference(norm.normalized())
        clasp.rotation_euler = rot_q.to_euler()
        bev = clasp.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.0035
        bev.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
        clasp.data.materials.append(gold_mat)
        clean_mesh(clasp)
        clasp_parts.append(clasp)

    bpy.ops.object.select_all(action="DESELECT")
    for p in clasp_parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = cape
    bpy.ops.object.join()
    cape.name = "Cape"
    return cape


def render_studio_previews(out_dir):
    set_cycles(samples=32)
    scene = bpy.context.scene
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.045, 0.052, 0.068, 1.0)
        bg.inputs["Strength"].default_value = 0.8

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=3.5, depth=0.02, location=(0, 0, -0.01))
    floor = bpy.context.active_object
    floor.name = "_PreviewFloor"
    floor.data.materials.append(make_pbr_material("_StudioFloor", (0.12, 0.13, 0.15), roughness=0.72))

    def add_area(name, loc, target, energy, size, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return lo

    lights = [
        add_area("_KeyLight", (-2.6, -2.6, 2.8), (0, 0, 1.0), 260, 2.2, (1.0, 0.96, 0.90)),
        add_area("_FillLight", (2.8, -2.2, 2.0), (0, 0, 1.0), 115, 2.6, (0.85, 0.92, 1.0)),
        add_area("_RimLight", (0.8, 2.8, 2.5), (0, 0, 1.1), 240, 1.6, (1.0, 0.88, 0.72)),
    ]

    cam_data = bpy.data.cameras.new("_PreviewCam")
    cam_data.lens = 85.0
    cam = bpy.data.objects.new("_PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("preview_front.png", (0.0, -5.1, 1.05), (0.0, 0.0, 0.96)),
        ("preview_34.png", (-2.9, -4.1, 1.20), (0.0, 0.0, 0.98)),
        ("preview_back.png", (0.4, 5.0, 1.10), (0.0, 0.0, 0.96)),
        ("preview_closeup.png", (-0.55, -1.78, 1.64), (0.0, 0.0, 1.54)),
    ]
    for fname, pos, tgt in views:
        cam.location = Vector(pos)
        cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out_dir, fname)
        bpy.ops.render.render(write_still=True)
        print(f"  Rendered studio preview: {scene.render.filepath}")

    for obj in [floor, cam, *lights]:
        bpy.data.objects.remove(obj, do_unlink=True)
    scene.world = None


def export_web_glbs(hero_objects):
    bpy.ops.object.select_all(action="DESELECT")
    total_tris = 0
    min_pt = Vector((1e9, 1e9, 1e9))
    max_pt = Vector((-1e9, -1e9, -1e9))

    for obj in hero_objects:
        obj.select_set(True)
        tris, boundary, non_manifold = mesh_diagnostics(obj)
        total_tris += tris
        for v in obj.data.vertices:
            w = obj.matrix_world @ v.co
            min_pt.x = min(min_pt.x, w.x); max_pt.x = max(max_pt.x, w.x)
            min_pt.y = min(min_pt.y, w.y); max_pt.y = max(max_pt.y, w.y)
            min_pt.z = min(min_pt.z, w.z); max_pt.z = max(max_pt.z, w.z)
        print(f"  Part {obj.name:14s}: tris={tris:6d}, boundary_edges={boundary:4d}, non_manifold={non_manifold:4d}")

    size = max_pt - min_pt
    print(f"=== HERO TOTALS ===")
    print(f"  Total triangles : {total_tris}")
    print(f"  World bbox min  : ({min_pt.x:+.4f}, {min_pt.y:+.4f}, {min_pt.z:+.4f})")
    print(f"  World bbox max  : ({max_pt.x:+.4f}, {max_pt.y:+.4f}, {max_pt.z:+.4f})")
    print(f"  Overall size (m): W={size.x:.3f} D={size.y:.3f} H={size.z:.3f}")

    os.makedirs(os.path.dirname(OUT_GLB_DRACO), exist_ok=True)

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB_RAW,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=False,
    )

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB_DRACO,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )

    raw_kb = os.path.getsize(OUT_GLB_RAW) / 1024
    draco_kb = os.path.getsize(OUT_GLB_DRACO) / 1024
    print(f"  Uncompressed GLB: {raw_kb:.1f} KB ({OUT_GLB_RAW})")
    print(f"  Draco web GLB   : {draco_kb:.1f} KB ({OUT_GLB_DRACO})")


def main():
    os.makedirs(WORK_DIR, exist_ok=True)
    clear_scene()

    print("1. Importing sculpted CC0 base character...")
    bpy.ops.import_scene.gltf(filepath=BASE_GLB)
    if "Icosphere" in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects["Icosphere"], do_unlink=True)

    arm = bpy.data.objects["Armature"]
    body = bpy.data.objects["SuperHero_Male"]
    eyes = bpy.data.objects["Eyes"]
    brows = bpy.data.objects["Eyebrows"]

    body.name = "Body"
    clean_mesh(body)
    clean_mesh(eyes)
    clean_mesh(brows)

    print("2. Baking 1024x1024 procedural PBR maps in T-pose...")
    albedo_p, rough_p, normal_p = bake_body_textures(body, WORK_DIR)
    body_mat = make_baked_body_material(albedo_p, rough_p, normal_p)
    body.data.materials.clear()
    body.data.materials.append(body_mat)

    make_eyes_material(eyes)
    brow_mat = make_pbr_material("HeroBrows", (0.022, 0.017, 0.015), roughness=0.72)
    brows.data.materials.clear()
    brows.data.materials.append(brow_mat)

    print("3. Posing 65-joint armature into heroic guardian stance...")
    pose_heroic_stance(arm)
    landmarks = bake_pose_and_normalize(arm, [body, eyes, brows])

    print("4. Building per-region BVHTrees & fitted superhero gear...")
    head_bvh = build_region_bvhtree(body, ("Head", "neck_01"))
    torso_bvh = build_region_bvhtree(body, ("pelvis", "spine_", "clavicle_", "neck_01"))
    arm_bvhs = {
        "l": build_region_bvhtree(body, ("lowerarm_l", "hand_l")),
        "r": build_region_bvhtree(body, ("lowerarm_r", "hand_r")),
    }
    calf_bvhs = {
        "l": build_region_bvhtree(body, ("calf_l", "foot_l")),
        "r": build_region_bvhtree(body, ("calf_r", "foot_r")),
    }
    # Clear vertex groups after building regional BVHs for clean static export
    for obj in (body, eyes, brows):
        obj.vertex_groups.clear()

    hair_mat = make_pbr_material("HeroHair", (0.016, 0.012, 0.011), roughness=0.48, metallic=0.04)
    mask_mat = make_pbr_material("HeroMask", (0.022, 0.030, 0.052), roughness=0.26, metallic=0.22, coat=0.35)
    gold_mat = make_pbr_material("HeroGold", (0.86, 0.56, 0.09), roughness=0.22, metallic=0.90)
    crimson_mat = make_pbr_material("HeroCrimsonArmor", (0.42, 0.016, 0.024), roughness=0.32, metallic=0.14, coat=0.25)
    cape_mat = make_pbr_material("HeroCapeCloth", (0.36, 0.012, 0.018), roughness=0.64, metallic=0.02)
    dark_mat = make_pbr_material("HeroTacticalDark", (0.025, 0.032, 0.048), roughness=0.36, metallic=0.45)

    hair = build_sculpted_hair(body, head_bvh, landmarks["Head"]["head"], hair_mat)
    mask = build_domino_mask(head_bvh, eyes, mask_mat)
    chest_z = 0.5 * (landmarks["spine_03"]["head"].z + landmarks["spine_03"]["tail"].z) - 0.015
    emblem = build_chest_emblem(torso_bvh, chest_z, gold_mat, crimson_mat)
    belt_z = landmarks["pelvis"]["tail"].z - 0.010
    belt = build_utility_belt(torso_bvh, belt_z, gold_mat, crimson_mat, dark_mat)
    gauntlets, boot_cuffs = build_limb_cuffs(arm_bvhs, calf_bvhs, landmarks, crimson_mat, gold_mat)
    cape = build_flowing_cape(body, torso_bvh, landmarks, cape_mat, gold_mat)

    hero_objects = [body, eyes, brows, hair, mask, emblem, belt, gauntlets, boot_cuffs, cape]
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK_DIR, "superhero.blend"))

    print("5. Rendering 768px 3-point studio previews...")
    render_studio_previews(WORK_DIR)

    print("6. Exporting web GLBs (uncompressed & Draco-compressed)...")
    export_web_glbs(hero_objects)
    print("Done!")


if __name__ == "__main__":
    main()

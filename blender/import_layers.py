"""Import schema-2 native layers as a real parented Blender object hierarchy.

SPDX-License-Identifier: MIT
Copyright (c) 2026 FallingEpiphany
Run this script in Blender, or use --python import_layers.py -- layers.json --output scene.blend.
"""

import argparse
import colorsys
from contextlib import contextmanager
import json
import math
from pathlib import Path
import re
import struct
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, is_zipfile

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector


def number(value):
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
    ):
        raise ValueError(f"Expected a finite number, got {value!r}")
    return float(value)


def set_enum(owner, property_name, value):
    # Context-dependent enums can under-report through RNA in background mode.
    choices = [
        item.identifier for item in owner.bl_rna.properties[property_name].enum_items
    ]
    try:
        setattr(owner, property_name, value)
    except TypeError as error:
        raise ValueError(
            f"{property_name}: {value!r}; choices {choices}; {error}"
        ) from error


def asset_name(layer):
    name = layer["texture"]["file"]
    if not isinstance(name, str) or not re.fullmatch(
        r"(?:layers/layer-\d+|fragments/fragment-\d+)\.png", name
    ):
        raise ValueError(f"Invalid declared PNG path: {name!r}")
    return name


@contextmanager
def capture_files(source):
    source = Path(source).resolve()
    if source.is_dir():
        source = source / "layers.json"
    if is_zipfile(source):
        with TemporaryDirectory(prefix="html2layers-") as temporary, ZipFile(
            source
        ) as archive:
            folder = Path(temporary)
            data = json.loads(archive.read("layers.json").decode("utf-8-sig"))
            validate_tree(data)
            for layer in data["layers"]:
                name = asset_name(layer)
                destination = folder / name
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(archive.read(name))
            for fragment in validate_fragments(data):
                for name in fragment_files(fragment):
                    destination = folder / name
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    destination.write_bytes(archive.read(name))
            yield data, folder
    else:
        data = json.loads(source.read_text(encoding="utf-8-sig"))
        validate_tree(data)
        yield data, source.parent


def validate_tree(data):
    if data.get("schema") != "html2layers/2":
        raise ValueError("The current importer requires html2layers/2 / layers.json")
    if not isinstance(data.get("layers"), list) or not data["layers"]:
        raise ValueError("The capture must contain layers")
    layers = {}
    for layer in data["layers"]:
        identifier = layer.get("id")
        if not isinstance(identifier, str) or not identifier or identifier in layers:
            raise ValueError("Layer IDs must be unique nonempty strings")
        layers[identifier] = layer
        asset_name(layer)
    visited, active = set(), set()

    def visit(identifier):
        if identifier in active:
            raise ValueError("Layer parent cycle")
        if identifier in visited:
            return
        active.add(identifier)
        parent = layers[identifier].get("parentId")
        if parent is not None:
            if parent not in layers:
                raise ValueError(f"Missing parent: {parent}")
            visit(parent)
        active.remove(identifier)
        visited.add(identifier)

    for identifier in layers:
        visit(identifier)
    return layers


def fragment_files(fragment):
    paths = []
    for key, extension in (("vector", "svg"), ("raster", "png")):
        asset = fragment.get(key)
        if asset:
            name = asset.get("file")
            if not isinstance(name, str) or not re.fullmatch(
                r"fragments/fragment-\d+\." + extension, name
            ):
                raise ValueError(f"Invalid fragment asset path: {name!r}")
            paths.append(name)
    return paths


def validate_fragments(data, require_rasters=False):
    collection = data.get("fragments")
    if collection is None:
        if require_rasters:
            raise ValueError(
                "Capture with fragments: {raster: true} before choosing fragments"
            )
        return []
    if collection.get("schema") != "html2layers/fragments/1" or not isinstance(
        collection.get("items"), list
    ):
        raise ValueError("Unsupported fragment collection")
    ids = {layer["id"] for layer in data["layers"]}
    parents = set(ids)
    for index, fragment in enumerate(collection["items"]):
        identifier = fragment.get("id")
        if (
            not isinstance(identifier, str)
            or not re.fullmatch(r"fragment-\d+", identifier)
            or identifier in ids
        ):
            raise ValueError("Fragment IDs must be unique")
        ids.add(identifier)
        if fragment.get("order") != index or fragment.get("parentId") not in parents:
            raise ValueError("Fragment order/parent does not match logical flow")
        fragment_files(fragment)
        if require_rasters and fragment.get("rendered"):
            if not fragment.get("raster") or not fragment.get("geometry", {}).get(
                "ownerLocalRect"
            ):
                raise ValueError(
                    "The Blender fragment consumer requires native raster crops; request fragments: {raster: true}"
                )
    return collection["items"]


def angle(value):
    match = re.fullmatch(
        r"([+-]?(?:\d*\.)?\d+(?:[eE][+-]?\d+)?)(deg|rad|grad|turn)", value
    )
    if not match:
        raise ValueError(f"Unsupported rotation: {value}")
    return (
        float(match[1])
        * {"deg": math.pi / 180, "rad": 1, "grad": math.pi / 200, "turn": 2 * math.pi}[
            match[2]
        ]
    )


def css_linear(effect):
    if effect.get("perspective", "none") != "none":
        raise ValueError(
            "Perspective needs a separate consumer; this importer supports 2D affine layout"
        )
    transform = effect.get("transform", "none")
    matrix = Matrix.Identity(2)
    if transform != "none":
        match = re.fullmatch(r"(matrix|matrix3d)\(([^)]+)\)", transform)
        if not match:
            raise ValueError(f"Unsupported CSS transform: {transform}")
        values = [number(float(part.strip())) for part in match[2].split(",")]
        if match[1] == "matrix" and len(values) == 6:
            matrix = Matrix(((values[0], values[2]), (values[1], values[3])))
        elif match[1] == "matrix3d" and len(values) == 16:
            if (
                any(abs(values[i]) > 1e-7 for i in (2, 3, 6, 7, 8, 9, 11, 14))
                or abs(values[10] - 1) > 1e-7
                or abs(values[15] - 1) > 1e-7
            ):
                raise ValueError(
                    "Non-planar CSS transforms are retained in JSON but not replayed by this 2D consumer"
                )
            matrix = Matrix(((values[0], values[4]), (values[1], values[5])))
        else:
            raise ValueError(f"Invalid CSS transform: {transform}")
    rotate = effect.get("rotate", "none")
    if rotate != "none":
        parts = rotate.split()
        if len(parts) == 2 and parts[0] == "z":
            parts = parts[1:]
        if len(parts) != 1:
            raise ValueError("Only planar individual rotate is supported")
        theta = angle(parts[0])
        rotation = Matrix(
            ((math.cos(theta), -math.sin(theta)), (math.sin(theta), math.cos(theta)))
        )
    else:
        rotation = Matrix.Identity(2)
    scale = effect.get("scale", "none")
    scaling = Matrix.Identity(2)
    if scale != "none":
        values = [
            float(p[:-1]) / 100 if p.endswith("%") else float(p) for p in scale.split()
        ]
        if len(values) not in (1, 2):
            raise ValueError("Only planar individual scale is supported")
        scaling[0][0], scaling[1][1] = number(values[0]), number(values[-1])
    translate = effect.get("translate", "none")
    if translate != "none" and len(translate.split()) > 2:
        raise ValueError("Only planar individual translate is supported")
    return rotation @ scaling @ matrix


def placement(layer, pixels_per_unit, layer_gap):
    local = layer["geometry"]["nativeBorderBox"]
    if not local:
        raise ValueError(
            "Native local size is missing; inspect-only metadata is not a captured package"
        )
    width, height = number(local["width"]), number(local["height"])
    if width <= 0 or height <= 0:
        raise ValueError("Native layer dimensions must be positive")
    linear = Matrix.Identity(2)
    for ancestor in reversed(layer.get("ancestors", [])):
        linear = linear @ css_linear(ancestor["effects"])
    linear = linear @ css_linear(layer["effects"])
    if abs(linear.determinant()) < 1e-9:
        raise ValueError("A singular transform cannot form an editable layer hierarchy")
    corners = [
        linear @ Vector(p) for p in ((0, 0), (width, 0), (width, height), (0, height))
    ]
    min_x, min_y = min(p.x for p in corners), min(p.y for p in corners)
    rect = layer["geometry"]["relativeRect"]
    for predicted, actual in (
        (max(p.x for p in corners) - min_x, rect["width"]),
        (max(p.y for p in corners) - min_y, rect["height"]),
    ):
        if abs(predicted - number(actual)) > max(0.25, abs(actual) * 0.0001):
            raise ValueError(
                f"{layer['id']}: DOM AABB and recorded planar transform disagree; no coordinate fitting is performed"
            )
    x, y = (number(rect["x"]) - min_x) / pixels_per_unit, -(
        number(rect["y"]) - min_y
    ) / pixels_per_unit
    z = number(layer["order"]) * layer_gap
    return Matrix(
        (
            (linear[0][0], -linear[0][1], 0, x),
            (-linear[1][0], linear[1][1], 0, y),
            (0, 0, 1, z),
            (0, 0, 0, 1),
        )
    )


def texture_material(identifier, image, tint=None, tint_strength=0.12):
    material = bpy.data.materials.new(identifier + " - native RGBA")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    emission = nodes.new("ShaderNodeEmission")
    transparent = nodes.new("ShaderNodeBsdfTransparent")
    mix = nodes.new("ShaderNodeMixShader")
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    set_enum(texture, "extension", "CLIP")
    if tint is None:
        links.new(texture.outputs["Color"], emission.inputs["Color"])
    else:
        color_mix = nodes.new("ShaderNodeMixRGB")
        set_enum(color_mix, "blend_type", "MIX")
        color_mix.label = "ID tint over native color"
        color_mix.inputs[0].default_value = tint_strength
        color_mix.inputs[2].default_value = (*tint, 1)
        links.new(texture.outputs["Color"], color_mix.inputs[1])
        links.new(color_mix.outputs["Color"], emission.inputs["Color"])
        material["html2layers_id_color_strength"] = tint_strength
    links.new(texture.outputs["Alpha"], mix.inputs[0])
    links.new(transparent.outputs[0], mix.inputs[1])
    links.new(emission.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], output.inputs["Surface"])
    return material


def layer_object(
    collection, layer, folder, pixels_per_unit, tint=None, tint_strength=0.12
):
    texture = layer["texture"]
    path = (folder / asset_name(layer)).resolve()
    if not path.is_relative_to(folder.resolve()):
        raise ValueError("PNG path escaped the capture directory")
    header = path.read_bytes()[:24]
    if (
        len(header) != 24
        or header[:8] != b"\x89PNG\r\n\x1a\n"
        or struct.unpack(">II", header[16:24]) != (texture["width"], texture["height"])
    ):
        raise ValueError(f"PNG dimensions disagree with metadata: {path.name}")
    scale = number(texture["pixelsPerCssPixel"])
    if scale <= 0:
        raise ValueError("Texture scale must be positive")
    width, height = (
        number(texture["width"]) / scale / pixels_per_unit,
        number(texture["height"]) / scale / pixels_per_unit,
    )
    x, y = (
        number(texture["origin"]["x"]) / pixels_per_unit,
        -number(texture["origin"]["y"]) / pixels_per_unit,
    )
    image = bpy.data.images.load(str(path), check_existing=False)
    set_enum(image, "alpha_mode", "STRAIGHT")
    image.pack()
    mesh = bpy.data.meshes.new(layer["id"])
    mesh.from_pydata(
        [(x, y - height, 0), (x + width, y - height, 0), (x + width, y, 0), (x, y, 0)],
        [],
        [(0, 1, 2, 3)],
    )
    uv = mesh.uv_layers.new(name="UVMap")
    for index, coordinate in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[index].uv = coordinate
    obj = bpy.data.objects.new(layer["id"] + " | " + layer["name"], mesh)
    collection.objects.link(obj)
    obj.data.materials.append(texture_material(layer["id"], image, tint, tint_strength))
    obj["html2layers_id"] = layer["id"]
    obj["html2layers_parent_id"] = layer["parentId"] or ""
    obj["html2layers_layer_json"] = json.dumps(layer, ensure_ascii=False)
    return obj


def fragment_color(order):
    rgb = colorsys.hsv_to_rgb((order * 0.618033988749895) % 1, 0.62, 0.98)
    return tuple(
        v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb
    )


def fragment_objects(
    scene,
    collection,
    data,
    folder,
    owners,
    pixels_per_unit,
    id_colors,
    id_color_strength=0.12,
):
    if not 0 <= number(id_color_strength) <= 1:
        raise ValueError("ID color strength must be in [0,1]")
    objects = {}
    for fragment in validate_fragments(data, require_rasters=True):
        if not fragment["rendered"]:
            continue
        raster = fragment["raster"]
        pseudo = {
            "id": fragment["id"],
            "parentId": fragment["parentId"],
            "name": fragment.get("text") or "SVG",
            "texture": {**raster, "origin": {"x": 0, "y": 0}},
        }
        tint = fragment_color(fragment["order"]) if id_colors else None
        obj = layer_object(
            collection, pseudo, folder, pixels_per_unit, tint, id_color_strength
        )
        if id_colors:
            obj["html2layers_id_color_strength"] = id_color_strength
        owner = owners[fragment["parentId"]]
        obj.parent = owner
        local = fragment["geometry"]["ownerLocalRect"]
        obj.matrix_parent_inverse = Matrix.Translation(
            (
                number(local["x"]) / pixels_per_unit,
                -number(local["y"]) / pixels_per_unit,
                0.00001,
            )
        )
        obj.matrix_basis = Matrix.Identity(4)
        obj["html2layers_fragment_json"] = json.dumps(fragment, ensure_ascii=False)
        obj["html2layers_flow_order"] = fragment["order"]
        obj["html2layers_svg_file"] = fragment["vector"]["file"]
        # Keep SVG source portable inside the saved scene, without claiming it is outlined geometry.
        svg_path = (folder / fragment["vector"]["file"]).resolve()
        if not svg_path.is_relative_to(folder.resolve()):
            raise ValueError("SVG path escaped the capture directory")
        obj["html2layers_svg_source"] = svg_path.read_text(encoding="utf-8")
        objects[fragment["id"]] = obj
        # Whole and fragment representations are alternatives, never overlaid twice.
        owner.hide_render = True
        owner.hide_set(True, view_layer=scene.view_layers[0])
    return objects


def typewriter_action(scene, fragments, objects, start_frame, frames_per_fragment):
    if (
        not isinstance(start_frame, int)
        or start_frame < 1
        or not isinstance(frames_per_fragment, int)
        or frames_per_fragment < 1
    ):
        raise ValueError("Typewriter frame values must be positive integers")
    scene.frame_start = 1
    scene.frame_end = start_frame + max(1, len(fragments)) * frames_per_fragment
    for fragment in fragments:
        obj = objects.get(fragment["id"])
        if obj is None:
            continue
        frame = start_frame + fragment["order"] * frames_per_fragment
        for path in ("hide_render", "hide_viewport"):
            setattr(obj, path, True)
            obj.keyframe_insert(data_path=path, frame=frame - 1)
            setattr(obj, path, False)
            obj.keyframe_insert(data_path=path, frame=frame)
            action = obj.animation_data.action
            action.name = fragment["id"] + " | typewriter"
            curve = action.fcurve_ensure_for_datablock(obj, path)
            for point in curve.keyframe_points:
                set_enum(point, "interpolation", "CONSTANT")
        obj["html2layers_reveal_frame"] = frame
        obj["html2layers_animation_path"] = "hide_render"
    scene.frame_set(scene.frame_end)


def frame_camera(scene, collection, objects, view):
    points = [
        obj.matrix_world @ vertex.co for obj in objects for vertex in obj.data.vertices
    ]
    target = sum(points, Vector()) / len(points)
    direction = Vector((1, -1, 1) if view == "isometric" else (0, 0, 1)).normalized()
    data = bpy.data.cameras.new("Capture orthographic camera")
    set_enum(data, "type", "ORTHO")
    camera = bpy.data.objects.new("Capture camera", data)
    collection.objects.link(camera)
    scene.camera = camera
    camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    rotation = camera.rotation_euler.to_matrix()
    for axis in (rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))):
        projections = [p.dot(axis) for p in points]
        target += axis * ((min(projections) + max(projections)) / 2 - target.dot(axis))
    extent = max((p - target).length for p in points)
    camera.location = target + direction * max(10, extent * 4)
    data.clip_end = max(1000, extent * 10)
    data.ortho_scale = max(1, extent * 2)
    scene.view_layers[0].update()
    for _ in range(3):
        projected = [world_to_camera_view(scene, camera, p) for p in points]
        data.ortho_scale *= (
            max(max(abs(p.x - 0.5), abs(p.y - 0.5)) for p in projected) / 0.45
        )


def configure_render(scene, data, transparent):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.transparent_max_bounces = min(1024, max(64, len(data["layers"]) + 1))
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 8
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            set_enum(preferences, "compute_device_type", backend)
            preferences.refresh_devices()
            devices = [
                device for device in preferences.devices if device.type == backend
            ]
            if not devices:
                continue
            for device in preferences.devices:
                device.use = device in devices
            set_enum(scene.cycles, "device", "GPU")
            break
        except (TypeError, ValueError, RuntimeError):
            continue
    viewport = data["source"]["rootViewportRect"]
    scale = data["layers"][0]["texture"]["pixelsPerCssPixel"]
    scene.render.resolution_x, scene.render.resolution_y = max(
        16, math.ceil(viewport["width"] * scale)
    ), max(16, math.ceil(viewport["height"] * scale))
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    set_enum(scene.render.image_settings, "file_format", "PNG")
    set_enum(scene.render.image_settings, "color_mode", "RGBA")
    set_enum(scene.view_settings, "view_transform", "Standard")
    set_enum(scene.view_settings, "look", "None")
    world = bpy.data.worlds.new("Capture preview background")
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        "Color"
    ].default_value = (0.035, 0.035, 0.035, 1)
    scene.world = world


def import_capture(
    source,
    pixels_per_unit=100,
    layer_gap=0.001,
    view="front",
    transparent=False,
    representation="layers",
    typewriter=False,
    start_frame=1,
    frames_per_fragment=2,
    id_colors=False,
    id_color_strength=0.12,
):
    if number(pixels_per_unit) <= 0 or number(layer_gap) < 0:
        raise ValueError("pixels-per-unit must be positive and layer-gap nonnegative")
    if not 0 <= number(id_color_strength) <= 1:
        raise ValueError("ID color strength must be in [0,1]")
    with capture_files(source) as (data, folder):
        layers = validate_tree(data)
        if representation not in ("layers", "fragments"):
            raise ValueError("representation must be layers or fragments")
        if typewriter and representation != "fragments":
            raise ValueError("Typewriter animation requires representation=fragments")
        if representation == "fragments":
            validate_fragments(data, require_rasters=True)
        placements = {
            identifier: placement(layer, pixels_per_unit, layer_gap)
            for identifier, layer in layers.items()
        }
        scene = bpy.data.scenes.new("html2layers capture")
        collection = bpy.data.collections.new("Captured layer hierarchy")
        scene.collection.children.link(collection)
        stage = bpy.data.collections.new("Consumer camera")
        scene.collection.children.link(stage)
        root = bpy.data.objects.new("HTML Capture", None)
        collection.objects.link(root)
        objects = {
            identifier: layer_object(collection, layer, folder, pixels_per_unit)
            for identifier, layer in layers.items()
        }
        for identifier, obj in objects.items():
            parent_id = layers[identifier]["parentId"]
            obj.parent = objects[parent_id] if parent_id else root
            parent_world = placements[parent_id] if parent_id else Matrix.Identity(4)
            # Preserve affine placement, including shear, and give animation offsets an identity baseline.
            obj.matrix_parent_inverse = parent_world.inverted() @ placements[identifier]
            obj.matrix_basis = Matrix.Identity(4)
        if representation == "fragments":
            detail = fragment_objects(
                scene,
                collection,
                data,
                folder,
                objects,
                pixels_per_unit,
                id_colors,
                id_color_strength,
            )
            objects.update(detail)
            if typewriter:
                typewriter_action(
                    scene,
                    data["fragments"]["items"],
                    detail,
                    start_frame,
                    frames_per_fragment,
                )
        scene.view_layers[0].update()
        configure_render(scene, data, transparent)
        frame_camera(scene, stage, objects.values(), view)
        manifest = bpy.data.texts.new("layers.json")
        manifest.write(json.dumps(data, ensure_ascii=False, indent=2))
        scene["html2layers_manifest_text"] = manifest.name
        scene["html2layers_schema"] = data["schema"]
        scene["html2layers_representation"] = representation
        scene["html2layers_id_color_strength"] = id_color_strength if id_colors else 0
        scene["html2layers_note"] = (
            "Native PNG alpha is used once. Parent links preserve selected-layer hierarchy. Ancestor opacity/clipping and external backdrop effects remain metadata; this is not a CSS compositor."
        )
        root["html2layers_pixels_per_unit"] = pixels_per_unit
        if bpy.context.window:
            bpy.context.window.scene = scene
        return scene, root, objects


def main():
    default_input = (
        Path(globals().get("__file__", Path.cwd() / "import_blender.py"))
        .resolve()
        .with_name("layers.json")
    )
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "input",
        nargs="?",
        default=str(default_input),
        help="layers.json, capture directory, or ZIP",
    )
    parser.add_argument("--output")
    parser.add_argument("--render")
    parser.add_argument("--view", choices=("front", "isometric"), default="front")
    parser.add_argument("--pixels-per-unit", type=float, default=100)
    parser.add_argument("--layer-gap", type=float, default=0.001)
    parser.add_argument("--transparent", action="store_true")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument(
        "--representation", choices=("layers", "fragments"), default="layers"
    )
    parser.add_argument("--typewriter", action="store_true")
    parser.add_argument("--start-frame", type=int, default=1)
    parser.add_argument("--frames-per-fragment", type=int, default=2)
    parser.add_argument("--id-colors", action="store_true")
    parser.add_argument("--id-color-strength", type=float, default=0.12)
    args = parser.parse_args(
        sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    )
    output = Path(args.output).resolve() if args.output else None
    render = Path(args.render).resolve() if args.render else None
    for destination in (output, render):
        if destination:
            if destination.exists() and not args.overwrite:
                raise FileExistsError(
                    f"Refusing to overwrite {destination}; choose another file or --overwrite"
                )
            destination.parent.mkdir(parents=True, exist_ok=True)
    scene, root, objects = import_capture(
        args.input,
        args.pixels_per_unit,
        args.layer_gap,
        args.view,
        args.transparent,
        args.representation,
        args.typewriter,
        args.start_frame,
        args.frames_per_fragment,
        args.id_colors,
        args.id_color_strength,
    )
    if render:
        scene.render.filepath = str(render)
    if output:
        # Save only this scene and its dependencies, not other scenes in a live project.
        render_device = scene.cycles.device
        set_enum(scene.cycles, "device", "CPU")
        try:
            bpy.data.libraries.write(
                str(output),
                {scene, bpy.data.texts[scene["html2layers_manifest_text"]]},
                path_remap="RELATIVE",
                fake_user=True,
                compress=True,
            )
        finally:
            set_enum(scene.cycles, "device", render_device)
    if render:
        bpy.ops.render.render(write_still=True, scene=scene.name)
    result = {
        "sceneFile": str(output) if output else None,
        "renderFile": str(render) if render else None,
        "layerCount": sum(
            "html2layers_fragment_json" not in obj for obj in objects.values()
        ),
        "fragmentCount": sum(
            "html2layers_fragment_json" in obj for obj in objects.values()
        ),
        "rootObject": root.name,
        "parents": {
            identifier: obj.parent.get("html2layers_id")
            for identifier, obj in objects.items()
        },
    }
    print("HTML2LAYERS_RESULT " + json.dumps(result))


if __name__ == "__main__":
    main()

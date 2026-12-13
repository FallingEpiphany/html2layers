"""Import a html2layers scene as independent textured planes. Blender 4.2+.

blender --background --python legacy/blender-schema-1/import_layers.py -- scene.json --output capture.blend --animate
"""

import argparse
import json
import math
import re
import sys
from pathlib import Path

import bpy


def material(name, image=None, alpha=1.0, color=(0, 0, 0, 1)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.surface_render_method = "DITHERED"
    nodes = mat.node_tree.nodes
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    emission = nodes.new("ShaderNodeEmission")
    transparent = nodes.new("ShaderNodeBsdfTransparent")
    mix = nodes.new("ShaderNodeMixShader")
    emission.inputs["Color"].default_value = color
    mix.inputs[0].default_value = alpha
    links = mat.node_tree.links
    if image:
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = image
        links.new(texture.outputs["Color"], emission.inputs["Color"])
        multiply = nodes.new("ShaderNodeMath")
        multiply.operation = "MULTIPLY"
        multiply.inputs[1].default_value = alpha
        links.new(texture.outputs["Alpha"], multiply.inputs[0])
        links.new(multiply.outputs[0], mix.inputs[0])
    links.new(transparent.outputs[0], mix.inputs[1])
    links.new(emission.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], output.inputs["Surface"])
    return mat


def plane(collection, name, width, height, location, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(
        [
            (-width / 2, -height / 2, 0),
            (width / 2, -height / 2, 0),
            (width / 2, height / 2, 0),
            (-width / 2, height / 2, 0),
        ],
        [],
        [(0, 1, 2, 3)],
    )
    uv = mesh.uv_layers.new(name="UVMap")
    for index, xy in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        uv.data[index].uv = xy
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.location = location
    obj.data.materials.append(mat)
    return obj


def import_capture(manifest_file, animate=False, pixels_per_unit=100, bound=False):
    path = Path(manifest_file).resolve()
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if data.get("schema") != "html2layers/1":
        raise ValueError("Unsupported scene schema")
    scene = bpy.data.scenes.new("html2layers")
    if bpy.context.window:
        bpy.context.window.scene = scene
    collection = bpy.data.collections.new("HTML layers")
    scene.collection.children.link(collection)
    width, height = data["bounds"]["width"], data["bounds"]["height"]
    scale = pixels_per_unit
    camera_data = bpy.data.cameras.new("Capture camera")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = height / scale
    camera = bpy.data.objects.new("Capture camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = (0, 0, 10)
    scene.camera = camera
    if animate and not bound:
        camera_data.keyframe_insert(data_path="ortho_scale", frame=1)
        camera_data.ortho_scale *= 1.25
        camera_data.keyframe_insert(data_path="ortho_scale", frame=45)
        camera_data.ortho_scale /= 1.25
        camera_data.keyframe_insert(data_path="ortho_scale", frame=90)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.render.resolution_x = math.ceil(width * data["scale"])
    scene.render.resolution_y = math.ceil(height * data["scale"])
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.frame_start, scene.frame_end = 1, 90
    scene.render.fps = 30
    rgb = re.findall(r"[\d.]+", data["background"])
    if len(rgb) >= 3:
        # Emission colors are linear; CSS colors are sRGB.
        def linear(value):
            value = float(value) / 255
            return (
                value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4
            )

        color = tuple(linear(v) for v in rgb[:3]) + (1,)
        plane(
            collection,
            "Background",
            width / scale,
            height / scale,
            (0, 0, -0.01),
            material("Background", color=color),
        )
    imported_layers = data["layers"]
    if bound:
        composite = dict(data["layers"][0])
        composite.update(
            id="bound-composite",
            name="Bound native composite",
            parentId=None,
            effectTreatment="baked",
            order=0,
        )
        composite["texture"] = {
            "file": data["composite"]["file"],
            "x": 0,
            "y": 0,
            "width": math.ceil(width * data["scale"]),
            "height": math.ceil(height * data["scale"]),
            "scale": data["scale"],
            "padding": 0,
        }
        imported_layers = [composite]
    layers = {layer["id"]: layer for layer in imported_layers}
    for layer in imported_layers:
        file = (path.parent / layer["texture"]["file"]).resolve()
        if not file.is_relative_to(path.parent) or file.suffix != ".png":
            raise ValueError("Texture path must be a PNG inside the capture directory")
        image = bpy.data.images.load(str(file), check_existing=False)
        image.pack()
        texture, rect = layer["texture"], layer["rect"]
        w, h = texture["width"] / texture["scale"], texture["height"] / texture["scale"]
        x = (texture["x"] + w / 2 - width / 2) / scale
        y = (height / 2 - texture["y"] - h / 2) / scale
        alpha = 1.0
        current = layer
        visited = set()
        while current and current["id"] not in visited:
            visited.add(current["id"])
            if current["effectTreatment"] == "metadata":
                alpha *= current["effects"]["opacity"]
            current = layers.get(current["parentId"])
        obj = plane(
            collection,
            layer["id"] + " · " + layer["name"],
            w / scale,
            h / scale,
            (x, y, layer["order"] * 0.0005),
            material(layer["id"], image, alpha),
        )
        obj["html2layers_layer_id"] = layer["id"]
        obj["html2layers_parent_id"] = layer["parentId"] or ""
        obj["html2layers_effects"] = json.dumps(layer["effects"])
        obj["html2layers_effect_treatment"] = layer["effectTreatment"]
        obj["html2layers_selector"] = layer["selector"]
        if animate and layer["order"] > 0:
            original = obj.location.copy()
            obj.keyframe_insert(data_path="location", frame=1)
            obj.keyframe_insert(data_path="rotation_euler", frame=1)
            offset = layer["order"] / max(len(layers), 1)
            obj.location.x += (offset - 0.5) * 0.8
            obj.location.y += offset * 0.4
            obj.location.z += 0.8 + offset * 0.5
            obj.keyframe_insert(data_path="location", frame=45)
            obj.rotation_euler.y = (offset - 0.5) * 0.22
            obj.keyframe_insert(data_path="rotation_euler", frame=45)
            obj.location = original
            obj.rotation_euler.y = 0
            obj.keyframe_insert(data_path="location", frame=90)
            obj.keyframe_insert(data_path="rotation_euler", frame=90)
    scene["html2layers_manifest"] = json.dumps(data)
    scene["html2layers_compositing_note"] = (
        "CSS blend/filter metadata is retained. Blender plane materials apply opacity; they do not implement browser backdrop blending. Use baked composite groups for compositing fidelity."
    )
    scene.frame_set(1)
    return scene


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scene")
    parser.add_argument("--output")
    parser.add_argument("--render")
    parser.add_argument("--animate", action="store_true")
    parser.add_argument(
        "--bound",
        action="store_true",
        help="Import the native composite as one bound plane",
    )
    arguments = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    imported = import_capture(arguments.scene, arguments.animate, bound=arguments.bound)
    if arguments.output:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(arguments.output).resolve()))
    if arguments.render:
        imported.render.filepath = str(Path(arguments.render).resolve())
        bpy.ops.render.render(write_still=True, scene=imported.name)
    print(
        json.dumps(
            {
                "scene": imported.name,
                "objects": len(imported.objects),
                "output": arguments.output,
            }
        )
    )

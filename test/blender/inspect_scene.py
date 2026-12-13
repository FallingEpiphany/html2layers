"""Independent inspection of a reopened Blender export, used by integration tests."""

import importlib.util
import json
from pathlib import Path
import sys

import bpy

output, importer, capture_json = sys.argv[sys.argv.index("--") + 1 :]
scene = next(
    s for s in bpy.data.scenes if s.get("html2layers_schema") == "html2layers/2"
)
objects = {o["html2layers_id"]: o for o in scene.objects if o.get("html2layers_id")}
report = {
    "scenes": [s.name for s in bpy.data.scenes],
    "activeScene": bpy.context.scene.name,
    "schema": scene["html2layers_schema"],
    "camera": scene.camera.data.type,
    "device": scene.cycles.device,
    "manifest": json.loads(
        bpy.data.texts[scene["html2layers_manifest_text"]].as_string()
    ),
    "objects": {},
}
for identifier, obj in objects.items():
    material = obj.data.materials[0]
    texture = next(n for n in material.node_tree.nodes if n.type == "TEX_IMAGE")
    mix = next(n for n in material.node_tree.nodes if n.type == "MIX_SHADER")
    report["objects"][identifier] = {
        "parent": obj.parent.get("html2layers_id"),
        "matrix": [list(row) for row in obj.matrix_world],
        "basis": [list(row) for row in obj.matrix_basis],
        "packed": texture.image.packed_file is not None,
        "alphaDirect": len(mix.inputs[0].links) == 1
        and mix.inputs[0].links[0].from_node == texture,
        "metadata": json.loads(obj["html2layers_layer_json"]),
    }

spec = importlib.util.spec_from_file_location("capture_consumer", importer)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
original = json.loads(Path(capture_json).read_text(encoding="utf-8"))
rejected = []
for name in (
    "duplicate",
    "orphan",
    "cycle",
    "traversal",
    "perspective",
    "size-mismatch",
):
    value = json.loads(json.dumps(original))
    if name == "duplicate":
        value["layers"].append(value["layers"][0])
    elif name == "orphan":
        value["layers"][0]["parentId"] = "missing"
    elif name == "cycle":
        root = next(layer for layer in value["layers"] if layer["parentId"] is None)
        root["parentId"] = value["layers"][0]["id"]
    elif name == "traversal":
        value["layers"][0]["texture"]["file"] = "../outside.png"
    elif name == "perspective":
        value["layers"][0]["effects"]["perspective"] = "500px"
    else:
        value["layers"][0]["geometry"]["relativeRect"]["width"] += 100
    try:
        module.validate_tree(value)
        if name in ("perspective", "size-mismatch"):
            module.placement(value["layers"][0], 100, 0.001)
    except ValueError:
        rejected.append(name)
report["rejectedInvalidInputs"] = rejected
Path(output).write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")

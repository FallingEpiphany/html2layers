import script from "../blender/import_layers.py";
import guide from "../blender/README.md";
import license from "../blender/LICENSE.txt";

/** Delivery assets are bundled as text; browser export makes no Node or Blender call. */
export const blenderAssets: Record<string, string> = {
  "import_blender.py": script,
  "BLENDER.md": guide,
  "LICENSE.html2layers": license,
};

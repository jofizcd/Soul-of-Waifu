import json
from pathlib import Path
import folder_paths
import nodes

class SowLiveLayers:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"parts": ("SEETHROUGH_PARTS",)}}

    RETURN_TYPES = ()
    FUNCTION = "publish"
    OUTPUT_NODE = True
    CATEGORY = "SoW Live"

    def publish(self, parts):
        writer = nodes.NODE_CLASS_MAPPINGS["SeeThrough_SavePSD"]()
        path = Path(writer.save(parts, filename_prefix="sowlive")[0]).resolve()
        root = Path(folder_paths.get_output_directory()).resolve()
        if path.parent != root or path.suffix != ".json":
            raise ValueError("Invalid See-through manifest")
        manifest = json.loads(path.read_text(encoding="utf-8"))
        return {"ui": {"sow_layers": [manifest]}}

NODE_CLASS_MAPPINGS = {"SowLiveLayers": SowLiveLayers}
NODE_DISPLAY_NAME_MAPPINGS = {"SowLiveLayers": "SoW Live Layers"}

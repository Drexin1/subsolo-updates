# Editor-only startup hook. Build marker prevents regeneration.
import unreal
import os
import json
import time

_started = time.monotonic()
_handle = None

def _subsolo_start(dt):
    global _handle
    if time.monotonic() - _started < 4.0:
        return
    try:
        subsystem = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
        if not subsystem.get_editor_world():
            return
        unreal.unregister_slate_post_tick_callback(_handle)
        _handle = None
        import subsolo_build003
        subsolo_build003.run()
    except Exception as e:
        unreal.log_error("[SUBSOLO] " + str(e))

_handle = unreal.register_slate_post_tick_callback(_subsolo_start)

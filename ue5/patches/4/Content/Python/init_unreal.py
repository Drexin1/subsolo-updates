# Editor-only bootstrap; existing maps and authored content are preserved.
import unreal
import time

_started=time.monotonic()
_handle=None

def _subsolo_start(dt):
    global _handle
    if time.monotonic()-_started<4.0:
        return
    try:
        sub=unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
        if not sub.get_editor_world():
            return
        unreal.unregister_slate_post_tick_callback(_handle)
        _handle=None
        import subsolo_build004
        subsolo_build004.run()
        import subsolo_preview004
        subsolo_preview004.start()
    except Exception as e:
        unreal.log_error("[SUBSOLO] "+str(e))

_handle=unreal.register_slate_post_tick_callback(_subsolo_start)

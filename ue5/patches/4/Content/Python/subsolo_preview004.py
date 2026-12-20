# Editor-only PIE preview. No changes to the authored FPS Blueprint or weapon.
import math
import unreal as u

EDIT=u.get_editor_subsystem(u.UnrealEditorSubsystem)
NAME=u.Name("SubsoloInfected004")
ANIM_ROOT="/Game/FPSTutorial/Art/Mannequins/Animations/Manny/"
state={}
handle=None

def length(x,y):
    return math.hypot(x,y)

def clamp(x,a,b):
    return max(a,min(b,x))

def log(msg):
    u.log("[SUBSOLO PIE] "+str(msg))

def reset(world):
    state.clear()
    state.update(world=world.get_path_name(),hp=100.0,clock=0.0,scan=0.0,actors=[],enemies={},camera=None,last_warning=0.0,dead=False)
    for key,path in (("idle","MM_Idle"),("walk","MM_Walk_InPlace")):
        state[key]=u.EditorAssetLibrary.load_asset(ANIM_ROOT+path)
    log("Preview initialized. Temporary mannequin enemies; original damage/ragdoll retained.")

def camera_step(pawn,pc,dt):
    cam=pawn.get_component_by_class(u.CameraComponent)
    if cam is None:
        return
    if state.get("camera")!=cam:
        state["camera"]=cam
        state["origin"]=cam.get_editor_property("relative_location")
        state["phase"]=0.0
        state["sway"]=0.0
        state["speed"]=0.0
    # Do not alter mouse input, aim rotation, animation or camera FOV.
    v=pawn.get_velocity()
    speed=length(v.x,v.y)
    fov=cam.get_editor_property("field_of_view")
    if "hip_fov" not in state:
        state["hip_fov"]=max(85.0,fov)
    state["hip_fov"]=max(state["hip_fov"],fov)
    aim=clamp((state["hip_fov"]-fov)/12.0,0.0,1.0)
    smoothing=1.0-math.exp(-dt*9.0)
    state["speed"]+=(speed-state["speed"])*smoothing
    amp=clamp(state["speed"]/400.0,0.0,1.0)*(1.0-0.93*aim)
    state["phase"]+=dt*(7.0+clamp(speed/500.0,0,1)*5.0)
    phase=state["phase"]
    o=state["origin"]
    # Below 1 cm; no camera/controller desynchronization or weapon rig edit.
    target=u.Vector(o.x,o.y+0.38*amp*math.sin(phase*.5),o.z+0.55*amp*math.cos(phase)+0.12*(1.0-aim)*math.sin(state["clock"]*1.8))
    cam.set_relative_location(target,False,False)

def anim(mesh,enemy,key):
    clip=state.get(key)
    if clip and enemy.get("anim")!=key:
        mesh.play_animation(clip,True)
        enemy["anim"]=key

def message(world,text,duration=1.1):
    u.SystemLibrary.print_string(world,text,True,False,u.LinearColor(r=.88,g=.60,b=.29,a=1),duration)

def enemy_step(world,pawn,pc,dt):
    t=state["clock"]
    if t>=state["scan"]:
        state["actors"]=u.GameplayStatics.get_all_actors_with_tag(world,NAME)
        state["scan"]=t+0.75
    player=pawn.get_actor_location()
    for actor in state["actors"]:
        if not u.SystemLibrary.is_valid(actor):
            continue
        mesh=actor.get_component_by_class(u.SkeletalMeshComponent)
        if mesh is None or mesh.is_simulating_physics():
            continue # template's damage graph owns hit reaction and ragdoll.
        eid=actor.get_path_name()
        if eid not in state["enemies"]:
            p=actor.get_actor_location()
            state["enemies"][eid]={"home":(p.x,p.y,p.z),"alert":False,"next_attack":0.0,"anim":None,"blocked":0.0}
        e=state["enemies"][eid]
        p=actor.get_actor_location()
        dx,dy=player.x-p.x,player.y-p.y
        d=length(dx,dy)
        if abs(player.z-p.z)>165:
            anim(mesh,e,"idle")
            continue
        if d<850 and not e["alert"]:
            # Visibility check prevents waking through thick walls.
            hit=u.SystemLibrary.line_trace_single(world,u.Vector(p.x,p.y,p.z+85),u.Vector(player.x,player.y,player.z+45),u.TraceTypeQuery.TRACE_TYPE_QUERY1,False,[actor,pawn],u.DrawDebugTrace.NONE,True)
            blocked=bool(hit and hit[0]) if isinstance(hit,tuple) else bool(hit)
            e["alert"]=not blocked
        if d>2100:
            e["alert"]=False
        if not e["alert"]:
            hx,hy,hz=e["home"]
            # Local bounded patrol with collision sweep, no new pathfinding claims.
            goalx=hx+95.0*math.sin(t*.42+hx*.01)
            goaly=hy+45.0*math.sin(t*.30+hy*.01)
            vx,vy=goalx-p.x,goaly-p.y
            dist=length(vx,vy)
            if dist>18:
                step=min(dist,50.0*dt)
                anim(mesh,e,"walk")
                actor.set_actor_rotation(u.Rotator(roll=0,pitch=0,yaw=math.degrees(math.atan2(vy,vx))),False)
                actor.set_actor_location(u.Vector(p.x+vx/dist*step,p.y+vy/dist*step,p.z),True,False)
            else:
                anim(mesh,e,"idle")
            continue
        yaw=math.degrees(math.atan2(dy,dx))
        current=actor.get_actor_rotation().yaw
        diff=(yaw-current+180.0)%360.0-180.0
        actor.set_actor_rotation(u.Rotator(roll=0,pitch=0,yaw=current+clamp(diff,-150*dt,150*dt)),False)
        if d<115:
            anim(mesh,e,"idle")
            if t>=e["next_attack"] and not state["dead"]:
                e["next_attack"]=t+1.25
                barrier=u.SystemLibrary.line_trace_single(world,u.Vector(p.x,p.y,p.z+85),u.Vector(player.x,player.y,player.z+45),u.TraceTypeQuery.TRACE_TYPE_QUERY1,False,[actor,pawn],u.DrawDebugTrace.NONE,True)
                if barrier:
                    continue
                state["hp"]=max(0,state["hp"]-12.0)
                u.GameplayStatics.apply_damage(pawn,12.0,None,actor,None)
                message(world,"INTEGRIDADE: %d%%"%state["hp"])
                if state["hp"]<=0:
                    state["dead"]=True
                    pawn.disable_input(pc)
                    message(world,"SINAL PERDIDO - encerre o Play e reinicie",8.0)
            continue
        anim(mesh,e,"walk")
        if d<0.01:
            continue
        step=min(d-95.0,145.0*dt)
        ux,uy=dx/d,dy/d
        # Root collision sweep; check displacement and attempt a side step
        # rather than teleport through geometry.
        actor.set_actor_location(u.Vector(p.x+ux*step,p.y+uy*step,p.z),True,False)
        q=actor.get_actor_location()
        if length(q.x-p.x,q.y-p.y)<step*.15:
            e["blocked"]+=dt
            side=1 if int(e["blocked"]*2)%2==0 else -1
            actor.set_actor_location(u.Vector(q.x-uy*step*side,q.y+ux*step*side,q.z),True,False)
        else:
            e["blocked"]=0.0

def tick(dt):
    # Explicitly editor PIE only. Never tick editor-world actors or cutscenes.
    try:
        world=EDIT.get_game_world()
        if world is None:
            state.clear()
            return
        path=world.get_path_name()
        if "UEDPIE_" not in path or not ("L_Estacao06_B004" in path or "L_Base17_B004" in path):
            return
        pc=u.GameplayStatics.get_player_controller(world,0)
        if not pc:
            return
        pawn=pc.get_pawn()
        if not pawn or pc.get_view_target()!=pawn or u.GameplayStatics.is_game_paused(world):
            return
        if state.get("world")!=path:
            reset(world)
        dt=clamp(float(dt),0.0,0.05)
        state["clock"]+=dt
        if state["dead"]:
            return
        for name,fn in (("camera",lambda:camera_step(pawn,pc,dt)),("infected",lambda:enemy_step(world,pawn,pc,dt))):
            if state.get("failed_"+name):
                continue
            try:
                fn()
            except Exception as exc:
                state["failed_"+name]=True
                log(name+" preview disabled for this session: "+str(exc))
    except Exception as exc:
        if not state.get("outer_error"):
            state["outer_error"]=True
            log("Preview tick: "+str(exc))

def start():
    global handle
    if handle is None:
        handle=u.register_slate_post_tick_callback(tick)
        log("Editor preview registered")

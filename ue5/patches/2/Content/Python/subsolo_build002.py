# SUBSOLO UE5 - original level and sequence authoring, editor only.
import os
import json
import math
import traceback
import shutil
import time
import unreal as u

ROOT = "/Game/Subsolo"
BUILD = 2
LEVEL = u.get_editor_subsystem(u.LevelEditorSubsystem)
ACTORS = u.get_editor_subsystem(u.EditorActorSubsystem)
EDIT = u.get_editor_subsystem(u.UnrealEditorSubsystem)
ASSETS = u.AssetToolsHelpers.get_asset_tools()
EAL = u.EditorAssetLibrary
STATE = os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_saved_dir()), "SubsoloBuild")
MARK = os.path.join(STATE, "build-002.json")
LOG = os.path.join(STATE, "build-002.log")
os.makedirs(STATE, exist_ok=True)

def log(text):
    u.log("[SUBSOLO] " + str(text))
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(str(text) + "\n")

def prop(obj, name, value):
    obj.set_editor_property(name, value)

def optional(obj, name, value):
    try:
        prop(obj, name, value)
    except Exception as e:
        log("Optional property " + name + ": " + str(e))

def vec(p):
    return u.Vector(*p)

def rot(p=(0,0,0)):
    return u.Rotator(roll=p[0], pitch=p[1], yaw=p[2])

def spawn(cls, label, pos, angles=(0,0,0)):
    actor = ACTORS.spawn_actor_from_class(cls, vec(pos), rot(angles))
    if not actor:
        raise RuntimeError("Spawn failed: " + label)
    actor.set_actor_label(label)
    return actor

def asset(path):
    a = EAL.load_asset(path)
    if a is None:
        raise RuntimeError("Missing asset: " + path)
    return a

def unique(path):
    if not EAL.does_asset_exist(path):
        return path
    return path + "_" + str(int(time.time()))

def material(name):
    return asset("/Game/StarterContent/Materials/" + name)

def box(label, pos, size, mat, yaw=0):
    a = spawn(u.StaticMeshActor, label, pos, (0,0,yaw))
    c = a.static_mesh_component
    c.set_static_mesh(CUBE)
    c.set_material(0, M[mat])
    a.set_actor_scale3d(vec(tuple(v/100.0 for v in size)))
    return a

def mesh(label, name, pos, scale=(1,1,1), yaw=0):
    a = spawn(u.StaticMeshActor, label, pos, (0,0,yaw))
    a.static_mesh_component.set_static_mesh(asset("/Game/StarterContent/Props/" + name))
    a.set_actor_scale3d(vec(scale))
    return a

def cylinder(label, pos, size, mat, angle=(0,0,0)):
    a = spawn(u.StaticMeshActor, label, pos, angle)
    a.static_mesh_component.set_static_mesh(CYL)
    a.static_mesh_component.set_material(0, M[mat])
    a.set_actor_scale3d(vec(tuple(v/100.0 for v in size)))
    return a

def sign(label, text, pos, yaw=180, size=26, color=(220,210,173)):
    a = spawn(u.TextRenderActor, label, pos, (0,0,yaw))
    c = a.get_component_by_class(u.TextRenderComponent)
    c.set_text(text)
    prop(c, "world_size", size)
    prop(c, "text_render_color", u.Color(r=color[0],g=color[1],b=color[2],a=255))
    optional(c, "horizontal_alignment", u.HorizTextAligment.EHTA_CENTER)
    return a

def lamp(label, pos, intensity=1600, color=(215,226,245), radius=650):
    a = spawn(u.PointLight, label, pos)
    c = a.get_component_by_class(u.PointLightComponent)
    prop(c,"intensity",float(intensity))
    prop(c,"attenuation_radius",float(radius))
    prop(c,"light_color",u.Color(r=color[0],g=color[1],b=color[2],a=255))
    optional(c,"mobility",u.ComponentMobility.MOVABLE)
    return a

def outdoor():
    sun=spawn(u.DirectionalLight,"Sol nublado",(0,0,5000),(0,-40,-35))
    c=sun.get_component_by_class(u.DirectionalLightComponent)
    prop(c,"intensity",3.0)
    optional(c,"atmosphere_sun_light",True)
    optional(c,"mobility",u.ComponentMobility.MOVABLE)
    spawn(u.SkyAtmosphere,"Atmosfera",(0,0,0))
    sky=spawn(u.SkyLight,"Luz ambiente",(0,0,500))
    sc=sky.get_component_by_class(u.SkyLightComponent)
    optional(sc,"mobility",u.ComponentMobility.MOVABLE)
    optional(sc,"real_time_capture",True)
    optional(sc,"intensity",0.75)
    fog=spawn(u.ExponentialHeightFog,"Neblina leve",(0,0,0))
    fc=fog.get_component_by_class(u.ExponentialHeightFogComponent)
    prop(fc,"fog_density",0.012)
    optional(fc,"fog_height_falloff",0.2)
    optional(fc,"volumetric_fog",True)
    pp=spawn(u.PostProcessVolume,"Fotografia SUBSOLO",(0,0,0))
    prop(pp,"unbound",True)
    settings=pp.get_editor_property("settings")
    for key,val in (("motion_blur_amount",0.0),("film_grain_intensity",0.12),("vignette_intensity",0.24),("scene_fringe_intensity",0.25),("bloom_intensity",0.22)):
        optional(settings,"override_"+key,True)
        optional(settings,key,val)
    prop(pp,"settings",settings)

def player(pos):
    spawn(u.PlayerStart,"Entrada do jogador",pos)
    world=EDIT.get_editor_world()
    gm=u.load_class(None,"/Game/FPSTutorial/Core/GM_FPS.GM_FPS_C")
    if gm is None:
        raise RuntimeError("Original FPS GameMode missing")
    prop(world.get_world_settings(),"default_game_mode",gm)

def floor(label,x1,x2,y1,y2,mat="grime"):
    return box(label,((x1+x2)/2,(y1+y2)/2,-15),(x2-x1,y2-y1,30),mat)

def wall(label,x,y,length,z=155,mat="concrete",yaw=0,height=310):
    return box(label,(x,y,z),(length,24,height),mat,yaw)

def room(label,x,y,dx,dy,height=310,door=True,mat="concrete"):
    floor(label+" piso",x-dx/2,x+dx/2,y-dy/2,y+dy/2)
    wall(label+" norte",x,y+dy/2,dx,height/2,mat,height=height)
    wall(label+" sul",x,y-dy/2,dx,height/2,mat,height=height)
    wall(label+" fundo",x+dx/2,y,dy,height/2,mat,90,height)
    if door:
        width=(dy-145)/2
        for side in (-1,1):
            wall(label+" entrada "+str(side),x-dx/2,y+side*(145/2+width/2),width,height/2,mat,90,height)
        box(label+" verga",(x-dx/2,y,265),(24,145,90),mat)
    else:
        wall(label+" frente",x-dx/2,y,dy,height/2,mat,90,height)
    box(label+" teto",(x,y,height+15),(dx+24,dy+24,30),mat)

def street(x0=0):
    floor("Rua das Figueiras",x0,x0+6500,-1400,1400,"road")
    for y in (-650,650):
        box("Calcada",(x0+3250,y,8),(6500,250,16),"concrete")
    for x in range(x0+300,x0+6300,550):
        box("Faixa viaria",(x,0,1),(210,10,2),"paint")
    for i,x in enumerate(range(x0+700,x0+5900,1050)):
        for side in (-1,1):
            y=side*1100
            room("Edificio %02d %s"%(i,side),x,y,700,620,330,True,"brick" if i%2 else "concrete")
            for xx in (x-215,x+215):
                box("Janela fechada",(xx,y-side*322,205),(150,12,105),"metal")
            box("Marquise",(x-370,y,270),(130,300,20),"metal")
            if i%2==0:
                mesh("Caixa de servico","SM_Shelf",(x-300,y-side*340,0),(.75,.75,.75),90)
        if i%2==0:
            cylinder("Poste",(x,-740,220),(18,18,440),"metal")
            box("Braco poste",(x,-650,430),(22,180,22),"metal")
            lamp("Iluminacao viaria",(x,-570,410),1800,(235,215,175),850)
    sign("Identificacao rua","RUA DAS FIGUEIRAS",(x0+550,-500,220),180,29)
    sign("Farmacia","FARMACIA",(x0+700,-775,260),90,29)
    sign("Radio","RADIO / RESGATE",(x0+5900,-440,220),180,26)
    cylinder("Antena",(x0+6050,-540,290),(18,18,580),"metal")
    box("Radio",(x0+5900,-420,95),(56,35,33),"metal")

def station():
    floor("Piso estacao",0,3350,-570,570)
    wall("Parede norte",1650,570,3350)
    wall("Parede sul",1650,-570,3350)
    wall("Fundo",0,0,1140,155,"concrete",90)
    box("Teto estacao",(1650,0,330),(3350,1170,40),"concrete")
    for x in (850,1900,2850):
        for y in (-375,375):
            box("Divisoria",(x,y,150),(24,370,300),"concrete")
        box("Verga corredor",(x,0,275),(24,370,80),"concrete")
    for x in range(260,3150,470):
        for y in (-445,445):
            cylinder("Tubulacao",(x,y,265),(28,28,470),"rust",(0,90,0))
        box("Luminaria industrial",(x,0,302),(120,45,10),"metal")
        lamp("Luz corredor",(x,0,280),1350,(200,220,232),650)
    for y in (-365,365):
        box("Base de bomba",(1300,y,25),(250,205,50),"concrete")
        cylinder("Corpo bomba",(1300,y,100),(125,125,100),"metal",(0,90,0))
        cylinder("Motor bomba",(1400,y,100),(85,85,100),"rust",(0,90,0))
        cylinder("Tubo vertical",(1200,y,160),(34,34,260),"rust")
    box("Painel de energia",(1530,535,145),(125,45,150),"rust")
    lamp("Indicador painel",(1530,480,165),250,(255,120,40),190)
    sign("Objetivo 01","01 / RELIGAR AS BOMBAS",(1520,500,225),-90,20,(255,168,82))
    sign("Identificacao setor 01","ESTACAO 06 / SETOR 01",(820,0,250),180,23)
    sign("Identificacao setor 02","SETOR 02 / SAIDA",(2840,0,250),180,23,(140,220,165))
    for y in (-405,405):
        box("Batente saida",(3300,y,150),(55,300,300),"metal")
    mesh("Prateleira abandonada","SM_Shelf",(2250,-460,0),(1,1,1),0)

def base():
    floor("Patio Base 17",0,6800,-2000,2000,"grime")
    wall("Muro norte",3400,2000,6800,150,"concrete",0,300)
    wall("Muro sul",3400,-2000,6800,150,"concrete",0,300)
    wall("Muro oeste",6800,0,4000,150,"concrete",90,300)
    for y in (-1150,1150):
        wall("Portao externo",0,y,1700,150,"concrete",90,300)
    for x in (300,6300):
        for y in (-1750,1750):
            for dx in (-135,135):
                for dy in (-135,135):
                    box("Pilar torre",(x+dx,y+dy,250),(28,28,500),"metal")
            box("Torre piso",(x,y,500),(350,350,30),"metal")
            box("Torre teto",(x,y,780),(380,380,25),"metal")
            lamp("Refletor torre",(x,y,730),4500,(230,230,205),1400)
    sign("Entrada Base 17","BASE 17 / DISTRITO MILITAR",(250,0,280),180,38)
    for i,(x,y) in enumerate(((1750,-1070),(3400,1070),(5150,-1070)),1):
        room("Setor %02d"%i,x,y,1000,850,320,True,"concrete")
        sign("Arquivo "+str(i),"SETOR %02d / ARQUIVO"%i,(x-520,y,250),180,23)
        mesh("Estante "+str(i),"SM_Shelf",(x+300,y+240,0))
        box("Mesa arquivo",(x+150,y,80),(175,80,12),"metal")
        for yy in (-30,30):
            box("Pasta arquivo",(x+150,y+yy,90),(42,27,5),"paint")
        lamp("Luz setor "+str(i),(x,y,275),2300,(210,225,240),650)
    for x,y in ((1150,500),(2500,-350),(4200,400),(5600,750)):
        box("Barreira concreto",(x,y,45),(225,55,90),"concrete")
    sign("Extracao","RESGATE / PONTO DE EXTRACAO",(450,-420,210),180,24)
    # Rescue van stand-in geometry; no third-party vehicle license needed.
    box("Resgate carroceria",(500,-850,100),(470,190,165),"paint")
    box("Resgate cabine",(700,-850,165),(150,180,100),"paint")
    box("Resgate vidro",(778,-850,175),(8,155,60),"metal")
    for x in (350,650):
        for y in (-955,-745):
            cylinder("Roda resgate",(x,y,45),(83,83,28),"metal",(90,0,0))
    box("Faixa resgate",(500,-950,130),(440,3,28),"rust")

def camera_pose(position,target):
    dx,dy,dz=[target[i]-position[i] for i in range(3)]
    return (0,math.degrees(math.atan2(dz,math.hypot(dx,dy))),math.degrees(math.atan2(dy,dx)))

def cinematic(name, shots):
    path=unique(ROOT+"/Cinematics/"+name)
    folder,basename=path.rsplit("/",1)
    seq=ASSETS.create_asset(basename,folder,u.LevelSequence,u.LevelSequenceFactoryNew())
    if seq is None:
        raise RuntimeError("Sequence create failed")
    seq.set_display_rate(u.FrameRate(numerator=30,denominator=1))
    end=round(shots[-1][1]*30)
    seq.set_playback_start(0)
    seq.set_playback_end(end)
    cuts=seq.add_track(u.MovieSceneCameraCutTrack) if hasattr(seq,"add_track") else seq.add_master_track(u.MovieSceneCameraCutTrack)
    for i,(start,stop,p0,p1,t0,t1,focal) in enumerate(shots):
        a=spawn(u.CineCameraActor,name+" Camera "+str(i+1),p0,camera_pose(p0,t0))
        comp=a.get_cine_camera_component()
        prop(comp,"current_focal_length",float(focal))
        optional(comp,"current_aperture",5.6)
        binding=seq.add_possessable(a)
        track=binding.add_track(u.MovieScene3DTransformTrack)
        section=track.add_section()
        s,e=round(start*30),round(stop*30)
        section.set_range(s,e)
        channels=section.get_all_channels() if hasattr(section,"get_all_channels") else section.get_channels()
        if len(channels)<9:
            raise RuntimeError("Camera transform channels incomplete")
        for frame,pos,target in ((s,p0,t0),(e-1,p1,t1)):
            values=(*pos,*camera_pose(pos,target),1,1,1)
            for j,val in enumerate(values):
                channels[j].add_key(time=u.FrameNumber(frame),new_value=float(val))
        cut=cuts.add_section()
        cut.set_range(s,e)
        cut.set_camera_binding_id(seq.get_binding_id(binding))
    if not EAL.save_loaded_asset(seq,False):
        raise RuntimeError("Sequence save failed")
    actor=spawn(u.LevelSequenceActor,name+" AutoPlay",(0,0,0))
    actor.set_sequence(seq)
    settings=actor.get_editor_property("playback_settings")
    for key,value in (("auto_play",True),("play_rate",1.0),("disable_movement_input",True),("disable_look_at_input",True),("hide_player",True),("hide_hud",True),("pause_at_end",False)):
        prop(settings,key,value)
    optional(settings,"restore_state",True)
    prop(actor,"playback_settings",settings)
    return path

def new_map(name):
    path=unique(ROOT+"/Maps/"+name)
    if not LEVEL.new_level(path,False):
        raise RuntimeError("Map creation failed: "+path)
    return path

def save_map():
    if not LEVEL.save_current_level():
        raise RuntimeError("Map save failed")

def target_actors(points):
    # Reuse original damage-reactive training targets, not pretend they are AI zombies.
    cls=u.load_class(None,"/Game/FPSTutorial/Core/BP_AI.BP_AI_C")
    if cls:
        for i,p in enumerate(points):
            spawn(cls,"Alvo de teste "+str(i+1),p,(0,0,180))

def set_startup_map(path):
    # Preserve every unrelated setting and the converted engine association.
    config = os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_config_dir()), "DefaultEngine.ini")
    backup = os.path.join(STATE, "DefaultEngine.before002.ini")
    if not os.path.isfile(backup):
        shutil.copy2(config, backup)
    with open(config, "r", encoding="utf-8-sig") as f:
        lines = f.read().splitlines()
    header = "[/Script/EngineSettings.GameMapsSettings]"
    value = path+"."+path.rsplit("/",1)[-1]
    values = {"EditorStartupMap":value, "GameDefaultMap":value}
    if header not in lines:
        lines.extend(["",header])
    start=lines.index(header)+1
    stop=next((i for i in range(start,len(lines)) if lines[i].lstrip().startswith("[")),len(lines))
    for key,val in values.items():
        indices=[i for i in range(start,stop) if lines[i].split("=",1)[0].strip()==key]
        if indices:
            for i in indices:
                lines[i]=key+"="+val
        else:
            lines.insert(stop,key+"="+val)
            stop+=1
    temp=config+".subsolo.tmp"
    with open(temp,"w",encoding="utf-8",newline="\n") as f:
        f.write("\n".join(lines)+"\n")
    os.replace(temp,config)

def main():
    global CUBE,CYL,M
    if os.path.isfile(MARK):
        with open(MARK,encoding="utf-8") as f:
            info=json.load(f)
        if info.get("build")==BUILD and all(EAL.does_asset_exist(info[k]) for k in ("station","base","intro","arrival")):
            log("Build 002 already generated. Assets preserved.")
            return
    log("Generating native maps and sequences. Existing FPS assets are read only.")
    for folder in (ROOT,ROOT+"/Maps",ROOT+"/Cinematics"):
        if not EAL.does_directory_exist(folder):
            EAL.make_directory(folder)
    CUBE=asset("/Engine/BasicShapes/Cube.Cube")
    CYL=asset("/Engine/BasicShapes/Cylinder.Cylinder")
    M={k:material(v) for k,v in {"grime":"M_Concrete_Grime","concrete":"M_Concrete_Poured","metal":"M_Metal_Steel","rust":"M_Metal_Rust","brick":"M_Brick_Clay_Old","road":"M_CobbleStone_Smooth","paint":"M_Basic_Wall"}.items()}
    first=new_map("L_Estacao06_B002")
    outdoor()
    station()
    street(3350)
    player((240,0,105))
    target_actors([(2030,240,100),(4520,450,100),(7000,-390,100)])
    intro=cinematic("LS_Estacao06_B002",[
        (0,3,(200,-150,210),(430,-100,190),(850,0,175),(1150,0,160),24),
        (3,7,(1080,170,185),(1450,170,185),(1300,365,130),(1530,535,155),28)
    ])
    save_map()
    second=new_map("L_Base17_B002")
    outdoor()
    base()
    # Small approach-road vignette for the first shot; connected to the base gate.
    floor("Acesso oeste",-1800,0,-900,900,"road")
    sign("Chegada","42 MINUTOS DEPOIS / ACESSO OESTE",(-350,-280,230),180,25)
    player((700,0,105))
    target_actors([(1700,300,100),(3500,-500,100),(4900,400,100)])
    arrival=cinematic("LS_ChegadaBase17_B002",[
        (0,3,(-1500,-320,160),(-1050,-220,160),(-350,0,155),(0,0,155),24),
        (3,9,(-850,0,155),(300,0,155),(500,0,180),(1500,0,180),25),
        (9,14,(800,-1550,1700),(2600,-1100,1250),(3300,0,100),(4500,0,140),28),
        (14,17,(620,100,260),(720,0,165),(2000,0,150),(2200,0,150),24)
    ])
    save_map()
    if not LEVEL.load_level(first):
        raise RuntimeError("Could not open station map")
    try:
        set_startup_map(first)
    except Exception as e:
        log("Startup map configuration not changed: "+str(e))
    result={"build":BUILD,"station":first,"base":second,"intro":intro,"arrival":arrival,"status":"generated"}
    temp=MARK+".tmp"
    with open(temp,"w",encoding="utf-8") as f:
        json.dump(result,f,indent=2)
    os.replace(temp,MARK)
    log("SUCCESS: "+json.dumps(result))
    log("Press Play in the station. Base17 is a separate playable map; mission transitions and infected AI are not implemented.")

def run():
    try:
        main()
    except Exception:
        message=traceback.format_exc()
        log(message)
        u.log_error("[SUBSOLO] Generation failed. See Saved/SubsoloBuild/build-002.log")


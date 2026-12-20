# SUBSOLO UE5 - original level and sequence authoring, editor only.
import os
import json
import math
import random
import traceback
import shutil
import time
import unreal as u

ROOT = "/Game/Subsolo"
BUILD = 4
LEVEL = u.get_editor_subsystem(u.LevelEditorSubsystem)
ACTORS = u.get_editor_subsystem(u.EditorActorSubsystem)
EDIT = u.get_editor_subsystem(u.UnrealEditorSubsystem)
ASSETS = u.AssetToolsHelpers.get_asset_tools()
EAL = u.EditorAssetLibrary
STATE = os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_saved_dir()), "SubsoloBuild")
MARK = os.path.join(STATE, "build-004.json")
LOG = os.path.join(STATE, "build-004.log")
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
    prop(c,"intensity",2.4)
    optional(c,"atmosphere_sun_light",True)
    optional(c,"mobility",u.ComponentMobility.MOVABLE)
    spawn(u.SkyAtmosphere,"Atmosfera",(0,0,0))
    sky=spawn(u.SkyLight,"Luz ambiente",(0,0,500))
    sc=sky.get_component_by_class(u.SkyLightComponent)
    optional(sc,"mobility",u.ComponentMobility.MOVABLE)
    optional(sc,"real_time_capture",True)
    optional(sc,"intensity",0.60)
    fog=spawn(u.ExponentialHeightFog,"Neblina leve",(0,0,0))
    fc=fog.get_component_by_class(u.ExponentialHeightFogComponent)
    prop(fc,"fog_density",0.0045)
    optional(fc,"fog_height_falloff",0.2)
    optional(fc,"volumetric_fog",True)
    pp=spawn(u.PostProcessVolume,"Fotografia SUBSOLO",(0,0,0))
    prop(pp,"unbound",True)
    settings=pp.get_editor_property("settings")
    for key,val in (("motion_blur_amount",0.0),("film_grain_intensity",0.045),("vignette_intensity",0.22),("scene_fringe_intensity",0.18),("bloom_intensity",0.20),("auto_exposure_speed_up",1.5),("auto_exposure_speed_down",1.0)):
        optional(settings,"override_"+key,True)
        optional(settings,key,val)
    prop(pp,"settings",settings)
    try:
        lens=bodycam_lens()
        # Do not auto-activate an unverified custom shader on the main map.
        # Native camera postprocess remains enabled by default.
        if os.path.isfile(os.path.join(STATE,"enable-custom-lens.txt")):
            pp.add_or_update_blendable(lens,1.0)
        else:
            log("Experimental lens asset saved; default optics remain active.")
    except Exception as exc:
        log("Lens material unavailable; standard postprocess retained: "+str(exc))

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
    # Original modular wall mesh, split into near-native 4m panels.
    count=max(1,math.ceil(length/400.0))
    step=length/count
    angle=math.radians(yaw)
    result=None
    for i in range(count):
        t=(i+.5)*step-length/2
        p=(x+math.cos(angle)*t,y+math.sin(angle)*t,z)
        try:
            result=fitted_mesh(label+" painel "+str(i+1),"/Game/StarterContent/Architecture/Wall_400x300",p,(step,24,height),yaw,M[mat])
        except Exception as exc:
            log("Wall module fallback: "+str(exc))
            result=box(label,p,(step,24,height),mat,yaw)
    return result

def fitted_mesh(label,path,center,size,yaw=0,material_override=None,solid=True):
    # Use measured source bounds, not assumed pivot or authored orientation.
    sm=asset(path)
    a=spawn(u.StaticMeshActor,label,center)
    c=a.static_mesh_component
    try:
        c.set_static_mesh(sm)
        b=sm.get_bounding_box()
        lo,hi=b.min,b.max
        dims=[max(0.1,hi.x-lo.x),max(0.1,hi.y-lo.y),max(0.1,hi.z-lo.z)]
        # Architectural modules are authored either along X or along Y.
        swap=dims[1]>dims[0]
        native_size=(size[1],size[0],size[2]) if swap else size
        a.set_actor_scale3d(vec(tuple(native_size[i]/dims[i] for i in range(3))))
        a.set_actor_rotation(rot((0,0,yaw-90 if swap else yaw)),False)
        origin,extent=a.get_actor_bounds(False)
        a.set_actor_location(vec((center[0]+center[0]-origin.x,center[1]+center[1]-origin.y,center[2]+center[2]-origin.z)),False,True)
        if material_override is not None:
            for i in range(c.get_num_materials()):
                c.set_material(i,material_override)
        if not solid:
            c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        return a
    except Exception:
        ACTORS.destroy_actor(a)
        raise

def detail_mesh(label,path,center,size,yaw=0,solid=False):
    try:
        return fitted_mesh(label,path,center,size,yaw,None,solid)
    except Exception as exc:
        log("Optional detail "+label+": "+str(exc))
        return None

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

# Build 004: environment art pass using licensed, local StarterContent only.
# Keep large collision volumes separate from surface relief and dressing.
def decor(label, pos, size, mat, yaw=0):
    a=box(label,pos,size,mat,yaw)
    a.static_mesh_component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    optional(a.static_mesh_component,"cast_shadow",False)
    return a

def local_prop(label,name,pos,scale=(1,1,1),yaw=0,solid=True):
    a=mesh(label,name,pos,scale,yaw)
    if not solid:
        a.static_mesh_component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    return a

def paint_material(name, rgb, roughness, metallic=0.0, emissive=0.0):
    # Small, original material graph. Existing library materials remain untouched.
    folder=ROOT+"/Materials"
    if not EAL.does_directory_exist(folder):
        EAL.make_directory(folder)
    path=folder+"/"+name
    if EAL.does_asset_exist(path):
        return asset(path)
    m=ASSETS.create_asset(name,folder,u.Material,u.MaterialFactoryNew())
    ml=u.MaterialEditingLibrary
    def value(cls, propname, value, y, output):
        node=ml.create_material_expression(m,cls,-250,y)
        prop(node,propname,value)
        ml.connect_material_property(node,"",output)
    col=u.LinearColor(r=rgb[0],g=rgb[1],b=rgb[2],a=1.0)
    value(u.MaterialExpressionConstant3Vector,"constant",col,0,u.MaterialProperty.MP_BASE_COLOR)
    value(u.MaterialExpressionConstant,"r",float(roughness),160,u.MaterialProperty.MP_ROUGHNESS)
    value(u.MaterialExpressionConstant,"r",float(metallic),260,u.MaterialProperty.MP_METALLIC)
    if emissive>0:
        value(u.MaterialExpressionConstant3Vector,"constant",u.LinearColor(r=rgb[0]*emissive,g=rgb[1]*emissive,b=rgb[2]*emissive,a=1),360,u.MaterialProperty.MP_EMISSIVE_COLOR)
    ml.recompile_material(m)
    EAL.save_loaded_asset(m,False)
    return m

def wet_ground():
    # Sample the local concrete albedo and normal in world-space XY; no
    # stretched UVs when the road is a long static mesh.
    folder=ROOT+"/Materials"
    path=folder+"/M_WeatheredRoad004"
    if EAL.does_asset_exist(path):
        return asset(path)
    m=ASSETS.create_asset("M_WeatheredRoad004",folder,u.Material,u.MaterialFactoryNew())
    ml=u.MaterialEditingLibrary
    def node(cls,x,y):
        return ml.create_material_expression(m,cls,x,y)
    def link(a,b,pin,output=""):
        if not ml.connect_material_expressions(a,output,b,pin):
            raise RuntimeError("Material graph connection failed: "+pin)
    wp=node(u.MaterialExpressionWorldPosition,-1000,0)
    xy=node(u.MaterialExpressionComponentMask,-800,0)
    prop(xy,"r",True);prop(xy,"g",True);prop(xy,"b",False);prop(xy,"a",False)
    link(wp,xy,"Input")
    uv=node(u.MaterialExpressionMultiply,-600,0)
    prop(uv,"const_b",0.004)
    link(xy,uv,"A")
    tex=node(u.MaterialExpressionTextureSample,-400,0)
    prop(tex,"texture",asset("/Game/StarterContent/Textures/T_Concrete_Grime_D"))
    link(uv,tex,"UVs")
    tint=node(u.MaterialExpressionMultiply,-120,0)
    tint_color=node(u.MaterialExpressionConstant3Vector,-400,180)
    prop(tint_color,"constant",u.LinearColor(r=.34,g=.37,b=.39,a=1))
    link(tex,tint,"A","RGB");link(tint_color,tint,"B")
    ml.connect_material_property(tint,"",u.MaterialProperty.MP_BASE_COLOR)
    normal=node(u.MaterialExpressionTextureSample,-400,390)
    prop(normal,"texture",asset("/Game/StarterContent/Textures/T_Concrete_Poured_N"))
    prop(normal,"sampler_type",u.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    link(uv,normal,"UVs")
    ml.connect_material_property(normal,"RGB",u.MaterialProperty.MP_NORMAL)
    rough=node(u.MaterialExpressionConstant,-200,560)
    prop(rough,"r",0.46)
    ml.connect_material_property(rough,"",u.MaterialProperty.MP_ROUGHNESS)
    ml.recompile_material(m)
    EAL.save_loaded_asset(m,False)
    return m

def art_materials():
    for key, rgb, r, metal, e, fallback in (
        ("charcoal",(.035,.045,.047),.8,0,0,"grime"),
        ("olive",(.105,.125,.095),.68,0,0,"metal"),
        ("warning",(.46,.25,.055),.65,0,0,"rust"),
        ("ivory",(.60,.60,.54),.7,0,0,"paint"),
        ("emergency",(.45,.075,.018),.43,0,4,"rust"),
        ("tube",(.72,.86,.91),.35,0,3,"paint"),
        ("glassdark",(.038,.057,.067),.24,.2,0,"metal"),
    ):
        try:
            M[key]=paint_material("M_"+key+"003",rgb,r,metal,e)
        except Exception as exc:
            log("Material "+key+" fallback: "+str(exc));M[key]=M[fallback]
    try:
        M["road"]=wet_ground()
    except Exception as exc:
        log("Weathered road fallback: "+str(exc))
        M["road"]=material("M_Concrete_Grime")

def pipe_run(label,x0,x1,y,z,r,mat="rust"):
    for start in range(x0,x1,400):
        length=min(400,x1-start)
        cylinder(label,(start+length/2,y,z),(r,r,length),mat,(0,90,0))
        cylinder(label+" flange",(start+length-5,y,z),(r*1.3,r*1.3,10),"metal",(0,90,0))
        decor(label+" suporte",(start+length-5,y,z+38),(14,65,15),"metal")

def modular_trim(label,x0,x1,y,z,mat):
    for x in range(x0,x1,300):
        length=min(300,x1-x)
        decor(label,(x+length/2,y,z),(length-2,6,24),mat)

def station_art():
    # Distinct maintenance, machine and archive spaces; keep center clear.
    for side in (-1,1):
        y=side*555
        modular_trim("Rodape metal",20,3300,y,19,"charcoal")
        modular_trim("Faixa industrial",20,3300,y,130,"olive")
        for x in (350,700,1150,1640,2120,2550,3080):
            box("Pilastro estrutural",(x,side*540,155),(42,42,310),"concrete")
        pipe_run("Rede hidrante",120,3240,side*455,265,18)
        pipe_run("Conduite",120,3240,side*515,230,8,"metal")
    for x in range(180,3200,225):
        decor("Junta piso",(x,0,0.8),(2.5,1060,1.2),"charcoal")
    for y in (-285,285):
        for x in range(100,3240,150):
            decor("Linha manutencao",(x,y,1.3),(105,8,1),"warning")
    for x in (260,730,1200,1670,2140,2610,3080):
        decor("Difusor luz fria",(x,0,294),(100,32,6),"tube")
    # Real furniture and props from the local asset pack, not primitive figures.
    local_prop("Mesa de manutencao","SM_TableRound",(460,-390,0),(.85,.85,.85))
    local_prop("Cadeira deslocada","SM_Chair",(360,-310,0),(1,1,1),33)
    local_prop("Armario de ferramentas","SM_Shelf",(660,460,0),(1,1,1),90)
    local_prop("Estante de deposito","SM_Shelf",(2640,440,0),(1,1,1),-90)
    local_prop("Porta de manutencao","SM_Door",(970,-540,0),(1,1,1),0,False)
    for x in (850,1900,2850):
        for y in (-195,195):
            box("Marco reforcado",(x,y,145),(38,28,290),"metal")
        box("Marco superior",(x,0,252),(38,390,28),"metal")
    for i in range(5):
        decor("Disjuntor painel",(1500+i*12,511,160),(7,8,20),"charcoal")
    decor("Indicador emergencia",(1530,510,195),(24,8,9),"emergency")
    for i in range(6):
        decor("Grade ventilacao",(2080+i*12,548,210),(7,10,65),"charcoal")
    sign("Aviso quadro","ALTA TENSAO",(1530,505,242),-90,14,(242,187,80))
    lamp("Luz quente manutencao",(1480,375,245),700,(255,150,70),480)
    lamp("Luz fim corredor",(3190,0,270),1800,(157,207,201),600)

def building_art(x,y,side,i,rng):
    facade_y=y-side*322
    # Facades consist of recessed frames, tinted panes, sills and roofs.
    for xx in (x-220,x+220):
        decor("Caixilho exterior",(xx,facade_y-side*7,205),(161,15,116),"charcoal")
        decor("Vidro escuro",(xx,facade_y-side*16,205),(140,7,95),"glassdark")
        decor("Divisoria janela",(xx,facade_y-side*21,205),(6,6,100),"metal")
        decor("Peitoril",(xx,facade_y-side*27,149),(172,32,8),"concrete")
    box("Beiral",(x,facade_y-side*18,344),(720,95,15),"concrete")
    for z in (38,310):
        decor("Moldura fachada",(x,facade_y-side*6,z),(700,12,15),"concrete")
    if i%3==0:
        box("Casa de maquinas",(x+100,y+65,415),(280,210,135),"brick")
    if i%2==0:
        for xx in (x-320,x+320):
            cylinder("Calha pluvial",(xx,facade_y-side*17,165),(13,13,330),"metal")
    sign("Numero predial",str(20+i*3),(x-380,y-side*100,230),180,16,(210,220,213))
    if side==1:
        local_prop("Vegetacao lateral","SM_Bush",(x+260,y-side*415,0),(.8,.8,.65),rng.uniform(0,360),False)

def street_art(x0=3350):
    rng=random.Random(3103)
    for side in (-1,1):
        for x in range(x0+100,x0+6400,300):
            box("Meio-fio",(x,side*519,7),(290,18,14),"concrete")
        for x in range(x0+300,x0+6300,420):
            decor("Junta calcada",(x,side*650,16.9),(3,245,1),"charcoal")
    for i,x in enumerate(range(x0+700,x0+5900,1050)):
        for side in (-1,1):
            building_art(x,side*1100,side,i,rng)
            if i%2==0:
                local_prop("Banco abandonado","SM_Chair",(x-150,side*710,17),(1,1,1),rng.choice((90,-90)),True)
        for offset in (0,140,260):
            local_prop("Detrito pedra","SM_Rock",(x+offset,rng.choice((-430,430)),3),(.22,.19,.09),rng.uniform(0,360),False)
    for x in range(x0+210,x0+6400,380):
        for side in (-1,1):
            local_prop("Mato junto ao muro","SM_Bush",(x,side*rng.uniform(800,930),0),(.55,.55,.40),rng.uniform(0,360),False)
    sign("Comercio abandonado","FARMACIA 24H",(x0+315,-900,280),180,32,(210,220,202))
    local_prop("Cadeira farmacia","SM_Chair",(x0+630,-1070,0))
    local_prop("Prateleira farmacia","SM_Shelf",(x0+810,-1250,0),(1,1,1),90)
    local_prop("Balcao farmacia","SM_TableRound",(x0+720,-1040,0))
    box("Radio bancada",(x0+5900,-420,50),(120,70,95),"metal")
    decor("Indicador radio",(x0+5900,-420,113),(15,15,5),"emergency")
    lamp("Luz de resgate",(x0+5900,-390,220),650,(238,190,118),450)

def base_art():
    rng=random.Random(1703)
    for y in (-1983,1983):
        for x in range(250,6700,400):
            box("Contraforte muro",(x,y,150),(52,62,300),"concrete")
        pipe_run("Canaleta perimetro",100,6600,y-30 if y>0 else y+30,220,10,"metal")
    for x in range(650,6500,460):
        for y in (-1750,1750):
            local_prop("Vegetacao perimetro","SM_Bush",(x,y,0),(.7,.7,.55),rng.uniform(0,360),False)
    for i,(x,y) in enumerate(((1750,-1070),(3400,1070),(5150,-1070)),1):
        for dy in (-270,270):
            decor("Faixa base militar",(x-516,y+dy,110),(8,210,26),"olive")
        box("Marquise setor",(x-545,y,288),(125,240,18),"metal")
        local_prop("Mesa trabalho","SM_TableRound",(x-110,y+245,0),(.85,.85,.85))
        local_prop("Cadeira arquivo","SM_Chair",(x-190,y+120,0),(1,1,1),45)
        local_prop("Prateleira lateral","SM_Shelf",(x+250,y-260,0),(1,1,1),180)
        for dy in (-200,200):
            decor("Difusor arquivo",(x,y+dy,307),(90,34,7),"tube")
        sign("Identificacao arquivo","ARQUIVO / %02d"%i,(x+142,y,122),180,13,(240,200,80))
    for x in range(1050,5900,300):
        decor("Faixa pátio",(x,0,1),(135,10,1),"ivory")
    # Improve the existing ambulance silhouette with windscreen, side windows
    # and trim, without claiming a detailed licensed vehicle model.
    for y in (-947,-753):
        decor("Vidro lateral",(690,y,183),(118,6,62),"glassdark")
        decor("Friso carroceria",(490,y,92),(410,5,12),"charcoal")
    decor("Parabrisa",(779,-850,194),(7,148,47),"glassdark")
    decor("Giroflex",(500,-850,220),(85,40,18),"emergency")
    lamp("Resgate sinal",(500,-850,250),700,(235,80,25),400)

def bodycam_lens():
    # Native post-process material: scene texture sampling with a gentle
    # radial barrel warp. Center and central aiming region stay nearly fixed.
    folder=ROOT+"/Materials"
    if not EAL.does_directory_exist(folder):
        EAL.make_directory(folder)
    path=folder+"/M_BodycamLens004"
    if EAL.does_asset_exist(path):
        return asset(path)
    m=ASSETS.create_asset("M_BodycamLens004",folder,u.Material,u.MaterialFactoryNew())
    ml=u.MaterialEditingLibrary
    prop(m,"material_domain",u.MaterialDomain.MD_POST_PROCESS)
    uv=ml.create_material_expression(m,u.MaterialExpressionScreenPosition,-900,0)
    scene=ml.create_material_expression(m,u.MaterialExpressionSceneTexture,-450,100)
    prop(scene,"scene_texture_id",u.SceneTextureId.PPI_POST_PROCESS_INPUT0)
    custom=ml.create_material_expression(m,u.MaterialExpressionCustom,-100,0)
    prop(custom,"output_type",u.CustomMaterialOutputType.CMOT_FLOAT3)
    args=[]
    for name in ("Viewport","Reference"):
        v=u.CustomInput()
        prop(v,"input_name",name)
        args.append(v)
    prop(custom,"inputs",args)
    prop(custom,"code", """float2 p=Viewport.xy*2.0-1.0;
float r2=dot(p,p);
float edge=smoothstep(0.10,1.50,r2);
float2 q=0.5+p*(0.5*(1.0-0.070*edge));
q=clamp(q,0.001,0.999);
float2 texuv=ViewportUVToSceneTextureUV(q,14);
float3 color=SceneTextureLookup(texuv,14,true).rgb;
return color+Reference.rgb*0.0000001;""")
    # Reference explicitly supplies a scene texture dependency to the compiler.
    if not ml.connect_material_expressions(uv,"ViewportUV",custom,"Viewport"):
        raise RuntimeError("ScreenPosition viewport output unavailable")
    if not ml.connect_material_expressions(scene,"Color",custom,"Reference"):
        raise RuntimeError("SceneTexture dependency unavailable")
    if not ml.connect_material_property(custom,"",u.MaterialProperty.MP_EMISSIVE_COLOR):
        raise RuntimeError("Postprocess output unavailable")
    ml.recompile_material(m)
    EAL.save_loaded_asset(m,False)
    return m

def station_detail004():
    # Actual local ceiling lamps, modular frames, doors and equipment.
    for x in (260,730,1200,1670,2140,2610,3080):
        detail_mesh("Luminaria original", "/Game/StarterContent/Props/SM_Lamp_Ceiling",(x,0,285),(110,50,24),0)
    for x in (850,1900,2850):
        detail_mesh("Marco arquitetonico", "/Game/StarterContent/Props/SM_DoorFrame",(x,0,145),(32,355,285),90)
    for x,y in ((620,-540),(2450,540)):
        detail_mesh("Luminaria parede", "/Game/StarterContent/Props/SM_Lamp_Wall",(x,y,215),(35,36,55),90)
    for x,y in ((500,350),(2240,-340)):
        detail_mesh("Pilar tecnico", "/Game/StarterContent/Props/SM_PillarFrame300",(x,y,150),(70,70,300))
    # Small detailed objects near the work areas, leaving walking space clear.
    for x,y in ((550,-420),(2670,390)):
        local_prop("Cadeira manutencao","SM_Chair",(x,y,0),(.9,.9,.9),-20)
    for x in range(500,3000,500):
        decor("Placa de manutencao",(x,552,207),(50,4,35),"charcoal")
        sign("Numero tecnico","P-%02d"%(x//500),(x,548,208),-90,12,(195,202,184))

def street_detail004(x0):
    for i,x in enumerate(range(x0+700,x0+5900,1050)):
        for side in (-1,1):
            y=side*1100
            for xx in (x-220,x+220):
                detail_mesh("Janela moldura original","/Game/StarterContent/Props/SM_WindowFrame",(xx,y-side*344,205),(157,16,110),0)
                detail_mesh("Vidro original","/Game/StarterContent/Props/SM_GlassWindow",(xx,y-side*350,205),(139,7,93),0)
            detail_mesh("Porta original","/Game/StarterContent/Props/SM_Door",(x-365,y+180,110),(22,125,220),90)
            if i%2==0:
                detail_mesh("Pilar varanda","/Game/StarterContent/Props/SM_PillarFrame300",(x-375,y-side*385,150),(50,50,300))
        local_prop("Banco de espera","SM_Couch",(x+200,710,16),(.8,.8,.8),0,True)

def base_detail004():
    for x,y in ((1750,-1070),(3400,1070),(5150,-1070)):
        detail_mesh("Marco de acesso original","/Game/StarterContent/Props/SM_DoorFrame",(x-510,y,140),(30,145,280),90)
        for dy in (-240,240):
            detail_mesh("Luminaria arquivo original","/Game/StarterContent/Props/SM_Lamp_Ceiling",(x,y+dy,299),(105,50,20))
        local_prop("Cadeira escritorio","SM_Chair",(x+80,y+125,0),(1,1,1),90)
    for x in (300,6300):
        for y in (-1750,1750):
            detail_mesh("Escada torre","/Game/StarterContent/Props/SM_Stairs",(x+245,y,240),(310,120,480),0,False)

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
        optional(comp,"current_aperture",8.0)
        try:
            optional(comp,"focus_settings",u.CameraFocusSettings(focus_method=u.CameraFocusMethod.DISABLE))
        except Exception as exc:
            log("Camera focus default: "+str(exc))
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

def safe_cinematic(name,shots):
    try:
        return cinematic(name,shots)
    except Exception:
        log("Cinematic generation failed; playable map retained: "+traceback.format_exc())
        return None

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
            a=spawn(cls,"Infectado provisório "+str(i+1),p,(0,0,180))
            prop(a,"tags",[u.Name("SubsoloInfected004")])

def set_startup_map(path):
    # Preserve every unrelated setting and the converted engine association.
    config = os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_config_dir()), "DefaultEngine.ini")
    backup = os.path.join(STATE, "DefaultEngine.before004.ini")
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
        if info.get("build")==BUILD and all(EAL.does_asset_exist(info[k]) for k in ("station","base")):
            log("Build 004 already generated. Assets preserved.")
            return
    log("Generating native maps and sequences. Existing FPS assets are read only.")
    for folder in (ROOT,ROOT+"/Maps",ROOT+"/Cinematics"):
        if not EAL.does_directory_exist(folder):
            EAL.make_directory(folder)
    CUBE=asset("/Engine/BasicShapes/Cube.Cube")
    CYL=asset("/Engine/BasicShapes/Cylinder.Cylinder")
    M={k:material(v) for k,v in {"grime":"M_Concrete_Grime","concrete":"M_Concrete_Poured","metal":"M_Metal_Steel","rust":"M_Metal_Rust","brick":"M_Brick_Clay_Old","road":"M_CobbleStone_Smooth","paint":"M_Basic_Wall"}.items()}
    art_materials()
    first=new_map("L_Estacao06_B004")
    outdoor()
    station()
    station_art()
    station_detail004()
    street(3350)
    street_art()
    street_detail004(3350)
    player((240,0,105))
    target_actors([(2030,240,100),(4520,450,100),(7000,-390,100),(8710,300,100)])
    intro=safe_cinematic("LS_Estacao06_B004",[
        (0,3,(180,-105,153),(410,-80,161),(840,0,169),(900,0,164),30),
        (3,6,(1060,165,182),(1250,130,180),(1300,365,145),(1530,535,165),37),
        (6,9,(230,-12,163),(240,0,165),(960,0,160),(1120,0,165),28)
    ])
    save_map()
    second=new_map("L_Base17_B004")
    outdoor()
    base()
    base_art()
    base_detail004()
    # Small approach-road vignette for the first shot; connected to the base gate.
    floor("Acesso oeste",-1800,0,-900,900,"road")
    sign("Chegada","42 MINUTOS DEPOIS / ACESSO OESTE",(-350,-280,230),180,25)
    player((700,0,105))
    target_actors([(1700,300,100),(3500,-500,100),(4900,400,100),(5500,-300,100),(6100,350,100)])
    arrival=safe_cinematic("LS_ChegadaBase17_B004",[
        (0,3,(-1480,-310,165),(-1060,-190,161),(-350,0,155),(0,0,155),32),
        (3,9,(-800,0,160),(270,0,160),(500,0,180),(1500,0,180),28),
        (9,14,(900,-1450,1600),(2300,-1000,1250),(3300,0,100),(4500,0,140),35),
        (14,17,(700,-80,205),(700,0,165),(2000,0,155),(2200,0,155),28)
    ])
    save_map()
    if not LEVEL.load_level(first):
        raise RuntimeError("Could not open station map")
    try:
        set_startup_map(first)
    except Exception as e:
        log("Startup map configuration not changed: "+str(e))
    result={"build":BUILD,"station":first,"base":second,"intro":intro,"arrival":arrival,"status":"generated" if intro and arrival else "maps_generated_cinematic_partial"}
    temp=MARK+".tmp"
    with open(temp,"w",encoding="utf-8") as f:
        json.dump(result,f,indent=2)
    os.replace(temp,MARK)
    log("SUCCESS: "+json.dumps(result))
    log("Press Play in the station. Build 004: modular architecture, optional lens, editor-only infection preview. Base17 remains separate; chapter transitions pending.")

def run():
    try:
        main()
    except Exception:
        message=traceback.format_exc()
        log(message)
        u.log_error("[SUBSOLO] Generation failed. See Saved/SubsoloBuild/build-004.log")


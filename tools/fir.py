"""Render CC0 Poly Haven firs as transparent foreground cut-outs.
usage: blender -b fir.blend --disable-autoexec -P fir.py -- size samples object:cx:cz:width:out.png ..."""
import bpy, sys, math
size, spp, *jobs = sys.argv[sys.argv.index('--') + 1:]
jobs = [j.split(':', 4) for j in jobs]
S = bpy.context.scene; keep = {j[0] for j in jobs}; DIST = 6
for o in list(S.objects):
    if o.name not in keep: bpy.data.objects.remove(o, do_unlink=True)
    else: o.location = (0, 0, 0)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam
cam.rotation_euler = (math.pi / 2, 0, 0)
cam.data.dof.use_dof = True; cam.data.dof.focus_distance = DIST - 1; cam.data.dof.aperture_fstop = 1.4
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); S.collection.objects.link(sun)
sun.data.energy = 4; sun.data.color = (1, .86, .66); sun.data.angle = .02; sun.rotation_euler = (math.radians(55), 0, math.radians(150))
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.42, .55, .6, 1); bg.inputs[1].default_value = .55
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = int(spp); S.cycles.use_denoising = True
S.render.threads_mode = 'FIXED'; S.render.threads = 10
S.render.use_persistent_data = True
S.render.film_transparent = True; S.render.resolution_x = S.render.resolution_y = int(size); S.render.resolution_percentage = 100
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'
for name, cx, cz, width, out in jobs:
    for o in S.objects:
        if o.type == 'MESH': o.hide_render = o.name != name
    cam.location = (float(cx), -DIST, float(cz)); cam.data.angle = 2 * math.atan(float(width) / 2 / DIST)
    S.render.filepath = out; bpy.ops.render.render(write_still=True); print('DONE', out, flush=True)

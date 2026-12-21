import bpy
bpy.ops.wm.open_mainfile(filepath='/home/user/box/shots.blend')
sc = bpy.context.scene
sc.cycles.samples = 28; sc.render.resolution_percentage = 100
sc.frame_start, sc.frame_end = 248, 267
sc.render.filepath = '/home/user/box/shots/c'
sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(animation=True)

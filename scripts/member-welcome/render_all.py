import bpy, sys
bpy.ops.wm.open_mainfile(filepath='/home/user/box/box.blend')
sc = bpy.context.scene
sc.cycles.samples = 28
sc.frame_start = 22
sc.frame_end = 121
sc.render.resolution_percentage = 100
sc.render.filepath = '/home/user/box/frames/f'
sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(animation=True)

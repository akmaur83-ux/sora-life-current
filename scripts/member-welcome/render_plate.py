import bpy
bpy.ops.wm.open_mainfile(filepath='/home/user/box/shots.blend')
sc = bpy.context.scene
sc.cycles.samples = 40; sc.render.resolution_percentage = 100
bpy.data.objects['Card'].hide_render = True
sc.frame_set(267)
sc.render.filepath = '/home/user/box/shots/plate.png'
bpy.ops.render.render(write_still=True)

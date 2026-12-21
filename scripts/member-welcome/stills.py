import bpy, sys
args = sys.argv[sys.argv.index('--') + 1:]
out, pct, spp = args[0], int(args[1]), int(args[2]); frames = [int(f) for f in args[3:]]
sc = bpy.context.scene
sc.render.resolution_percentage = pct; sc.cycles.samples = spp
for f in frames:
    sc.frame_set(f); sc.render.filepath = f'{out}/f{f:04d}.png'
    bpy.ops.render.render(write_still=True)

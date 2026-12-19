import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune,weld,simplify,quantize,meshopt,dedup} from '@gltf-transform/functions';import {MeshoptSimplifier,MeshoptEncoder} from 'meshoptimizer';
await MeshoptEncoder.ready;await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const d=await io.read('../out/vehicle_raw.glb');
for(const n of d.getRoot().listNodes())if(n.getName().startsWith('hull_cutaway'))n.dispose();
await d.transform(prune(),simplify({simplifier:MeshoptSimplifier,ratio:.5,error:.0004}),dedup(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14,quantizeNormal:10}));
await io.write('../out/web/isonavi-1.glb',d);console.log(d.getRoot().listNodes().length,'nodes');

import {goldenGeometry} from './GoldenCoat.js';
const start=performance.now();
const mesh=goldenGeometry(),index=mesh.index.array;
const arrays=Object.fromEntries(Object.entries(mesh.attributes).map(([key,a])=>[key,a.array]));
self.postMessage({arrays,index,ms:performance.now()-start},[index.buffer,...Object.values(arrays).map(a=>a.buffer)]);
self.close();

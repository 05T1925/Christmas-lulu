import {makeWoods} from './Cabin.js';
import {lace} from './CabinWindow.js';

// CPU preparation only, no renderer and no animation loop. Transfer ownership
// rather than structured-cloning mesh data or retaining it at the tree.
self.onmessage=({data})=>{
  const begin=performance.now(),m=makeWoods({}),g=m.geometry;
  const attributes=Object.fromEntries(Object.entries(g.attributes).map(([key,a])=>[key,a.array]));
  const index=g.index.array;
  self.postMessage({attributes,index,ms:performance.now()-begin},[index.buffer,...Object.values(attributes).map(a=>a.buffer)]);
  if(data.frost){
    const start=performance.now(),bytes=lace().image.data;
    self.postMessage({ice:bytes,ms:performance.now()-start},[bytes.buffer]);
  }
  self.close();
};

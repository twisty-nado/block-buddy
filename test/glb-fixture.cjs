// Minimal animated glTF binary exercises the real loader and AnimationMixer.
module.exports=function fixture(){
  const values=[-.8,0,0,.8,0,0,0,2,0, 0,0,1,0,0,1,0,0,1, 0,1,2, 0,0,0,0,.1,0,0,0,0];
  const binary=Buffer.from(new Float32Array(values).buffer);
  const gltf={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'AnimatedBuddy',mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},material:0}]}],materials:[{pbrMetallicRoughness:{baseColorFactor:[.4,.9,.6,1],metallicFactor:0,roughnessFactor:1},doubleSided:true}],buffers:[{byteLength:binary.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:36},{buffer:0,byteOffset:72,byteLength:12},{buffer:0,byteOffset:84,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-.8,0,0],max:[.8,2,0]},{bufferView:1,componentType:5126,count:3,type:'VEC3'},{bufferView:2,componentType:5126,count:3,type:'SCALAR',min:[0],max:[2]},{bufferView:3,componentType:5126,count:3,type:'VEC3'}],animations:[{name:'Idle',samplers:[{input:2,output:3,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'translation'}}]}]};
  let json=Buffer.from(JSON.stringify(gltf));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+binary.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
  const chunk=Buffer.alloc(8);chunk.writeUInt32LE(binary.length);chunk.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,json,chunk,binary]);
};

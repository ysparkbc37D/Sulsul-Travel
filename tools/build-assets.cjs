const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const assets = [
  ['leaflet/dist/leaflet.js','leaflet/leaflet.js'],
  ['leaflet/dist/leaflet.css','leaflet/leaflet.css'],
  ['leaflet/dist/images','leaflet/images'],
  ['leaflet/LICENSE','leaflet/LICENSE'],
  ['lz-string/libs/lz-string.min.js','lz-string/lz-string.min.js'],
  ['lz-string/LICENSE','lz-string/LICENSE']
];
for(const [source,target] of assets) {
  const dest=path.join(root,'vendor',target);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.cpSync(path.join(root,'node_modules',source),dest,{recursive:true});
}
console.log('Map engine and sharing assets updated.');

// keeps vite + N chromium pages open; each on its own debugging port
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const R=fileURLToPath(new URL('../../',import.meta.url)); const req=createRequire(R+'package.json');
const { createServer } = await import(req.resolve('vite').replace('index.cjs','dist/node/index.js')).catch(()=>import(R+'node_modules/vite/dist/node/index.js'));
const server = await createServer({ root:R, logLevel:'error', configFile:R+'vite.config.js', server:{ port:5199, host:'127.0.0.1', strictPort:true, hmr:false, watch:null } });
await server.listen(); console.log('up');
setInterval(()=>{},1e6);

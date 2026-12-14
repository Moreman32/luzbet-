// Build into a fresh staging directory. Never mutate the checkout or publish.
import {build,transform} from "esbuild";
import {mkdir,cp,readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {resolve,dirname} from "node:path";
const out=process.argv[2]||"dist";
await mkdir(out);
const entries=["assets","tv","advent","apple-touch-icon.png","favicon.svg","favicon.ico","site.webmanifest","_headers","_worker.js","CNAME"];
await Promise.all(entries.map(path=>cp(path,out+"/"+path,{recursive:true,filter:f=>!/^tv\/(tools|admin\/tools)(\/|$)/.test(f) && !/\.md$/i.test(f)})));
const target=out+"/assets/build";
await mkdir(target);
async function compact(path,loader) {
  const {code}=await transform(await readFile(path,"utf8"),{loader,minify:true,target:"es2020"});
  const name=path.split("/").pop().split(".")[0]+"-"+createHash("sha256").update(code).digest("hex").slice(0,14)+"."+loader;
  await writeFile(target+"/"+name,code);
  return "assets/build/"+name;
}
const css={};
for(const name of ["fonts","app","games","anim-cosmetics","replay-tv"]) css[name]=await compact("assets/css/"+name+".css","css");
const guard=await compact("assets/js/boot-guard.js","js");
const result=await build({
  entryPoints:["assets/js/app.js"],entryNames:"[name]-[hash]",chunkNames:"[name]-[hash]",
  outdir:target,bundle:true,splitting:true,format:"esm",minify:true,charset:"utf8",target:"es2022",metafile:true,
  plugins:[{name:"versioned-imports",setup(b){
    b.onResolve({filter:/^\..*\?v=/},a=>({path:resolve(dirname(a.importer),a.path.split("?")[0])}));
    b.onLoad({filter:/\/app\.js$/},async a=>({contents:(await readFile(a.path,"utf8")).replace(/assets\/css\/games\.css\?v=[\d.]+/,css.games),loader:"js"}));
  }}]
});
const main=Object.keys(result.metafile.outputs).find(p=>p.includes("/app-"));
// Start only static dependencies early. Dynamic game and admin chunks stay lazy.
const preload = new Set();
function collectStatic(path) {
  if (preload.has(path)) return;
  preload.add(path);
  for (const dep of result.metafile.outputs[path].imports) {
    if (dep.kind === "import-statement" && !dep.external) collectStatic(dep.path);
  }
}
collectStatic(main);
const links = [...preload].map(path => '  <link rel="modulepreload" href="assets/build/'+path.split("/").pop()+'">').join("\n");
for(const name of ["index.html","replay.html"]) {
  const html=(await readFile(name,"utf8"))
    .replace(/  <link rel="modulepreload".*\n/g,"")
    .replace("</head>", name === "index.html" ? links+"\n</head>" : "</head>")
    .replace(/assets\/css\/([\w-]+)\.css\?v=[\d.]+/g,(_,key)=>css[key])
    .replace(/assets\/js\/boot-guard\.js\?v=[\d.]+/,guard)
    .replace(/assets\/js\/app\.js\?v=[\d.]+/,"assets/build/"+main.split("/").pop());
  await writeFile(out+"/"+name,html);
}
console.log("Built",main,Object.keys(result.metafile.outputs).length,"ES modules");

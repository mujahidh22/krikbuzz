import { createHash } from "node:crypto"
import { readFile, writeFile, readdir } from "node:fs/promises"
import { deflateSync, crc32 } from "node:zlib"

// Draw the match ball at both launcher sizes, with a safe margin for round masks.
function icon(size) {
  const number=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
  function chunk(type,data) {
    const body=Buffer.concat([Buffer.from(type),data])
    return Buffer.concat([number(data.length),body,number(crc32(body))])
  }
  const pixels=Buffer.alloc(size*(1+3*size))
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=(x-size/2)/size,b=(y-size/2)/size
    const r=Math.hypot(a,b)
    const seam=Math.abs(.85*a+.53*b)
    const stitch=Math.abs((-a*.53+b*.85)*20)%1<.6
    const color=r>.373 ? [17,32,69] :
      seam<.008 || (stitch && seam>.032 && seam<.05) ? [255,255,255] :
      Math.hypot(a+.045,b+.04)<.355 ? [241,65,76] : [201,32,59]
    pixels.set(color,y*(1+3*size)+1+3*x)
  }
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),
    chunk("IHDR",Buffer.concat([number(size),number(size),Buffer.from([8,2,0,0,0])])),
    chunk("IDAT",deflateSync(pixels)),chunk("IEND",Buffer.alloc(0))])
}

for (const size of [192,512]) await writeFile("dist/ball-"+size+".png",icon(size))
const paths=["/index.html","/manifest.webmanifest","/ball-192.png","/ball-512.png",
  ...(await readdir("dist/assets")).sort().map(f=>"/assets/"+f)]
const worker=await readFile("scripts/worker.js","utf8")+"\n"+await readFile("scripts/notifications.js","utf8")
const hash=createHash("sha256").update(worker)
for (const path of paths) hash.update(path).update(await readFile("dist"+path))
const version=hash.digest("hex").slice(0,16)
await writeFile("dist/sw.js","const files="+JSON.stringify(paths)+"; const version='"+version+"';\n"+worker)

"use strict";
/* GoldGuard raw historical dataset SHA-256 verifier.
 * Hashes exact file bytes; it does not normalize or rewrite source data.
 */
const crypto=require("node:crypto");
const fs=require("node:fs");
function sha256(buffer){
 if(!Buffer.isBuffer(buffer)&&!(buffer instanceof Uint8Array))throw new TypeError("Input must be raw bytes");
 return crypto.createHash("sha256").update(buffer).digest("hex");
}
function verify(buffer,expected){
 if(typeof expected!=="string"||!/^[a-f0-9]{64}$/i.test(expected)){
  return{valid:false,status:"FAIL",algorithm:"SHA-256",reason:"Expected SHA-256 must be exactly 64 hexadecimal characters"};
 }
 const actual=sha256(buffer);
 const matches=actual.toLowerCase()===expected.toLowerCase();
 return{valid:matches,status:matches?"PASS":"FAIL",algorithm:"SHA-256",expected:expected.toLowerCase(),actual};
}
if(require.main===module){
 const file=process.argv[2],expected=process.argv[3];
 if(!file){console.error("Usage: node verify-historical-dataset.js <raw-file> [expected-sha256]");process.exitCode=2;}
 else{
  try{
   const bytes=fs.readFileSync(file),actual=sha256(bytes);
   console.log("FILE: "+file);
   console.log("BYTES: "+bytes.length);
   console.log("SHA256: "+actual);
   if(expected!==undefined){
    const result=verify(bytes,expected);
    console.log("VERIFY: "+result.status);
    if(!result.valid)process.exitCode=1;
   }
  }catch(error){console.error("Unable to read dataset: "+error.message);process.exitCode=2;}
 }
}
module.exports={sha256,verify};

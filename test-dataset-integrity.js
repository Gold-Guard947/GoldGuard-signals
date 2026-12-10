"use strict";
const assert=require("node:assert/strict");
const {sha256,verify}=require("./verify-historical-dataset.js");
let passed=0;
function test(name,fn){fn();passed++;console.log("PASS: "+name);}
test("computes the standard SHA-256 digest for known bytes",()=>{assert.equal(sha256(Buffer.from("abc")),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");});
test("verifies an exact matching raw-byte fingerprint",()=>{const b=Buffer.from("GoldGuard raw fixture\n");const h=sha256(b);assert.equal(verify(b,h).valid,true);});
test("rejects a mismatched fingerprint",()=>{assert.equal(verify(Buffer.from("abc"),"0".repeat(64)).status,"FAIL");});
test("rejects malformed expected fingerprints",()=>{assert.equal(verify(Buffer.from("abc"),"not-a-hash").valid,false);});
test("hashes exact bytes without newline normalization",()=>{assert.notEqual(sha256(Buffer.from("abc")),sha256(Buffer.from("abc\n")));});
test("rejects string input rather than silently encoding it",()=>{assert.throws(()=>sha256("abc"),/raw bytes/);});
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);

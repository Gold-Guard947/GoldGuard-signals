"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { sha256, verify } = require("./verify-historical-dataset.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log("PASS: " + name);
}

test("computes the standard SHA-256 digest for known bytes", () => {
  assert.equal(
    sha256(Buffer.from("abc")),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
});

test("verifies an exact matching raw-byte fingerprint", () => {
  const bytes = Buffer.from("GoldGuard raw fixture\n");
  assert.equal(verify(bytes, sha256(bytes)).valid, true);
});

test("rejects a mismatched fingerprint", () => {
  assert.equal(verify(Buffer.from("abc"), "0".repeat(64)).status, "FAIL");
});

test("rejects malformed expected fingerprints", () => {
  assert.equal(verify(Buffer.from("abc"), "not-a-hash").valid, false);
});

test("hashes exact bytes without newline normalization", () => {
  assert.notEqual(
    sha256(Buffer.from("abc")),
    sha256(Buffer.from("abc\n"))
  );
});

test("rejects string input rather than silently encoding it", () => {
  assert.throws(() => sha256("abc"), /raw bytes/);
});

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "goldguard-integrity-"));
try {
  const datasetPath = path.join(tempDir, "xauusd-fixture.csv");
  const datasetBytes = Buffer.from("timestamp,open,high,low,close\n2026-01-01,1,2,1,2\n");
  fs.writeFileSync(datasetPath, datasetBytes);
  const expected = sha256(datasetBytes);
  const scriptPath = path.join(__dirname, "verify-historical-dataset.js");

  test("CLI reports the exact byte count and SHA-256 digest", () => {
    const result = spawnSync(process.execPath, [scriptPath, datasetPath], {
      encoding: "utf8"
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp("BYTES: " + datasetBytes.length));
    assert.match(result.stdout, new RegExp("SHA256: " + expected));
    assert.doesNotMatch(result.stdout, /VERIFY:/);
  });

  test("CLI exits successfully when the dataset fingerprint matches", () => {
    const result = spawnSync(process.execPath, [scriptPath, datasetPath, expected], {
      encoding: "utf8"
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /VERIFY: PASS/);
  });

  test("CLI exits with code 1 when the dataset fingerprint differs", () => {
    const result = spawnSync(process.execPath, [scriptPath, datasetPath, "0".repeat(64)], {
      encoding: "utf8"
    });
    assert.equal(result.status, 1);
    assert.match(result.stdout, /VERIFY: FAIL/);
  });

  test("CLI exits with code 1 for a malformed expected fingerprint", () => {
    const result = spawnSync(process.execPath, [scriptPath, datasetPath, "invalid"], {
      encoding: "utf8"
    });
    assert.equal(result.status, 1);
    assert.match(result.stdout, /VERIFY: FAIL/);
  });

  test("CLI exits with code 2 when the dataset file cannot be read", () => {
    const missingPath = path.join(tempDir, "does-not-exist.csv");
    const result = spawnSync(process.execPath, [scriptPath, missingPath], {
      encoding: "utf8"
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Unable to read dataset/);
  });
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

console.log("PASSED: " + passed + "; FAILED: 0; TOTAL: " + passed);

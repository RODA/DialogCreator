"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { readDialogDirectory, writeDialogDirectory } = require("../dist/shell-electron/filesystem/electronDialogFileStore");

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "dc-directory-"));
try {
    const root = path.join(temporary, "dialog");
    const data = { properties: { name: "Example" }, elements: [], customJS: "// inline" };
    fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
    const manifest = path.join(root, "dialog.json");
    const read = () => JSON.parse(readDialogDirectory(root)).customJS;
    const entry = name => fs.writeFileSync(manifest, JSON.stringify({ ...data, script: { entry: name } }));
    fs.writeFileSync(manifest, JSON.stringify(data));
    assert.equal(read(), "// inline");
    fs.writeFileSync(path.join(root, "custom.js"), "// legacy");
    assert.equal(read(), "// legacy");
    fs.writeFileSync(path.join(root, "scripts", "main.js"), "// nested");
    entry("scripts/../scripts/main.js");
    assert.equal(read(), "// nested");
    for (const name of ["../unavailable.js", "/unavailable.js", "C:\\unavailable.js"]) {
        entry(name);
        assert.throws(read, /inside the selected directory/);
    }
    if (process.platform !== "win32") {
        const sentinel = path.join(temporary, "sentinel.txt");
        fs.writeFileSync(sentinel, "fixture");
        fs.symlinkSync(sentinel, path.join(root, "actions.js"));
        entry("actions.js");
        assert.throws(read, /inside the selected directory/);
        assert.throws(() => writeDialogDirectory(root, JSON.stringify(data)), /inside the selected directory/);
        assert.equal(fs.readFileSync(sentinel, "utf8"), "fixture");
        fs.unlinkSync(path.join(root, "actions.js"));
    }
    writeDialogDirectory(root, JSON.stringify(data));
    assert.equal(read(), "// inline");
    console.log("Directory member checks passed.");
} finally {
    fs.rmSync(temporary, { recursive: true, force: true });
}

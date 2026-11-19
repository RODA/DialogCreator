"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const yaml = require("js-yaml");
const { publishPlatformAssets, platformFiles } = require("./publish-platform-assets");

function check(platform, output, failure, overwrite = true) {
    const names = platformFiles(platform, output, "1.2.2");
    for (const name of names) {
        fs.writeFileSync(path.join(output, name), "new " + name);
    }
    const metadata = names.at(-1);
    const obsolete = platform === "linux" ? "DialogCreator_1.2.1_x64.AppImage" : "DialogCreator_setup_1.2.1.exe";
    const oldNames = [...names, obsolete, "unrelated.zip"];
    const assets = new Map(oldNames.map((name, index) => [index, { id: index, name, content: "old" }]));
    let nextId = assets.size;
    const published = [];

    const gh = (...args) => {
        if (args[0] === "release" && args[1] === "view") {
            return "42";
        }
        if (args[0] === "release" && args[1] === "upload") {
            assert.equal(args.includes("--clobber"), false);
            for (const filename of args.slice(5)) {
                const name = path.basename(filename);
                assert.ok(!oldNames.includes(name));
                const content = fs.readFileSync(filename, "utf8");
                assets.set(nextId, { name, content, id: nextId++, state: "uploaded", size: Buffer.byteLength(content) });
                if (failure === "upload") {
                    throw new Error("Interrupted file transfer");
                }
            }
            return "";
        }
        assert.equal(args[0], "api");
        if (args[1] === "--paginate") {
            return JSON.stringify([Array.from(assets.values())]);
        }
        const id = Number(args[3].split("/").pop());
        const asset = assets.get(id);
        assert.ok(asset);
        if (args[2] === "DELETE") {
            if (asset.content === "old") {
                assert.deepEqual(published, names, "No original is removed before metadata is published");
            }
            assets.delete(id);
            return "";
        }
        assert.equal(args[2], "PATCH");
        const name = args[5].slice("name=".length);
        if (name === metadata && failure === "promote" && asset.content !== "old") {
            throw new Error("Failed metadata promotion");
        }
        assert.ok(!Array.from(assets.values()).some(existing => existing.name === name));
        asset.name = name;
        if (asset.content !== "old" && names.includes(name)) {
            published.push(name);
        }
        return "";
    };

    const publish = () => publishPlatformAssets({ platform, output, version: "1.2.2", repo: "local/test", tag: "latest", overwrite }, gh);
    if (failure || !overwrite) {
        assert.throws(publish, failure ? /promotion failed/ : /already contains/);
        assert.deepEqual(Array.from(assets.values(), asset => asset.name), oldNames);
        assert.ok(Array.from(assets.values()).every(asset => asset.content === "old"));
    } else {
        publish();
        assert.deepEqual(published, names);
        assert.deepEqual(Array.from(assets.values(), asset => asset.name).sort(), [...names, "unrelated.zip"].sort());
    }
}

const output = fs.mkdtempSync(path.join(os.tmpdir(), "dc-release-check-"));
try {
    for (const platform of ["linux", "windows"]) {
        for (const filename of [`build-${platform}-intel.yml`, "build-binaries.yml"]) {
            const source = fs.readFileSync(path.join(__dirname, "../.github/workflows", filename), "utf8");
            const job = yaml.load(source).jobs[platform + "-intel"];
            const uploadSteps = job.steps.filter(step => step.name?.startsWith("Upload "));
            assert.equal(uploadSteps.length, 1);
            assert.equal(uploadSteps[0].run, "node scripts/publish-platform-assets.js " + platform);
            assert.ok(job.steps.every(step => !step.run?.includes("gh release delete-asset")));
        }
        for (const failure of ["upload", "promote", null]) {
            check(platform, output, failure);
        }
        check(platform, output, null, false);
    }
    console.log("Release upload interruption, promotion rollback, metadata ordering and cleanup passed for Windows and Linux.");
} finally {
    fs.rmSync(output, { recursive: true, force: true });
}

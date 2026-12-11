"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const yaml = require("js-yaml");
const { publishPlatformAssets, platformFiles } = require("./publish-platform-assets");
const { publishMacAssets } = require("./publish-artifacts");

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

function checkMac(output, failure) {
    const version = "1.2.3";
    const zip = `DialogCreator_${version}_universal.zip`;
    const binaries = ["DialogCreator_universal.dmg", zip, `${zip}.blockmap`];
    const metadata = "latest-mac.yml";
    const obsolete = [
        "DialogCreator_1.2.2_universal.zip",
        "DialogCreator_1.2.2_universal.zip.blockmap",
        "DialogCreator-1.2.1-universal.dmg",
        "DialogCreator-1.2.1-universal.dmg.blockmap"
    ];
    const kept = [
        "DialogCreator_1.2.3_universal.dmg",
        "DialogCreator_1.2.4_universal.zip",
        "DialogCreator_1.2.4_universal.zip.blockmap",
        "DialogCreator_setup_1.2.2.exe",
        "DialogCreator_intel.AppImage",
        "latest.yml",
        "latest-linux.yml",
        "unrelated.zip"
    ];
    const assets = new Map([...obsolete, ...kept].map(name => [name, { name, state: "uploaded" }]));
    const names = [...binaries, metadata];
    for (const name of names) {
        fs.writeFileSync(path.join(output, name), "new " + name);
    }

    const uploads = [];
    const deleted = [];
    const run = (command, args, options) => {
        assert.equal(command, "gh");
        assert.equal(args[2], "latest");
        assert.equal(args[args.indexOf("--repo") + 1], "RODA/DialogCreator");
        if (args[1] === "upload") {
            const files = args.slice(6);
            const uploaded = files.map(file => path.basename(file));
            if (failure === "binaries" && uploaded.includes(zip)) {
                throw new Error("Binary upload failed");
            }
            if (failure === "feed" && uploaded.includes(metadata)) {
                throw new Error("Metadata upload failed");
            }
            uploads.push(uploaded);
            for (const file of files) {
                const name = path.basename(file);
                const bytes = fs.readFileSync(file);
                assets.set(name, {
                    name,
                    state: "uploaded",
                    size: bytes.length,
                    digest: "sha256:" + createHash("sha256").update(bytes).digest("hex")
                });
            }
            return "";
        }
        if (args[1] === "view") {
            assert.deepEqual(uploads, [binaries, [metadata]]);
            assert.equal(options.captureOutput, true);
            if (failure === "listing") {
                throw new Error("Release listing failed");
            }
            if (failure === "missing") {
                assets.delete(`${zip}.blockmap`);
            }
            if (failure === "state") {
                assets.get(zip).state = "starter";
            }
            if (failure === "size") {
                assets.get(binaries[0]).size--;
            }
            if (failure === "digest") {
                assets.get(metadata).digest = "sha256:old";
            }
            return JSON.stringify({ assets: [...assets.values()] });
        }
        assert.equal(args[1], "delete-asset");
        assert.deepEqual(uploads, [binaries, [metadata]]);
        assert.ok(assets.delete(args[3]));
        deleted.push(args[3]);
        return "";
    };

    const publish = () => publishMacAssets(
        binaries.map(name => path.join(output, name)), path.join(output, metadata), version, run
    );
    if (failure) {
        assert.throws(publish, /failed|did not confirm/);
        assert.deepEqual(deleted, []);
        assert.ok([...obsolete, ...kept].every(name => assets.has(name)));
    } else {
        publish();
        assert.deepEqual(deleted, obsolete);
        assert.deepEqual([...assets.keys()].sort(), [...kept, ...names].sort());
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
    for (const failure of ["binaries", "feed", "listing", "missing", "state", "size", "digest", null]) {
        checkMac(output, failure);
    }
    console.log("macOS cleanup passed after verified upload and kept previous versions on every simulated failure.");
} finally {
    fs.rmSync(output, { recursive: true, force: true });
}

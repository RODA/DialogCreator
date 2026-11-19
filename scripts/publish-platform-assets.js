"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { execFileSync } = require("node:child_process");

function platformFiles(platform, output, version) {
    if (platform === "windows") {
        return [
            `DialogCreator_setup_${version}.exe`,
            `DialogCreator_setup_${version}.exe.blockmap`,
            `DialogCreator_portable_${version}.exe`,
            "DialogCreator_setup_intel.exe",
            "DialogCreator_portable_intel.exe",
            "latest.yml"
        ];
    }
    if (platform !== "linux") {
        throw new Error("Expected windows or linux.");
    }
    const names = ["DialogCreator_intel.AppImage"];
    if (fs.existsSync(path.join(output, "DialogCreator_intel.AppImage.blockmap"))) {
        names.push("DialogCreator_intel.AppImage.blockmap");
    }
    return [...names, "latest-linux.yml"];
}

function publishPlatformAssets({ platform, output, version, repo, tag, overwrite }, gh) {
    const names = platformFiles(platform, output, version);
    for (const name of names) {
        if (!fs.statSync(path.join(output, name)).isFile()) {
            throw new Error(`Missing release asset ${name}`);
        }
    }

    const releaseId = gh("release", "view", tag, "--repo", repo, "--json", "databaseId", "--jq", ".databaseId").trim();
    const assetsPath = `repos/${repo}/releases/assets`;
    const list = () => JSON.parse(gh("api", "--paginate", "--slurp",
        `repos/${repo}/releases/${releaseId}/assets?per_page=100`)).flat();
    const rename = (id, name) => gh("api", "--method", "PATCH", `${assetsPath}/${id}`, "-f", `name=${name}`);
    const remove = id => gh("api", "--method", "DELETE", `${assetsPath}/${id}`);
    const previous = list();
    if (!overwrite && previous.some(asset => names.includes(asset.name))) {
        throw new Error("Release already contains one of the requested filenames.");
    }

    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dc-release-"));
    const prefix = randomUUID();
    const rollback = [];
    const stagedNames = names.map(name => `${prefix}-${name}`);
    try {
        const paths = names.map((name, index) => {
            const target = path.join(directory, stagedNames[index]);
            fs.copyFileSync(path.join(output, name), target);
            return target;
        });
        // Keep every public filename available throughout the potentially long upload.
        gh("release", "upload", tag, "--repo", repo, ...paths);
        const uploaded = list();
        const replacements = names.map((name, index) => {
            const asset = uploaded.find(item => item.name === stagedNames[index]);
            if (!asset || asset.state !== "uploaded" || asset.size !== fs.statSync(paths[index]).size) {
                throw new Error(`Incomplete upload for ${name}`);
            }
            return asset;
        });
        for (const [index, name] of names.entries()) {
            const original = previous.find(item => item.name === name);
            if (original) {
                rename(original.id, `${prefix}-previous-${name}`);
                rollback.push(() => rename(original.id, name));
            }
            rename(replacements[index].id, name);
            rollback.push(() => rename(replacements[index].id, stagedNames[index]));
        }
    } catch (error) {
        const failures = [error];
        for (const undo of rollback.reverse()) {
            try { undo(); } catch (failure) { failures.push(failure); }
        }
        try {
            for (const asset of list().filter(item => stagedNames.includes(item.name))) {
                remove(asset.id);
            }
        } catch (failure) {
            failures.push(failure);
        }
        throw new AggregateError(failures, "Release upload or promotion failed.");
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }

    if (overwrite) {
        const obsolete = platform === "windows"
            ? /^DialogCreator[_-](?:setup|portable)[_-]\d[^/]*\.exe(?:\.blockmap)?$/i
            : /^DialogCreator_.*_(?:x64|x86_64)\.AppImage(?:\.blockmap)?$/;
        for (const asset of previous) {
            if (names.includes(asset.name) || obsolete.test(asset.name) ||
                (platform === "linux" && asset.name === "DialogCreator_intel.AppImage.blockmap")) {
                remove(asset.id);
            }
        }
    }
}

if (require.main === module) {
    publishPlatformAssets({
        platform: process.argv[2],
        output: path.resolve(__dirname, "../build/output"),
        version: require("../package.json").version,
        repo: process.env.TARGET_REPO,
        tag: process.env.RELEASE_TAG,
        overwrite: process.env.OVERWRITE_RELEASE_ASSETS === "true"
    }, (...args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
}

module.exports = { platformFiles, publishPlatformAssets };

"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { zipSync, strToU8 } = require("fflate");
const { readDialogPackage } = require("../dist/shell-electron/filesystem/electronDialogFileStore");
const { startRenderedWebServer } = require("./rendered-web-server");

async function main() {
    const server = await startRenderedWebServer();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ acceptDownloads: true });
        page.setDefaultTimeout(6000);
        await page.goto(server.url);
        const editor = page.frameLocator("#dialogcreator-browser-frame");
        const addLabel = editor.locator('[data-element-key="labelElement"]');
        await addLabel.waitFor();
        const snapshot = () => editor.locator("body").evaluate(() =>
            JSON.parse(window.dialogCreatorEditorActions.getDialogJson()));
        const initial = await snapshot();
        const source = {
            id: "imported", properties: { ...initial.properties, name: "Fixture", width: "510" },
            elements: []
        };
        const archive = Buffer.from(zipSync({
            "dialog.json": strToU8(JSON.stringify(source)),
            "actions.js": strToU8("")
        }, { level: 6 }));
        assert.equal(archive.readUInt16LE(8), 8, "Fixture uses DEFLATE");
        const upload = () => page.locator("#dialogcreator-browser-file-input").setInputFiles({
            name: "Fixture.dc.zip", mimeType: "application/zip", buffer: archive
        });
        const menu = async id => {
            await page.getByRole("button", { name: "File", exact: true }).click();
            await page.locator("#dialogcreator-browser-" + id).click();
        };
        const prompt = page.locator("#unsaved-dialog");
        const download = async action => {
            const [file] = await Promise.all([page.waitForEvent("download"), action()]);
            return JSON.parse(readDialogPackage(fs.readFileSync(await file.path())));
        };

        await addLabel.click();
        await upload();
        await prompt.getByText("Cancel").click();
        assert.equal((await snapshot()).elements.length, 1);
        assert.equal((await snapshot()).id, initial.id);
        await upload();
        const previous = await download(() => prompt.getByRole("button", { name: "Save", exact: true }).click());
        assert.equal(previous.elements.length, 1);
        assert.equal(previous.id, initial.id);
        const downloadConfirmation = page.locator("#download-confirmation");
        await downloadConfirmation.getByText("Cancel").click();
        assert.equal((await snapshot()).id, initial.id, "Canceling the download must keep the current document");
        await upload();
        await downloadConfirmation.getByText("Continue", { exact: true }).click();
        await page.getByText("Loaded Fixture.dc.zip", { exact: true }).waitFor();

        await addLabel.click();
        await editor.locator("#dialogName").press("Control+n");
        await prompt.getByText("Cancel").click();
        assert.equal((await snapshot()).elements.length, 1);
        await menu("new");
        await prompt.getByText("Don't Save").click();
        await page.getByText("New dialog", { exact: true }).waitFor();
        const fresh = await snapshot();
        assert.notEqual(fresh.id, source.id);
        assert.notEqual(fresh.id, initial.id);
        assert.deepEqual(fresh.properties, initial.properties);
        assert.deepEqual(fresh.syntax, initial.syntax);
        assert.equal(fresh.elements.length, 0);
        console.log("Browser document replacement passed.");
    } finally {
        await browser.close();
        await server.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

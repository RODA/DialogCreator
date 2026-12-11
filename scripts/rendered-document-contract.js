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
        const resizable = editor.getByRole("checkbox", { name: "Resizable" });
        assert.equal(await resizable.isChecked(), false);
        const actions = await editor.getByRole("button", { name: "Actions" }).boundingBox();
        const resizableLabel = await editor.locator('label[for="dialogResizable"]').boundingBox();
        assert.ok(actions && resizableLabel && resizableLabel.y >= actions.y + actions.height,
            "The dialog-level Resizable setting appears below Actions");
        const source = {
            id: "imported", properties: { ...initial.properties, name: "Fixture", width: "510", resizable: "1" },
            syntax: { command: "example()", defaultElements: ["entry"] }, elements: [
                { type: "Group", id: "group", nameid: "settingsGroup", left: 10, top: 10, elementIds: ["caption", "entry"] },
                { type: "Label", id: "caption", nameid: "caption", left: 20, top: 20, value: "00123" },
                { type: "Input", id: "entry", nameid: "entry", left: 20, top: 50, value: "00124" },
                { type: "Button", id: "button", nameid: "button1", left: 20, top: 20, label: "false" }
            ]
        };
        const archive = Buffer.from(zipSync({
            "dialog.json": strToU8(JSON.stringify(source)),
            "actions.js": strToU8("log(settingsGroup);")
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

        assert.equal(await resizable.isChecked(), true);
        await resizable.uncheck();
        const saved = await download(() => menu("save"));
        assert.equal(saved.properties.resizable, false);
        await resizable.check();
        await editor.locator("#dialogWidth").fill("520");
        await editor.locator("#dialogWidth").press("Tab");
        const resized = await download(() => menu("save"));
        assert.equal(resized.properties.width, "520");
        assert.equal(resized.properties.resizable, true);
        assert.deepEqual(saved.syntax, source.syntax);
        assert.equal(saved.customJS, "log(settingsGroup);");
        assert.deepEqual(saved.elements.map(el => el.id), ["group", "caption", "entry", "button"]);
        assert.equal(saved.elements[0].nameid, "settingsGroup");
        assert.equal(saved.elements[1].value, "00123");
        assert.equal(saved.elements[2].value, "00124");
        assert.equal(saved.elements[3].label, "false");
        assert.equal(typeof saved.elements[3].left, "number");

        await menu("preview");
        const preview = editor.frameLocator("#dialogcreator-browser-panel iframe");
        const canvas = preview.locator(".preview-canvas");
        await canvas.waitFor();
        assert.deepEqual(await canvas.evaluate(node => Array.from(node.children)
            .filter(el => el.matches(".element-group,.element-wrapper")).map(el => el.id)), ["group", "button"]);
        assert.equal(await preview.locator(".customjs-error").count(), 0);
        await editor.getByRole("button", { name: "Close", exact: true }).click();

        await addLabel.click();
        await editor.locator("#dialogName").press("Control+n");
        await prompt.getByText("Cancel").click();
        assert.equal((await snapshot()).elements.length, 5);
        await menu("new");
        await prompt.getByText("Don't Save").click();
        await page.getByText("New dialog", { exact: true }).waitFor();
        const fresh = await snapshot();
        assert.notEqual(fresh.id, source.id);
        assert.notEqual(fresh.id, initial.id);
        assert.equal(await resizable.isChecked(), false);
        assert.deepEqual(fresh.properties, initial.properties);
        assert.deepEqual(fresh.syntax, initial.syntax);
        assert.equal(fresh.elements.length, 0);
        console.log("Browser document replacement, compressed import, package contents and Preview stacking passed.");
    } finally {
        await browser.close();
        await server.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

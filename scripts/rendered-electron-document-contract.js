"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require("playwright");
const { createDialogPackage, readDialogPackage } = require("../dist/shell-electron/filesystem/electronDialogFileStore");

async function main() {
    const root = path.resolve(__dirname, "..");
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "dc-editor-session-"));
    const catalog = "src/database/DialogCreator.sqlite";
    const profile = path.join(temporary, "profile");
    const files = ["First", "Second"].map(name => {
        const file = path.join(temporary, name + ".dc.zip");
        fs.writeFileSync(file, createDialogPackage(JSON.stringify({
            id: name, properties: { name, title: name, width: "510", height: "400", fontSize: "12", resizable: true },
            elements: [], customJS: "window.documentActionRan = true; updateSyntax('document_check()');"
        })));
        return file;
    });
    fs.mkdirSync(path.join(temporary, path.dirname(catalog)), { recursive: true });
    fs.copyFileSync(path.join(root, catalog), path.join(temporary, catalog));
    let app;
    try {
        app = await _electron.launch({
            chromiumSandbox: true,
            executablePath: process.env.DIALOGCREATOR_TEST_EXECUTABLE || require("electron"),
            args: [
                ...(process.env.DIALOGCREATOR_TEST_EXECUTABLE ? [] : [path.join(root, "dist/main.js")]),
                "--user-data-dir=" + profile
            ],
            cwd: temporary,
            env: { ...process.env, NODE_ENV: "test" }
        });
        const page = await app.firstWindow();
        page.setDefaultTimeout(6500);
        const label = page.locator('[data-element-key="labelElement"]');
        await label.waitFor();
        await app.evaluate(({ dialog }, files) => {
            globalThis.fixture = { file: files[0], response: 2, questions: [], errors: [] };
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture.file] });
            dialog.showMessageBox = async (_window, options) => {
                fixture.questions.push(options.message);
                return { response: fixture.response };
            };
            dialog.showSaveDialog = async () => ({ canceled: true });
            dialog.showErrorBox = (title, detail) => fixture.errors.push({ title, detail });
        }, files);

        const menu = (label, recent = false) => app.evaluate(({ Menu }, { label, recent }) => {
            const file = Menu.getApplicationMenu().items.find(item => item.label === "File").submenu;
            const items = recent ? file.items.find(item => item.label === "Recently used").submenu.items : file.items;
            return items.find(item => item.label === label).click();
        }, { label, recent });
        const choose = response => app.evaluate((_electron, response) => { fixture.response = response; }, response);
        const questions = () => app.evaluate(() => fixture.questions.length);
        const waitForQuestions = async (expected, message) => {
            const deadline = Date.now() + 5000;
            let actual = await questions();
            while (actual < expected && Date.now() < deadline) {
                await new Promise(resolve => setTimeout(resolve, 25));
                actual = await questions();
            }
            assert.equal(actual, expected, message);
        };
        const nameIs = name => page.waitForFunction(name => document.querySelector("#dialogName").value === name, name);
        const count = () => page.locator("#dialog .element-wrapper").count();
        const nativeEditor = await app.browserWindow(page);
        const waitForDirtyTitle = async () => {
            const deadline = Date.now() + 5000;
            while (Date.now() < deadline) {
                if (await nativeEditor.evaluate(win => win.getTitle().startsWith("~ "))) {
                    return;
                }
                await new Promise(resolve => setTimeout(resolve, 25));
            }
            assert.fail("The native window should indicate unsaved changes");
        };

        await menu("Load");
        await nameIs("First");
        assert.equal(await questions(), 0, "Fresh document opens without a warning");
        const resizable = page.getByRole("checkbox", { name: "Resizable" });
        assert.equal(await resizable.isChecked(), true);
        await resizable.uncheck();
        await label.click();
        await choose(1);
        await menu("Reload from disk");
        await waitForQuestions(1, "Even the first immediate edit requires a decision");
        assert.equal(await count(), 1);
        await waitForDirtyTitle();
        await choose(2);
        await app.evaluate((_electron, file) => { fixture.file = file; }, files[1]);
        await menu("Load");
        await waitForQuestions(2);
        assert.equal(await count(), 1);
        await nameIs("First");
        await choose(0);
        await menu("Load");
        await nameIs("Second");
        const saved = JSON.parse(readDialogPackage(fs.readFileSync(files[0])));
        assert.equal(saved.elements.length, 1, "Save before Load writes to the current package");
        assert.equal(saved.properties.resizable, false);
        assert.equal(await resizable.isChecked(), true);

        await label.click();
        await choose(2);
        await menu("First.dc.zip", true);
        await waitForQuestions(4);
        assert.equal(await count(), 1);
        await nameIs("Second");
        await choose(1);
        await menu("First.dc.zip", true);
        await nameIs("First");
        assert.equal(await count(), 1);
        assert.equal(await resizable.isChecked(), false);

        const previewOpening = app.waitForEvent("window");
        await menu("Preview");
        const preview = await previewOpening;
        const previewWindow = await app.browserWindow(preview);
        await preview.locator(".preview-canvas").waitFor();
        const prefs = await previewWindow.evaluate(win => {
            const prefs = win.webContents.getLastWebPreferences();
            return { sandbox: prefs.sandbox, isolated: prefs.contextIsolation, node: prefs.nodeIntegration };
        });
        assert.deepEqual(prefs, { sandbox: true, isolated: true, node: false });
        assert.equal(await app.evaluate(({ app }) => app.commandLine.hasSwitch("no-sandbox")), false);
        assert.equal(new URL(preview.url()).protocol, "dc-preview:");
        const capabilities = await preview.evaluate(() => ({
            actionRanInPage: window.documentActionRan, require: typeof window.require, process: typeof window.process,
            bridge: Object.keys(window.dialogCreatorPreview).sort()
        }));
        assert.deepEqual(capabilities, { actionRanInPage: true, require: "undefined", process: "undefined",
            bridge: ["close", "log", "onReloadStyles", "onRender", "openSyntax", "showMessage"] });
        const deadline = Date.now() + 6000;
        while (!app.windows().some(win => win.url().endsWith("syntaxpanel.html")) && Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 30));
        }
        const syntax = app.windows().find(win => win.url().endsWith("syntaxpanel.html"));
        assert.ok(syntax, "Ordinary package actions can open the native syntax panel");
        await syntax.getByText("document_check()", { exact: true }).waitFor();
        await previewWindow.evaluate(win => win.close());

        await menu("New");
        await nameIs("NewDialog");
        await label.click();
        await choose(0);
        const beforeNew = await questions();
        await menu("New");
        await waitForQuestions(beforeNew + 1);
        assert.equal(await count(), 1, "Canceling Save As keeps the edited document");
        await choose(2);
        const beforeClose = await questions();
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()
            .find(win => win.webContents.getURL().endsWith("editor.html")).close());
        await waitForQuestions(beforeClose + 1);
        await waitForDirtyTitle();
        assert.deepEqual(await app.evaluate(() => fixture.errors), []);
        console.log("Native Load, Recent, Reload, New, canceled Save and Close, sandboxed Preview and syntax delivery passed.");
    } finally {
        if (app) {
            const child = app.process();
            const exited = child.exitCode === null ? new Promise(resolve => child.once("exit", resolve)) : Promise.resolve();
            await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
            await exited;
        }
        fs.rmSync(temporary, { recursive: true, force: true });
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

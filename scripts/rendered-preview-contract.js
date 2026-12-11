"use strict";

const assert = require("assert");
const path = require("path");
const { chromium, firefox, webkit } = require("playwright");
const { PNG } = require(path.join(path.dirname(require.resolve("playwright-core")), "lib/utilsBundle.js"));
const { startRenderedWebServer } = require("./rendered-web-server");

const rootDir = path.resolve(__dirname, "..");

const sampleDialog = {
    id: "preview-contract-dialog",
    properties: {
        name: "PreviewContract",
        title: "Preview Contract",
        language: "en_US",
        runtimeProvider: "R",
        width: "420",
        height: "220",
        background: "#ffffff",
        fontSize: "12"
    },
    syntax: {},
    elements: [
        {
            id: "button-contract",
            type: "Button",
            nameid: "runButton",
            label: "Run",
            value: "Run",
            left: "24",
            top: "28",
            width: "96",
            height: "30",
            isEnabled: "true",
            isVisible: "true"
        },
        {
            id: "input-contract",
            type: "Input",
            nameid: "answerInput",
            value: "value",
            left: "24",
            top: "76",
            width: "180",
            height: "30",
            isEnabled: "true",
            isVisible: "true"
        }
    ],
    customJS: "log('preview contract custom js');"
};

const checkContainerLabels = async function(page) {
    const dialog = {
        ...sampleDialog,
        elements: [
            { id: "condition-rows", type: "Container", nameid: "conditions", left: "218", top: "10",
              width: "165", height: "110", selection: "multiple", itemOrder: true, itemType: "any",
              isEnabled: true, isVisible: true },
            sampleDialog.elements[1]
        ],
        customJS: [
            'setValue(conditions, [{name: "DEV", label: "✓ included"}, "STB"]);',
            'addValue(conditions, {name: "LIT", label: "✓ included"});',
            'setSelected(conditions, ["DEV"]);',
            'changeValue(conditions, "DEV", "DEVELOPMENT");',
            'clearValue(conditions, "STB");',
            'const report = () => setValue(answerInput, JSON.stringify(getSelected(conditions)));',
            'onChange(conditions, report);',
            'report();'
        ].join("\n")
    };
    await page.evaluate(dialog => window.dialogCreatorPreviewTransport.emit("renderPreview", dialog), dialog);
    const rows = page.locator('[data-nameid="conditions"] .container-item');
    await rows.first().waitFor();
    assert.deepEqual(await rows.locator(".container-text").allTextContents(), ["✓ included", "✓ included"]);
    const output = page.locator('[data-nameid="answerInput"] textarea');
    assert.equal(await output.inputValue(), '["DEVELOPMENT"]');
    await rows.nth(1).click();
    assert.equal(await output.inputValue(), '["DEVELOPMENT","LIT"]');
    await rows.first().click();
    assert.equal(await output.inputValue(), '["LIT"]');
};

const checkLabelAlignment = async function(page) {
    const alignments = ["top", "middle", "bottom"];
    const translations = {
        en_US: "New dataset",
        de_DE: "Neuer Datensatz",
        fr_FR: "Nouveau jeu de données"
    };
    const dialog = {
        id: "preview-label-alignment",
        properties: { ...sampleDialog.properties },
        syntax: {},
        elements: [],
        i18n: {
            baseLocale: "en_US",
            locales: { en_US: {}, de_DE: {}, fr_FR: {} }
        }
    };

    alignments.forEach((alignment, index) => {
        const id = `label-${alignment}`;
        dialog.elements.push({
            id,
            type: "Label",
            nameid: `label_${alignment}`,
            value: translations.en_US,
            left: 24 + index * 130,
            top: 100,
            maxWidth: 100,
            lineClamp: 2,
            fontSize: 12,
            align: "left",
            valign: alignment,
            isEnabled: true,
            isVisible: true
        });

        Object.entries(translations).forEach(([locale, text]) => {
            dialog.i18n.locales[locale][`elements.${id}.value`] = text;
        });
    });

    await page.evaluate((dialog) => {
        window.dialogCreatorPreviewTransport.emit("renderPreview", dialog);
    }, dialog);
    await page.waitForSelector("#label-middle");
    await page.evaluate(() => document.fonts.ready);

    let baseLabels;
    for (const [locale, text] of Object.entries(translations)) {
        await page.selectOption("[aria-label='Preview language']", locale);

        const labels = await page.evaluate(() => {
            return Array.from(document.querySelectorAll(
                ".preview-canvas .element-wrapper[data-type='Label']"
            )).map((wrapper) => {
                const host = wrapper.firstElementChild;
                const wrapperRect = wrapper.getBoundingClientRect();
                const hostRect = host.getBoundingClientRect();
                return {
                    alignment: wrapper.dataset.valign,
                    text: host.textContent,
                    wrapperTop: wrapperRect.top,
                    wrapperHeight: wrapperRect.height,
                    hostTop: hostRect.top,
                    hostHeight: hostRect.height,
                    lineHeight: Number.parseFloat(getComputedStyle(host).lineHeight)
                };
            });
        });

        assert.strictEqual(labels.length, alignments.length, `${locale}: all labels should render`);
        if (locale === "en_US") {
            baseLabels = labels;
        }

        labels.forEach((label, index) => {
            const context = `${locale} ${label.alignment}`;
            const base = baseLabels[index];
            const anchorFraction = label.alignment === "bottom"
                ? 1
                : label.alignment === "middle" ? 0.5 : 0;
            const baseAnchor = base.wrapperTop + base.wrapperHeight * anchorFraction;
            const translatedAnchor = label.wrapperTop + label.wrapperHeight * anchorFraction;
            const expectedHostTop = label.wrapperTop
                + (label.wrapperHeight - label.hostHeight) * anchorFraction;

            assert.strictEqual(label.text, text, `${context}: translation should render`);
            assert.ok(
                Math.abs(translatedAnchor - baseAnchor) <= 1,
                `${context}: translation moved the label's vertical anchor`
            );
            assert.ok(
                Math.abs(label.hostTop - expectedHostTop) <= 1,
                `${context}: text is not aligned within its label box`
            );

            // German fits on one line in the allocated two-line box; French fills it.
            if (locale === "de_DE") {
                assert.ok(label.wrapperHeight - label.hostHeight > 10,
                    `${context}: fixture must leave room for vertical alignment`);
                assert.ok(Math.abs(label.hostHeight - label.lineHeight) <= 1,
                    `${context}: German fixture should remain one line`);
            } else if (locale === "fr_FR") {
                assert.ok(Math.abs(label.hostHeight - 2 * label.lineHeight) <= 1,
                    `${context}: French fixture should wrap to two lines`);
            }
        });
    }
};

const checkDisabledControls = async function(page) {
    const elements = [
        { id: "caption", nameid: "caption", type: "Label", left: 145, top: 65, value: "Caption" },
        { id: "apply", nameid: "apply", type: "Button", left: 210, top: 105, width: 90, height: 22, label: "Apply" }
    ];
    const dialog = {
        ...sampleDialog,
        elements,
        customJS: "disable(caption); disable(apply);"
    };
    await page.evaluate((dialog) => {
        window.dialogCreatorPreviewTransport.emit("renderPreview", dialog);
    }, dialog);

    await page.locator(".element-wrapper.disabled-div[data-nameid='apply']").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const image = PNG.sync.read(await page.locator(".preview-canvas").screenshot({ scale: "css" }));
    for (const element of elements) {
        const wrapper = page.locator(`.preview-canvas .element-wrapper.disabled-div[data-nameid="${element.nameid}"]`);
        await wrapper.waitFor();
        const state = await wrapper.evaluate((node) => {
            const bounds = node.getBoundingClientRect();
            const canvas = node.closest(".preview-canvas").getBoundingClientRect();
            return {
                x: Math.round(bounds.left - canvas.left),
                y: Math.round(bounds.top - canvas.top),
                width: Math.round(bounds.width),
                height: Math.round(bounds.height),
                filters: [node, ...node.querySelectorAll("*")].map(child => getComputedStyle(child).filter),
                color: getComputedStyle(node).color
            };
        });
        assert.deepStrictEqual([state.x, state.y], [element.left, element.top]);
        assert.ok(state.filters.every(filter => filter === "none"), element.type + " must use plain disabled colors");
        assert.strictEqual(state.color, "rgb(102, 102, 102)");

        // Count dark text pixels inside the control, excluding its border.
        let ink = 0;
        for (let y = state.y + 3; y < state.y + state.height - 3; y++) {
            for (let x = state.x + 3; x < state.x + state.width - 3; x++) {
                const offset = 4 * (y * image.width + x);
                if (image.data[offset] < 160 && image.data[offset + 3] === 255) {
                    ink++;
                }
            }
        }
        assert.ok(ink > 8, element.type + " text must be painted at the authored position");
    }
};

const checkFramedDisabledControls = async function(engine) {
    const server = await startRenderedWebServer();
    try {
        const browser = await engine.launch();
        try {
            const page = await browser.newPage({ viewport: { width: 1052, height: 720 }, deviceScaleFactor: 2 });
            await page.route(server.url + "/fixture", route => route.fulfill({
                contentType: "text/html",
                body: '<iframe src="/pages/preview.html" style="position:absolute;left:225px;top:175px;width:600px;height:330px;border:0"></iframe>'
            }));
            await page.goto(server.url + "/fixture");
            const preview = page.frame({ url: /preview\.html$/ });
            await preview.waitForSelector("#preview-root", { state: "attached" });
            await checkDisabledControls(preview);
        } finally {
            await browser.close();
        }
    } finally {
        await server.close();
    }
};

const main = async function() {
    if (process.argv[2]) {
        const engine = { chromium, firefox, webkit }[process.argv[2]];
        assert.ok(engine, "Expected chromium, firefox or webkit");
        await checkFramedDisabledControls(engine);
        return;
    }
    const browser = await chromium.launch();
    const page = await browser.newPage({
        viewport: {
            width: 700,
            height: 500
        }
    });

    const previewPath = path.join(rootDir, "dist", "web", "pages", "preview.html");
    await page.goto(`file://${previewPath}`);
    await page.waitForSelector("#preview-root");

    await page.evaluate((dialog) => {
        window.dialogCreatorPreviewTransport.emit("renderPreview", dialog);
    }, sampleDialog);

    await page.waitForSelector(".preview-canvas .element-wrapper[data-nameid='runButton']");
    await page.waitForSelector(".preview-canvas .element-wrapper[data-nameid='answerInput']");

    const result = await page.evaluate(() => {
        const root = document.getElementById("preview-root");
        const canvas = document.querySelector(".preview-canvas");
        const button = document.querySelector(".element-wrapper[data-nameid='runButton']");
        const input = document.querySelector(".element-wrapper[data-nameid='answerInput']");
        const events = window.dialogCreatorPreviewEvents || [];

        return {
            rootWidth: root?.style.width || "",
            rootHeight: root?.style.height || "",
            canvasWidth: canvas?.style.width || "",
            canvasHeight: canvas?.style.height || "",
            buttonText: button?.textContent?.trim() || "",
            inputValue: input?.querySelector("input, textarea")?.value || "",
            logEvents: events.filter((event) => event.type === "log").map((event) => event.message)
        };
    });

    try {
        await checkContainerLabels(page);
        await checkLabelAlignment(page);
        await checkDisabledControls(page);
    } finally {
        await browser.close();
    }

    if (result.rootWidth !== "420px" || result.rootHeight !== "220px") {
        throw new Error(`Preview root size drifted: ${result.rootWidth} x ${result.rootHeight}`);
    }

    if (result.canvasWidth !== "420px" || result.canvasHeight !== "220px") {
        throw new Error(`Preview canvas size drifted: ${result.canvasWidth} x ${result.canvasHeight}`);
    }

    if (!result.buttonText.includes("Run")) {
        throw new Error(`Preview button text drifted: ${result.buttonText}`);
    }

    if (result.inputValue !== "value") {
        throw new Error(`Preview input value drifted: ${result.inputValue}`);
    }

    if (!result.logEvents.includes("preview contract custom js")) {
        throw new Error("Preview custom JS did not run through the shared PreviewUI log path.");
    }

    console.log("Rendered preview contract passed.");
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});

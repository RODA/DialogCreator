import { app, BrowserWindow, dialog, MenuItemConstructorOptions } from "electron";
import * as fs from "fs";
import * as path from "path";

import {
    createDialogPackage,
    isDialogDirectoryPath,
    isDialogPackagePath,
    readDialogDirectory,
    readDialogPackage,
    writeDialogDirectory
} from "../filesystem/electronDialogFileStore";
import {
    dialogNameFromJson,
    validateDialogJsonForSave
} from "../../core/document/dialogDocumentRules";
import { runEditorDocumentCommand } from "./electronEditorDocumentBridge";
import {
    clearRecentDialogPaths as clearStoredRecentDialogPaths,
    loadRecentDialogPaths,
    rememberRecentDialogPath
} from "../filesystem/recentDialogStore";

type ElectronDialogDocumentSessionOptions = {
    getEditorWindow: () => BrowserWindow;
    isMac: boolean;
    onMenuNeedsRebuild: () => void;
    openInfoWindow: (page: 'manual' | 'api' | 'about') => void;
};

const DIALOG_SAVE_FILTERS: Electron.FileFilter[] = [
    { name: 'DialogCreator package', extensions: ['dc.zip'] }
];
const DIALOG_OPEN_FILTERS: Electron.FileFilter[] = [
    { name: 'DialogCreator packages', extensions: ['dc.zip'] }
];

export class ElectronDialogDocumentSession {
    private currentFilePath: string | null = null;
    private dialogModified = false;
    private documentCommandActive = false;
    private quittingInProgress = false;

    constructor(private readonly options: ElectronDialogDocumentSessionOptions) {}

    isQuitting(): boolean {
        return this.quittingInProgress;
    }

    markQuitting(): void {
        this.quittingInProgress = true;
    }

    updateWindowTitle(): void {
        try {
            const editorWindow = this.options.getEditorWindow();
            if (editorWindow && !editorWindow.isDestroyed()) {
                const base = 'Dialog creator';
                const name = this.currentFilePath ? ` — ${path.basename(this.currentFilePath)}` : '';
                const dot = this.dialogModified ? '~ ' : '';
                editorWindow.setTitle(`${dot}${base}${name}`);

                try {
                    if (process.platform === 'darwin') {
                        editorWindow.setDocumentEdited(!!this.dialogModified);
                    }
                } catch { /* noop */ }
            }
        } catch { /* noop */ }
    }

    setModified(value: boolean): void {
        this.dialogModified = value;
        this.updateWindowTitle();
    }

    private async confirmReplacement(action: string): Promise<string | null> {
        const window = this.options.getEditorWindow();
        const current = await runEditorDocumentCommand(window, { type: 'inspect' });
        if (!current.dirty) {
            return current.json;
        }

        const reload = action === 'reloading';
        const { response } = await dialog.showMessageBox(window, {
            type: 'question',
            buttons: reload ? ['Reload', 'Cancel'] : ['Save', "Don't Save", 'Cancel'],
            defaultId: 0,
            cancelId: reload ? 1 : 2,
            message: reload ? 'Reload this dialog from disk and discard unsaved changes?'
                : `Save changes to this dialog before ${action}?`
        });
        if (reload) {
            return response === 0 ? current.json : null;
        }
        if (response === 1) {
            return current.json;
        }
        if (response === 0 && await this.saveCurrentDialog({}, current.json)) {
            return current.json;
        }
        return null;
    }

    async loadDialogFromPath(filePath: string, reload = false): Promise<void> {
        try {
            const expected = await this.confirmReplacement(reload ? 'reloading' : 'opening another dialog');
            if (expected === null) {
                return;
            }
            const data = this.readDialogFromPath(filePath);
            await runEditorDocumentCommand(this.options.getEditorWindow(), { type: 'load', data, expected });
            this.setModified(false);
            this.setCurrentDialogPath(filePath);
            this.addRecentDialogPath(filePath);
        } catch (error) {
            dialog.showErrorBox('Load failed', String(error));
        }
    }

    async reloadCurrentDialogFromDisk(): Promise<void> {
        if (this.currentFilePath) {
            await this.loadDialogFromPath(this.currentFilePath, true);
        }
    }

    private async runDocumentCommand(action: () => Promise<unknown>): Promise<void> {
        if (this.documentCommandActive) {
            return;
        }
        this.documentCommandActive = true;
        try {
            await action();
        } finally {
            this.documentCommandActive = false;
        }
    }

    async confirmQuitIfDirty(): Promise<boolean> {
        if (this.documentCommandActive) {
            return false;
        }
        this.documentCommandActive = true;
        try {
            const expected = await this.confirmReplacement('quitting');
            if (expected === null) {
                return false;
            }
            const current = await runEditorDocumentCommand(this.options.getEditorWindow(), { type: 'inspect' });
            return current.json === expected;
        } catch (error) {
            const result = await dialog.showMessageBox({
                type: 'warning',
                message: 'The editor could not check for unsaved changes.',
                detail: String(error),
                buttons: ['Cancel', 'Quit Without Saving'],
                defaultId: 0,
                cancelId: 0
            });
            return result.response === 1;
        } finally {
            this.documentCommandActive = false;
        }
    }

    buildMainMenuTemplate(): MenuItemConstructorOptions[] {
        const fileSubmenu: MenuItemConstructorOptions[] = [
            {
                label: 'New',
                accelerator: 'CommandOrControl+N',
                click: () => this.runDocumentCommand(() => this.createNewDialog())
            },
            {
                label: 'Preview',
                accelerator: 'CommandOrControl+P',
                click: () => {
                    this.options.getEditorWindow().webContents.send('previewDialog');
                }
            },
            { type: 'separator' },
            {
                label: 'Load',
                accelerator: 'CommandOrControl+L',
                click: () => this.runDocumentCommand(() => this.openDialogFromNativePicker())
            },
            {
                label: 'Reload from disk',
                accelerator: 'CommandOrControl+R',
                enabled: !!this.currentFilePath,
                click: () => this.runDocumentCommand(() => this.reloadCurrentDialogFromDisk())
            },
            {
                label: 'Recently used',
                submenu: this.buildRecentDialogsSubmenu()
            },
            {
                label: 'Save',
                accelerator: 'CommandOrControl+S',
                click: () => this.runDocumentCommand(() => this.saveCurrentDialog())
            },
            {
                label: 'Save as ...',
                accelerator: 'Shift+CommandOrControl+S',
                click: () => this.runDocumentCommand(() => this.saveCurrentDialog({ forceSaveAs: true }))
            }
        ];

        if (!this.options.isMac) {
            fileSubmenu.push({ type: 'separator' });
            fileSubmenu.push({ role: 'quit', label: 'Exit' });
        }

        const editMenu: MenuItemConstructorOptions = {
            label: 'Edit',
            submenu: [
                { role: 'undo' },
                { role: 'redo' },
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' }
            ]
        };

        const infoMenu: MenuItemConstructorOptions = {
            label: 'Info',
            submenu: [
                {
                    label: 'User manual',
                    click: () => this.options.openInfoWindow('manual')
                },
                {
                    label: 'API reference',
                    click: () => this.options.openInfoWindow('api')
                },
                ...(!this.options.isMac ? [{
                    label: 'About',
                    click: () => this.options.openInfoWindow('about')
                }] : [])
            ]
        };

        const template: MenuItemConstructorOptions[] = [];

        if (this.options.isMac) {
            template.push({
                label: app.name,
                submenu: [
                    { label: 'About', click: () => this.options.openInfoWindow('about') },
                    { type: 'separator' },
                    { role: 'services' },
                    { type: 'separator' },
                    { role: 'hide' },
                    { role: 'hideOthers' },
                    { role: 'unhide' },
                    { type: 'separator' },
                    { role: 'quit' }
                ]
            });
        }

        template.push({ label: 'File', submenu: fileSubmenu });
        template.push(editMenu);
        template.push(infoMenu);

        return template;
    }

    private readDialogFromPath(filePath: string): string {
        if (isDialogDirectoryPath(filePath)) {
            return readDialogDirectory(filePath);
        }

        if (isDialogPackagePath(filePath)) {
            return readDialogPackage(fs.readFileSync(filePath));
        }

        throw new Error('Unsupported dialog path. Open a .dc.zip package or a dialog directory containing dialog.json and actions.js.');
    }

    private writeDialogToPath(filePath: string, json: string): void {
        validateDialogJsonForSave(json);

        if (isDialogDirectoryPath(filePath)) {
            writeDialogDirectory(filePath, json);
        } else if (isDialogPackagePath(filePath)) {
            fs.writeFileSync(filePath, createDialogPackage(json));
        } else {
            throw new Error('Unsupported save path. Save as a .dc.zip package or into a dialog directory.');
        }
    }

    private defaultDialogSavePath(json?: string): string {
        const dialogName = json ? dialogNameFromJson(json) : '';

        if (this.currentFilePath && this.currentFilePath.trim().length > 0) {
            if (isDialogDirectoryPath(this.currentFilePath)) {
                const parent = path.dirname(this.currentFilePath);
                const name = dialogName || path.basename(this.currentFilePath);
                return path.join(parent, `${name}.dc.zip`);
            }

            const dir = path.dirname(this.currentFilePath);
            const base = dialogName
                || path.basename(this.currentFilePath).replace(/(?:\.dc\.zip|\.[^./\\]+)$/i, '');
            return path.join(dir, `${base}.dc.zip`);
        }

        return `${dialogName || 'dialog'}.dc.zip`;
    }

    private canSaveDirectlyToCurrentPath(): boolean {
        return !!this.currentFilePath &&
            (isDialogPackagePath(this.currentFilePath) || isDialogDirectoryPath(this.currentFilePath));
    }

    private setCurrentDialogPath(filePath: string | null): void {
        this.currentFilePath = filePath;
        this.updateWindowTitle();
        this.options.onMenuNeedsRebuild();
    }

    private addRecentDialogPath(filePath: string): void {
        rememberRecentDialogPath(filePath);
        this.options.onMenuNeedsRebuild();
    }

    private clearRecentDialogPaths(): void {
        clearStoredRecentDialogPaths();
        this.options.onMenuNeedsRebuild();
    }

    private buildRecentDialogsSubmenu(): MenuItemConstructorOptions[] {
        const recents = loadRecentDialogPaths().filter((filePath) => fs.existsSync(filePath));
        if (recents.length === 0) {
            return [
                { label: 'No recent dialogs', enabled: false }
            ];
        }

        const items: MenuItemConstructorOptions[] = recents.map((filePath) => ({
            label: path.basename(filePath),
            sublabel: filePath,
            click: () => this.runDocumentCommand(() => this.loadDialogFromPath(filePath))
        }));

        items.push({ type: 'separator' });
        items.push({
            label: 'Clear menu',
            click: () => {
                this.clearRecentDialogPaths();
            }
        });

        return items;
    }

    private async createNewDialog(): Promise<void> {
        try {
            const expected = await this.confirmReplacement('creating a new dialog');
            if (expected === null) {
                return;
            }
            await runEditorDocumentCommand(this.options.getEditorWindow(), { type: 'new', expected });
            this.setModified(false);
            this.setCurrentDialogPath(null);
        } catch (error) {
            dialog.showErrorBox('New dialog failed', String(error));
        }
    }

    private async openDialogFromNativePicker(): Promise<void> {
        const editorWindow = this.options.getEditorWindow();
        const { canceled, filePaths } = await dialog.showOpenDialog(editorWindow, {
            title: 'Load dialog',
            filters: DIALOG_OPEN_FILTERS,
            properties: ['openFile', 'openDirectory']
        });

        if (canceled || !filePaths || filePaths.length === 0) return;
        await this.loadDialogFromPath(filePaths[0]);
    }

    private async saveCurrentDialog(options: {
        forceSaveAs?: boolean;
    } = {}, snapshot?: string): Promise<boolean> {
        const editorWindow = this.options.getEditorWindow();

        try {
            const data = snapshot ?? (await runEditorDocumentCommand(editorWindow, { type: 'inspect' })).json;
            let destination = this.currentFilePath;
            if (options.forceSaveAs || !this.canSaveDirectlyToCurrentPath()) {
                const { canceled, filePath } = await dialog.showSaveDialog(editorWindow, {
                    title: options.forceSaveAs ? 'Save dialog As...' : 'Save dialog',
                    filters: DIALOG_SAVE_FILTERS,
                    defaultPath: this.defaultDialogSavePath(data)
                });
                if (canceled || !filePath) {
                    return false;
                }
                destination = filePath;
            }
            if (!destination) {
                return false;
            }
            this.writeDialogToPath(destination, data);
            const current = await runEditorDocumentCommand(editorWindow, { type: 'saved', json: data });
            this.setModified(current.dirty);
            this.setCurrentDialogPath(destination);
            this.addRecentDialogPath(destination);
            return true;
        } catch (e: any) {
            dialog.showErrorBox('Save failed', String((e && e.message) ? e.message : e));
            return false;
        }
    }
}

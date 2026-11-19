import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { randomUUID } from 'crypto';

import {
    createDialogPackage as createDialogPackageBytes,
    createDialogPackageFiles,
    isDialogPackageName,
    readDialogFiles,
    readDialogPackage as readDialogPackageBytes
} from '../../core/dialog-package/dialogPackageFormat';

const DIALOG_JSON = 'dialog.json';
const ACTIONS_JS = 'actions.js';
const LEGACY_CUSTOM_JS = 'custom.js';

function dialogMember(root: string, name: string): string {
    const member = name.replaceAll('\\', '/');
    if (path.win32.isAbsolute(member) || /^[a-z]:/i.test(member)) {
        throw new Error('Dialog files must be inside the selected directory.');
    }

    const candidate = path.join(root, member);
    const stat = fs.lstatSync(candidate, { throwIfNoEntry: false });
    const resolved = stat ? fs.realpathSync(candidate) : candidate;
    const relative = path.relative(root, resolved);
    if (relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)) {
        throw new Error('Dialog files must be inside the selected directory.');
    }
    if (stat && !fs.statSync(resolved).isFile()) {
        throw new Error('Expected a regular dialog file.');
    }
    return resolved;
}

export function createDialogPackage(json: string): Buffer {
    return Buffer.from(createDialogPackageBytes(json));
}

export function readDialogPackage(buffer: Uint8Array): string {
    return readDialogPackageBytes(buffer, {
        inflateRaw: (data) => zlib.inflateRawSync(Buffer.from(data))
    });
}

export function readDialogDirectory(dirPath: string): string {
    const root = fs.realpathSync(dirPath);
    const dialogPath = dialogMember(root, DIALOG_JSON);
    if (!fs.existsSync(dialogPath)) {
        throw new Error(`Invalid DialogCreator directory: missing ${DIALOG_JSON}.`);
    }

    const dialogJson = fs.readFileSync(dialogPath, 'utf8');
    const dialog = JSON.parse(dialogJson) as Record<string, unknown>;
    const script = dialog.script as { entry?: unknown } | undefined;
    const entry = String(script?.entry || ACTIONS_JS);
    const scriptPath = dialogMember(root, entry);
    let customJS: string | undefined;
    if (fs.existsSync(scriptPath)) {
        customJS = fs.readFileSync(scriptPath, 'utf8');
    } else if (entry === ACTIONS_JS) {
        const legacy = dialogMember(root, LEGACY_CUSTOM_JS);
        if (fs.existsSync(legacy)) {
            customJS = fs.readFileSync(legacy, 'utf8');
        }
    }

    return readDialogFiles(dialogJson, customJS);
}

export function writeDialogDirectory(dirPath: string, json: string) {
    const dialogFiles = createDialogPackageFiles(json);
    fs.mkdirSync(dirPath, { recursive: true });
    const root = fs.realpathSync(dirPath);
    const files = [
        { path: dialogMember(root, DIALOG_JSON), content: dialogFiles.dialogJson },
        { path: dialogMember(root, ACTIONS_JS), content: dialogFiles.customJS }
    ];
    for (const file of files) {
        const temporary = path.join(root, randomUUID() + '.tmp');
        try {
            const original = fs.statSync(file.path, { throwIfNoEntry: false });
            fs.writeFileSync(temporary, file.content, { flag: 'wx', mode: original?.mode });
            if (original) {
                fs.chmodSync(temporary, original.mode & 0o777);
            }
            fs.renameSync(temporary, file.path);
        } finally {
            fs.rmSync(temporary, { force: true });
        }
    }
}

export function isDialogPackagePath(filePath: string): boolean {
    return isDialogPackageName(filePath);
}

export function isDialogDirectoryPath(filePath: string): boolean {
    try {
        return fs.statSync(filePath).isDirectory() && fs.existsSync(path.join(filePath, DIALOG_JSON));
    } catch {
        return false;
    }
}

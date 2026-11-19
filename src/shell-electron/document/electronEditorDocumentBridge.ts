import { BrowserWindow, ipcMain } from 'electron';
import { randomUUID } from 'crypto';
import { dialogDocumentChannels, type EditorDocumentCommand, type EditorDocumentSnapshot } from '../../core/document/dialogDocumentIpc';

export function runEditorDocumentCommand(
    window: BrowserWindow,
    command: EditorDocumentCommand
): Promise<EditorDocumentSnapshot> {
    const id = randomUUID();
    const sender = window.webContents;
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            clearTimeout(timeout);
            ipcMain.removeListener(dialogDocumentChannels.reply, reply);
            sender.removeListener('destroyed', unavailable);
        };
        const unavailable = () => {
            cleanup();
            reject(new Error('The editor could not complete the document command.'));
        };
        const reply = (event: Electron.IpcMainEvent, requestId: string, result: EditorDocumentSnapshot | null, reason?: string) => {
            if (event.sender !== sender || requestId !== id) {
                return;
            }
            cleanup();
            if (result) {
                resolve(result);
            } else {
                reject(new Error(reason));
            }
        };
        const timeout = setTimeout(unavailable, 5000);
        ipcMain.on(dialogDocumentChannels.reply, reply);
        sender.once('destroyed', unavailable);
        try {
            sender.send(dialogDocumentChannels.command, id, command);
        } catch {
            unavailable();
        }
    });
}

export async function requestEditorDialogJson(window: BrowserWindow): Promise<string> {
    return (await runEditorDocumentCommand(window, { type: 'inspect' })).json;
}

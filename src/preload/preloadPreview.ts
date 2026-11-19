import { contextBridge, ipcRenderer } from 'electron';
import type { PreviewBridge } from '../shell-electron/renderer/previewBridge';

// Sandboxed preloads can require Electron only. Keep all rendering and actions in the page.
if (process.isMainFrame) {
    const bridge: PreviewBridge = {
        onRender(listener) {
            for (const channel of ['renderPreview', 'message-from-main-renderPreview']) {
                ipcRenderer.on(channel, (_event, data) => listener(data));
            }
        },
        onReloadStyles(listener) {
            ipcRenderer.on('reload-css', () => listener());
        },
        log(message) {
            ipcRenderer.send('send-to', 'editorWindow', 'consolog', String(message));
        },
        showMessage(type, title, detail) {
            if (['info', 'error', 'question', 'warning'].includes(type)) {
                ipcRenderer.send('send-to', 'main', 'showDialogMessage', type, String(title), String(detail));
            }
        },
        openSyntax(command) {
            ipcRenderer.send('send-to', 'main', 'openSyntaxPanel', String(command));
        },
        close() {
            ipcRenderer.send('send-to', 'main', 'close-previewWindow');
        }
    };
    contextBridge.exposeInMainWorld('dialogCreatorPreview', bridge);
}

import { coms, setRendererTransport } from '../modules/coms';
import type { RendererTransport } from '../core/ipc/rendererTransport';
import type { PreviewDialog } from '../interfaces/preview';
import { closeHostPreviewWindow, openHostSyntaxPanel } from '../core/host/dialogChildWindow';
import { sendEditorConsoleLog } from '../core/host/editorWindowEvents';
import { showHostDialogMessage } from '../core/host/hostMessages';
import { createDialogRenderer, type DialogRendererHost } from '../renderer/dialogRenderer';

let renderer: ReturnType<typeof createDialogRenderer> | null = null;

const previewHost: DialogRendererHost = {
    log: (message) => sendEditorConsoleLog(coms, message),
    showMessage: (type, message, detail) => showHostDialogMessage(coms, type, message, detail),
    openSyntaxPanel: (command) => openHostSyntaxPanel(coms, command),
    closeDialog: () => closeHostPreviewWindow(coms),
    setTitle: (title) => { document.title = title; }
};

export function renderPreviewDialog(data: unknown, host: DialogRendererHost = previewHost): void {
    const root = document.getElementById('preview-root');
    if (!root) {
        return;
    }
    if (!renderer) {
        renderer = createDialogRenderer(root, host);
    }
    try {
        const payload = typeof data === 'string' ? JSON.parse(data) : data;
        renderer.render(payload as PreviewDialog);
    } catch (error) {
        host.log(`Failed to render preview: ${String(error)}`);
    }
}

export function reloadPreviewStyles(): void {
    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]').forEach(link => {
        link.href = `${link.href.split('?')[0]}?v=${Date.now()}`;
    });
}

export function bootPreviewController(transport: RendererTransport): void {
    setRendererTransport(transport);
    coms.on('reload-css', reloadPreviewStyles);
    window.addEventListener('DOMContentLoaded', () => {
        coms.on('renderPreview', data => renderPreviewDialog(data));
    });
}

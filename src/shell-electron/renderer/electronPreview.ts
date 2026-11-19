import { renderPreviewDialog, reloadPreviewStyles } from '../../preview/previewController';
import { rendererEnvironment } from '../../renderer/environment';
import type { PreviewBridge } from './previewBridge';

declare global {
    interface Window {
        dialogCreatorPreview: PreviewBridge;
    }
}

const bridge = window.dialogCreatorPreview;
rendererEnvironment.log = bridge.log;
rendererEnvironment.reportError = message => bridge.showMessage('error', 'Error', message);
bridge.onReloadStyles(reloadPreviewStyles);
bridge.onRender(data => renderPreviewDialog(data, {
    log: bridge.log,
    showMessage: bridge.showMessage,
    openSyntaxPanel: bridge.openSyntax,
    closeDialog: bridge.close,
    setTitle: title => { document.title = title; }
}));

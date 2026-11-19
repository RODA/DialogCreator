import { net, session } from 'electron';
import * as path from 'path';
import { pathToFileURL } from 'url';

export const previewPage = 'dc-preview://app/pages/preview.html';

export function getPreviewSession(compiledRoot: string): Electron.Session {
    const preview = session.fromPartition('dialogcreator-preview');
    if (preview.protocol.isProtocolHandled('dc-preview')) {
        return preview;
    }

    const source = path.resolve(compiledRoot, '../src');
    preview.protocol.handle('dc-preview', request => {
        const url = new URL(request.url);
        const name = url.pathname;
        if (url.host !== 'app' || request.method !== 'GET') {
            return new Response(null, { status: 403 });
        }
        let file: string;
        if (name === '/pages/electronPreview.js') {
            file = path.join(compiledRoot, 'preview/electronPreview.bundle.js');
        } else if (name === '/pages/preview.html' ||
            /^\/css\/(global|editor|preview)\.css$/.test(name) ||
            /^\/assets\/(?:[\w-]+\/)*[\w.-]+\.(?:svg|ttf|css)$/.test(name)) {
            file = path.join(source, name);
        } else {
            return new Response(null, { status: 404 });
        }
        return net.fetch(pathToFileURL(file).href);
    });
    preview.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
    preview.setPermissionCheckHandler(() => false);
    preview.on('will-download', event => event.preventDefault());
    return preview;
}

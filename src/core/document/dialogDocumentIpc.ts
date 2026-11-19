export type EditorDocumentCommand =
    | { type: 'inspect' }
    | { type: 'saved'; json: string }
    | { type: 'new'; expected: string }
    | { type: 'load'; expected: string; data: unknown };

export interface EditorDocumentSnapshot {
    json: string;
    dirty: boolean;
}

export const dialogDocumentChannels = {
    command: 'editor-document-command',
    reply: 'editor-document-reply',
    dirtyChanged: 'document-dirty-changed'
} as const;

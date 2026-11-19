import { v4 as uuidv4 } from 'uuid';
import type { RendererTransport } from '../core/ipc/rendererTransport';
import { dialogDocumentChannels, type EditorDocumentCommand, type EditorDocumentSnapshot } from '../core/document/dialogDocumentIpc';
import { editorSettings } from '../modules/settings';

export interface EditorDocumentControllerOptions {
    transport: RendererTransport;
    editor: {
        stringifyDialog(): string;
        loadDialogFromJson(data: unknown): void;
    };
    setElementSelected(value: boolean): void;
}

function disableButton(id: string): void {
    const button = document.getElementById(id) as HTMLButtonElement | null;
    if (button) {
        button.disabled = true;
    }
}

function clearStalePropertiesPanel(
    setElementSelected: (value: boolean) => void
): void {
    const propsList = document.getElementById('propertiesList') as HTMLDivElement | null;
    const currentElementId = propsList?.dataset.currentElementId || '';

    if (!propsList || !currentElementId || document.getElementById(currentElementId)) {
        return;
    }

    disableButton('removeElement');
    disableButton('bringToFront');
    disableButton('sendToBack');
    disableButton('bringForward');
    disableButton('sendBackward');
    disableButton('alignLeft');
    disableButton('alignTop');
    disableButton('alignMiddle');
    disableButton('alignRight');
    disableButton('alignBottom');
    disableButton('alignCenter');

    propsList.dataset.currentElementId = '';
    propsList.classList.add('hidden');

    document.querySelectorAll('#propertiesList .element-property').forEach((item) => {
        item.classList.add('hidden-element');
    });
    document.querySelectorAll(
        '#propertiesList [id^="el"]:not([id^="element-anchor-"])'
    ).forEach((item) => {
        (item as HTMLInputElement).value = '';
    });

    setElementSelected(false);
}

export function installEditorDocumentController(
    options: EditorDocumentControllerOptions
) {
    const { editor, transport } = options;
    let savedJson = editor.stringifyDialog();

    function snapshot(): EditorDocumentSnapshot {
        const json = editor.stringifyDialog();
        return { json, dirty: json !== savedJson };
    }

    function load(data: unknown): void {
        const previous = editor.stringifyDialog();
        try {
            editor.loadDialogFromJson(data);
        } catch (error) {
            editor.loadDialogFromJson(previous);
            throw error;
        }
        clearStalePropertiesPanel(options.setElementSelected);
        savedJson = editor.stringifyDialog();
    }

    function execute(command: EditorDocumentCommand): EditorDocumentSnapshot {
        // Property editors commit on blur, including when a native menu has focus.
        const focused = document.activeElement;
        if (focused instanceof HTMLInputElement || focused instanceof HTMLSelectElement) {
            focused.blur();
        }

        if (command.type === 'saved') {
            savedJson = command.json;
        } else if (command.type === 'new' || command.type === 'load') {
            if (editor.stringifyDialog() !== command.expected) {
                throw new Error('The dialog changed while the command was open. Please try again.');
            }
            if (command.type === 'load') {
                load(command.data);
            } else {
                load({ id: uuidv4(), properties: { ...editorSettings.dialog }, elements: [] });
            }
        }

        return snapshot();
    }

    transport.on(dialogDocumentChannels.command, (id, command) => {
        try {
            const result = execute(command as EditorDocumentCommand);
            transport.send(dialogDocumentChannels.reply, id, result);
        } catch (error) {
            transport.send(dialogDocumentChannels.reply, id, null, String(error));
        }
    });

    transport.on('load-dialog-json', load);
    return { execute, snapshot, load };
}

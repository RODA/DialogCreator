import type { HostMessageType } from '../../core/host/hostMessages';

export interface PreviewBridge {
    onRender(listener: (data: unknown) => void): void;
    onReloadStyles(listener: () => void): void;
    log(message: string): void;
    showMessage(type: HostMessageType, title: string, detail: string): void;
    openSyntax(command: string): void;
    close(): void;
}

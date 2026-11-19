// Groups are assembled after their children. Restore the document's back-to-front order.
export function restoreDialogStackingOrder(canvas: HTMLElement, elements: readonly { id?: unknown }[]): void {
    const children = new Map(Array.from(canvas.children, child => [child.id, child]));
    for (const element of elements) {
        const child = children.get(String(element.id));
        if (child) {
            canvas.appendChild(child);
        }
    }
}

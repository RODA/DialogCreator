
# Dialog Creator - User Manual

This document describes how to use the Dialog Creator editor window to design dialogs by adding and arranging UI elements on a canvas.

## Description
The Dialog Creator is a cross-platform, graphical interface for building dialog layouts by placing various UI elements onto a canvas. It allows users to visually design dialogs by adding, positioning, and configuring elements such as buttons, inputs, labels, checkboxes, and more.

It also allows connecting UI elements, then test custom logic instantly in a live preview.

Upon installing and opening the application, the following main window can be seen.


## Overview of the interface

<img src="docs/images/main_window_empty.png" alt="Dialog Creator main window" style="width: 1200px; max-width: 100%;">

This is a fresh instance of the editor window, which can be divided into five main areas.



### Elements panel (left)

<img src="docs/images/elements.png" alt="Elements panel with available UI controls" style="width: 38%;">

The image above shows the Elements panel with available UI controls, in both MacOS and Windows styles.

This panel is the catalog of building blocks. It lists all available element types that can be added to a dialog: buttons, labels, inputs, checkboxes, radios, selects, containers, separators, counters, sliders, and more. Items can be clicked to insert a new instance onto the canvas with sensible default properties. Those defaults can be changed for future inserts (for example, a preferred border or font color for a certain element), using the "Default values" button to open a small window where the per‑type defaults are located.

Those new defaults are saved with the application and persist across sessions.


### Editor toolbar (top of center)

<img src="docs/images/editor_toolbar.png" alt="Editor toolbar with actions" style="width: 60%;">

Z-order (stacking) actions for the current selection:
  - Send to back
  - Send backward
  - Bring forward
  - Bring to front

Grouping actions:
  - Group selected (enabled when 2+ elements are selected)
  - Ungroup (enabled when a persistent group is selected)

Alignment (arranging) actions — align elements relative to the first selected (anchor):
  - Align left, right, top, bottom
  - Align horizontal center (center), align vertical center (middle)
  - When aligning multiple targets at once, their relative spacing is preserved (treated as a block) and the block is aligned to the anchor.
  - Requires at least two selected elements. Use Shift+click or a lasso selection to select multiple.

Delete:
  - Remove the current selection (single element, multiple elements, or an entire group)
  - Also available via Delete/Backspace


All toolbar buttons enable or disable automatically based on what's selected. Selecting elements (to decide for grouping, alignment, or deletion) can be done in two ways: either shift-clicking on each element or using a lasso selection, as per the image above.

### Dialog canvas (center)

This is the main stage where the dialog is laid out. Newly added elements appear here as movable blocks and show a dotted outline when selected. Clicking an element once will select it and reveal its properties on the right, while clicking on empty space will clear the selection.

<img src="docs/images/selection.png" alt="Selecting elements" style="width: 60%;">

Elements can be dragged to reposition them, and their movement is constrained within the canvas with a small padding so items don't slip outside the visible area. Multiple elements can be selected with Shift‑click or by drawing a lasso on empty canvas, as per the image above.

These elements can then be moved together or aligned from the toolbar. Right‑clicking an element / group reveals quick actions like Duplicate, Group, or Ungroup.


### Properties panel (right)

<img src="docs/images/button_properties.png" alt="Properties for the button element" style="width: 50%;">

This panel displays properties for the selected element, in the image above showing a button's properties. Different elements have different sets of properties, so only properties relevant to the selected element type are shown and enabled.

All elements have Left and Top properties to control their position on the canvas. Other properties depend on the element type, such as Label and Color for buttons, Value for inputs and labels, Options for selects, Checked for checkboxes, and so on.

<img src="docs/images/color_property.png" alt="The color property setting" style="width: 30%;">

Colors can either be typed as hex codes (e.g., `#FF0000` for red) or selected via a color picker that opens when clicking the color swatch, as in the image above. The color picker dissapears when clicking elsewhere on the dialog, or pressing the ESC key.

Some properties can be overwritten with custom JavaScript code in the Actions window, for example Enable or Visible, using a pre-defined set of API commands, see the details in the [API reference](API.md).


### Dialog properties and Actions (bottom)

The whole dialog has properties of its own, for instance width and height to establish how large it should be, or a name (to be referred to from other dialogs) or a title (shown in the dialog's title bar).

Select **Resizable** below **Actions** to let users resize the dialog window in a host that supports it, such as DialogForge. **Width** and **Height** set the opening size. The checkbox is off by default. Changing it stores the setting as `properties.resizable` in `dialog.json`.

It also has a global font size that affects all elements uniformly, all of which are saved with the dialog and reflected in the live Preview window.

The dialog-level **Language** property sets the source locale of the dialog text (for example `en_US`, `ro_RO`, `de_DE`). This locale is exported with the dialog JSON and used as the base locale for translations in target applications.

The dialog-level **Runtime provider** property carries the target execution provider that the dialog scripts are meant to build commands for, such as `R`, `Python`, or `Julia`. Preview exposes this value to custom JavaScript as `runtimeProvider` so dialogs can branch on provider-specific command syntax when needed.

The dialog-level **Dependencies** property lists the packages the dialog needs
from that runtime provider, separated by a comma or a semicolon. A dialog whose
commands call `wtable()` and `recode()` would declare:

```text
admisc, declared
```

Every runtime provider has some notion of packages, even though the word differs
between them, so the field is a plain list and the meaning follows whichever
provider the dialog targets. Leave it empty when the dialog only uses what the
provider offers out of the box.

Dialog Creator itself does not install anything, and Preview ignores this
property: it exists so the requirement travels with the dialog. It is saved into
`dialog.json` inside the `.dc.zip` package, which lets a target application see
what a dialog needs at the moment it is imported, instead of discovering a
missing package when a user first runs the command.

There is also an Actions button to open the code window for adding custom JavaScript logic for dialog behavior. It can be used to define how the elements interact with each other based on user input: showing/hiding/enabling controls, and updating values programmatically.

<img src="docs/images/dialog_actions.png" alt="Dialog properties with the Resizable checkbox below Actions" style="width: 628px; max-width: 100%;">

### Localization in exported JSON

When a dialog is saved, the JSON includes:

- `properties.language`: the source language selected in Dialog properties.
- `i18n.baseLocale`: set from `properties.language`.
- `i18n.locales`: locale dictionaries with translatable strings.

The base-locale dictionary is generated from visible dialog text such as:

- `dialog.title`
- `elements.<id>.label`
- `elements.<id>.value`
- `elements.<id>.items.<index>`

Custom JavaScript messages that are not visible elements, such as validation
errors or warning dialogs, are translated automatically by the API functions
that display them:

```javascript
addError(c_datasets, 'No dataset selected');
showMessage('No dataset selected', '', 'warning');
```

Message lookup checks the active dialog language first, then the base locale,
and finally returns the original text.

Stable message keys can still be preserved in the locale dictionaries. For
example, the base locale can store `"messages.noDatasetSelected": "No dataset selected"`,
while another locale stores the same key with the translated message. Calling
`addError(c_datasets, 'No dataset selected')` will resolve through that stable key.

This data is meant for the target app that imports the dialog. Dialog Creator does not auto-translate the editor UI.

Example:

```json
{
  "properties": {
    "name": "NewDialog",
    "title": "Settings",
    "language": "en_US",
    "runtimeProvider": "R"
  },
  "i18n": {
    "baseLocale": "en_US",
    "locales": {
      "en_US": {
        "dialog.title": "Settings",
        "elements.button1.label": "OK"
      },
      "ro_RO": {
        "dialog.title": "Setari",
        "elements.button1.label": "Confirma"
      }
    }
  }
}
```



## Description of Elements

### Button
The Button element represents a clickable button. It can be styled and configured with different actions to perform when clicked.

### Input
The Input element allows users to enter text or data. Internally it behaves like a single-row wrapping text area: long text wraps visually inside the element height, but pressing `Enter` commits the value and removes focus instead of inserting a new line. The `height` property controls how tall the element is, and a vertical scrollbar appears only when the wrapped content exceeds that visible height.

### Select (Dropdown)
The Select element provides a dropdown menu for users to choose from a list of options. It can be configured with default selections and multiple selection capabilities.

### Checkbox
The Checkbox element allows users to make binary choices (checked or unchecked), generally as a true / false switch when writing the options in the command syntax.

### Radio Button
The Radio Button element allows users to select one option from a set of mutually exclusive choices. Radio buttons can be grouped together to form a selection group.

### Counter
The Counter element allows users to increment or decrement a numeric value within a specified range. It can be configured with minimum and maximum limits, plus a start value.

### Slider
The Slider element provides a graphical interface for selecting a value from a continuous range. It can be customized with different step sizes and value ranges.

### Label
The Label element displays static text or information. It can be customized with different font colors, and its size depends on the text content, up to a certain maximum width.
If the text exceeds the maximum width, it will be truncated with an ellipsis (`...`). There is a control for how many lines of text are shown before truncation using the Line Clamp property.

Like the other individual elements, a Label can use optional [Anchor positioning](#anchor-positioning) to follow another element.

Choose **Optical middle** in **V align** to center the visible text within the label box. The renderer measures the visible lines together and recalculates the shift when the text or language changes. The shift preserves line spacing and the box used by attachments. Choose **Middle** when you want to center the line box and keep a consistent baseline across labels.

### Separator
The Separator element is a visual divider used to separate different sections or groups of elements within the dialog.

### Container
The Container element is a versatile component that can hold multiple items. It supports single or multi-selection modes and can be populated dynamically via the API.
The items in a Container can be selected and deselected by clicking, and multi-selection is supported via Shift+click for range selection. In single-selection mode, clicking the active item clears the selection. Their type can be restricted (e.g., numeric, character, date) so that only items of that type are enabled and selectable.

Its properties panel exposes an **Item type** dropdown alongside the selection mode. It defaults to **Any**, which allows all items to remain interactive. Choose a specific type (Numeric, Factor, Calibrated, Binary, Character, Categorical, or Date) to enforce that only items whose metadata matches the selected type stay selectable. Items with a different type are visually muted, ignore clicks, and are removed from the active selection.

Use `setValue(container, array)` to populate a Container. A string supplies both the row name and its visible text. An object can supply a separate display `label`, type flags, and the initial selection state.

```javascript
setValue(container, [
  { name: "age", label: "Age in years", numeric: true, active: true },
  "gender"
]);
```

The first row displays **Age in years**. `getSelected(container)` returns `["age"]`, so scripts can use the variable name directly. Use the row name when selecting, renaming, or removing rows in code. Helpers such as `listColumns()` provide type metadata that Containers can use to disable rows that do not match **Item type**.

This element has another useful property called **Item Order**. When activated, the order in which the items are clicked is duly remembered, and `getSelected()` returns selections in that order. For instance in statistics, when creating a cross-tabulation from two categorical variables, it does matter which variable is selected first (on the rows) and which second (on the columns).

Another Container property is **Pin on top**. When enabled, the currently selected items are visually moved to the top of the list in Preview, while all unselected items remain below in their original order. This is useful when working with long lists because the active selection stays visible even after scrolling or filtering the container.

When **Pin on top** is combined with **Item Order**, the pinned rows keep the same click order returned by `getSelected()`. Without **Item Order**, selected rows are still pinned above the others, but ties between selected rows fall back to their original list order.


### Choice
The Choice element is a list control built for (ordered) choices. Each item acts like a selectable option, and the list itself can optionally be reordered by drag-and-drop. Because it combines sorting and ordering, it can be used in a wide variety of ways:

- **Multi-select**: when Ordering is disabled, items behave like simple on/off selections from a predefined list.
- **Sorting selector**: choose which fields are active, and (optionally) their direction (ascending/descending).
- **Ranking list**: drag items up and down to establish a priority order (the order of items is the ranking).

Its properties include:

- **Items**: the list of item labels (comma/semicolon separated).
- **Sortable**: if Yes, items can be reordered by dragging.
- **Ordering**: stored values are `increasing`, `decreasing`, or `no`. `Yes, increasing` cycles through `not selected → ascending → descending → not selected`; `Yes, decreasing` cycles through `not selected → descending → ascending → not selected`; `No` cycles through `not selected → selected → not selected` and no arrow is shown.
- **Align**: text alignment for item labels (left/center/right).
- **Colors**: Background/Font/Active background/Active font/Border colors affect the list and the active item styling, just like the Container element.

In custom JS, `getValue(element)` returns the ordered items along with their state (`off`, `asc`, `desc`). `getSelected(element)` returns the active selections; for Ordering-enabled lists, this includes the direction suffix, while for `No` it returns labels only. Programmatic updates via `setValue()` or `setSelected()` may also include direction suffixes such as `income:desc`.


## Anchor positioning

All individual controls support optional **Attach to** positioning: Button, Input, Select, Checkbox, Radio, Counter, Slider, Label, Separator, Container, and Choice. Any of these can follow another individual control. Absolute **Left** and **Top** positioning remains the default; existing dialogs keep their absolute positions unless you choose an attachment.

Select a control and choose a target in **Attach to**, under Layout properties. The two controls must have the same immediate parent: both directly on the canvas, or both inside the same group. A control inside one group cannot attach to a control outside that group or inside a different group. Groups themselves cannot be attached or used as targets. A radio-button selection group is separate from an element group and does not determine attachment eligibility.

### Attach properties

| Property | Meaning |
| --- | --- |
| **Attach to** | The control whose position and measured size the selected control follows. Choose **None (absolute)** to use Left and Top instead. |
| **Side** | Places the selected control Left, Right, Above, or Below the target. |
| **Gap** | Distance in pixels between the two control boxes on the chosen side. Zero makes the boxes touch; a negative gap allows overlap. |
| **Align** | Aligns the boxes along the other axis: Start, Middle, or End. See the examples below. |
| **Offset** | Additional displacement in pixels along that other axis. Positive values move down for Left/Right, or right for Above/Below; negative values move up or left. |

A new attachment starts with Side **Left**, Gap **10**, Align **Middle**, and Offset **0**. The properties panel scrolls vertically when its contents exceed the available height.

### What Align means

Attach **Align** positions the whole control relative to its target. Its meaning depends on Side:

| Side | Start | Middle | End |
| --- | --- | --- | --- |
| **Left** or **Right** | Match the top edges | Match the vertical centres | Match the bottom edges |
| **Above** or **Below** | Match the left edges | Match the horizontal centres | Match the right edges |

For example, to put a label beside an input, select the label, attach it to the input, and choose **Left**, Gap **10**, Align **Middle**, and Offset **0**. The label's right edge stays 10 pixels from the input's left edge, and their vertical centres line up. If a translation makes the label wrap onto two lines, it remains centred beside the input.

To place a button below another control and align their right edges, choose **Below** and Align **End**. Gap controls the vertical separation; Offset shifts the button horizontally. With Side **Right**, Align **Middle**, and Offset **-1**, the selected control sits one pixel above the vertically centred position.

Attach **Align** is separate from a Label's **H align** and **V align**, which control the text within its own layout. Changing Attach Align moves the label box; changing text alignment does not change the attachment's Side or Gap. Gap measures control-box edges, so padding and the shapes of the letters or radio mark can make the visible ink-to-ink distance slightly larger.

### Moving, detaching, and saving

While attached, **Left** and **Top** show the calculated position and are read-only. Dragging or nudging the control adjusts its Gap and Offset without detaching it. Moving or resizing the target moves its dependents. Choose **None (absolute)** to detach at the current position and edit Left and Top again.

Attachments use measured control sizes, including translated text, wrapping, and clipping. They do not translate or resize the dialog canvas itself. Check Preview in the languages you intend to distribute to see whether the whole layout still fits.

The package stores the attachment and authored fallback coordinates. Calculated runtime positions do not overwrite those fallback coordinates. An attachment refers to the target's stable element ID, rather than its scripting name in `actions.js`; renaming a control does not require rewriting the attachment.

### Chains and circular references

An attached control can itself be a target. For example, a label can follow an input, and a radio button can follow that label. The chain is resolved from the target outward, so the radio follows changes to the translated label's size.

Circular references are invalid:

- A control cannot attach to itself.
- If A follows B, B cannot follow A.
- If A follows B and B follows C, C cannot follow A. The same rule applies to longer chains.

Targets that would create a loop are disabled in **Attach to** and marked **circular reference**. Their tooltip shows the dependency path. Change a target or detach a control to break the loop.

If an imported dialog has a missing target, a cross-group reference, or a circular dependency, an explicit warning identifies the problem. Affected controls and any controls depending on them keep their fallback or last position; independent valid chains continue to work. The attachment remains available for repair and is never silently converted to absolute positioning. Resolve these relationship errors before saving. Malformed attachment properties are rejected during validation.

### Shared rendering with DialogForge

DialogCreator owns the canonical control renderer. Its Editor uses the shared control factory with authoring covers and selection tools; Preview mounts the runtime controls. DialogForge consumes a versioned package generated from that same implementation, including the control DOM, CSS, fonts, icons, localization, and attachment layout rules. It does not maintain a separate standard-control renderer or app-specific alignment corrections.

For the same dialog, translation, and runtime state, Preview and DialogForge follow the same control layout and attachment contract, including the circular-reference rules above. DialogForge's native and browser hosts use the same packaged renderer. Host adapters provide window operations, backend data, command execution, and saved-state integration. Explicit host extensions, such as the Venn plot toolbar, can compose controls into their own surfaces.

Use Preview to check the portable layout. Also check the dialog in its target application when actions depend on runtime data or host services, since those services can populate controls or change their state. The shared renderer does not make Preview execute DialogForge's backend commands.


## Keyboard shortcuts

Arrange (Z-order) actions:

- Cmd/Ctrl + ↑: Bring forward, moves the element one step forward in stacking order.
- Cmd/Ctrl + Shift + ↑: Bring to front, places the element above all others in the canvas.
- Cmd/Ctrl + ↓: Send backward, moves the element one step backward in stacking order.
- Cmd/Ctrl + Shift + ↓: Send to back, places the element behind all others in the canvas.

These actions are disabled when no element is selected.

Grouping:

- Cmd/Ctrl + G: Group selected
- Cmd/Ctrl + Shift + G: Ungroup selected group

Movement (nudge):

- Arrow keys: Move selected element(s) by 1px
- Shift + Arrow keys: Move selected element(s) by 10px

Global:

- Cmd/Ctrl + A: Select all elements on the canvas (Editor window)

Notes:

- Shortcuts only apply when at least one element is selected and focus is not inside a text field (unless stated otherwise).
- Cmd/Ctrl modifiers are reserved for arrange and grouping actions; nudging uses arrows without Cmd/Ctrl.
- When multiple elements are selected, nudging moves all selected elements together.


## Shortcuts cheatsheet

![Shortcuts cheatsheet](docs/images/shortcuts-cheatsheet.svg)



## Working with elements

### Add a new element

In the Elements panel (left), click the element to be added. It will be inserted on the dialog canvas with default properties.

### Select an element

- Click an element on the canvas to select it.
- A selected element is highlighted with a dotted outline.
- The buttons on the top toolbar are enabled when an element is selected.

### Deselect elements

- Click on an empty area of the dialog canvas to clear the selection.
- The buttons on the top toolbar become disabled.

### Move an element

- Drag an element to reposition it.
- Movement is constrained within the dialog canvas with a small margin.
- Use Arrow keys to nudge by 1px; hold Shift for 10px steps (when an element is selected and focus is not in an input).

### Remove an element

- Press Delete/Backspace (when the focus is not inside a text field) to remove the selected element, or
- Click the Remove button (Trashcan icon) in the top toolbar.

## Preview window

- Opens from the File menu (Preview) or using the keyboard shortcut (Cmd/Ctrl + P)
- It renders the dialog with live interactions.
- Disabled elements stay visible and use the configured **Disabled color** where available. Inputs and selects keep their size when disabled.
- Pressing ESC closes the Preview window.

Item selections in Preview

- Containers support multi-selection. Clicking an item toggles its selection (active state); in single-selection mode, clicking the active item clears it. A `'change'` event is dispatched on the Container so that handlers can react.
- Select elements are single-choice. Changing the selection dispatches `'change'` like native selects.

Runtime errors in Preview

- When Custom JS misuses the API (e.g., unsupported event, unknown element, invalid select option), a visible error box appears inside the Preview canvas. This helps spot issues without checking the console.
- The error box can be dismissed with ESC.



## Custom JS code — quick start

Dialog Creator supports custom JavaScript through a built-in API. For events, helper functions, and the full reference, open the [API reference](API.md).

This section includes quick-start recipes, container population examples, validation helpers, and practical scripting patterns.

<img src="docs/images/actions_window.png" alt="The action window" style="width: 793px;">

Some dialogs have complex behaviors that require custom JavaScript code. Open the code window with the Actions button at the bottom of the Editor. This code runs at the top level automatically, with a dedicated, provided API.

The stored dialog format is now split on purpose:

- `dialog.json` carries the dialog structure and properties.
- `actions.js` carries the dialog behavior and is the canonical script file for saved dialogs.

Elements can be referred to by their Name (ID) either quoted or not. For example, `getValue(input1)` is the same as `getValue('input1')`.

Notes on missing elements and strict operations:

- For simple getters/setters (getValue/setValue), if a name is not found, reads return `null` (or a safe default) and writes are ignored.
- For event-related or selection operations (on, select), using an unknown element will throw a SyntaxError and show the error overlay in Preview.

Common patterns that can be used:

1. Show the input's value in a label on change

```javascript
onChange(input1, () => {
  const value = "input1: " + getValue(input1);
  setValue(statusLabel, value);
});
```

2. Show or hide a label when a checkbox is toggled

```javascript
onClick(checkbox1, () => show(label1, isChecked(checkbox1)) );
```

Which is equivalent to:

```javascript
onClick(checkbox1, () => {
  if (isChecked(checkbox1)) {
    show(label1);
  } else {
    hide(label1);
  }
});
```

3. Show a select value in a label

```javascript
onChange(countrySelect, () => {
  setValue(statusLabel, "Country: " + getValue(countrySelect));
});
```

4. Update text programmatically

```javascript
setValue(statusLabel, "Ready");
```

5. Preserve the old selection-memory behavior as an app-specific external helper

```javascript
onChange(c_datasets, async () => {
  await callExternal('rememberSelectionBy', {
    source: c_datasets,
    dependents: [c_x, c_y]
  });
});
```

This keeps the old idea available as a host-app extension without keeping it in Dialog Creator's core UI API.

6. Make an input act like a search box for a container

```javascript
searchIn(i_search, c_variables);
```

As the user types, the Container filters its visible row text. The match is case-insensitive, partial matches are allowed, and the current search remains active if the Container is repopulated with `setValue()`.

7. Enable transient `Cmd/Ctrl+F` search for specific containers

```javascript
enableSearch(c_outcome, c_condition);
```

When the pointer is over an enabled registered container, pressing `Cmd/Ctrl+F` opens a transient search box above that container in Preview. Only one transient search box can be open at a time. `Esc` closes it and clears the filter; if it loses focus while empty, it closes automatically.

8. Build the generated command without formatting it by hand

```javascript
updateSyntax(call('using', 'ess', 't.testhv(F3_agea ~ F2_gndr)'));
```

```text
using(
  ess,
  t.testhv(F3_agea ~ F2_gndr)
)
```

`call()` puts one argument per line, and `block()` does the same for a group of
statements wrapped in braces:

```javascript
updateSyntax(call('using', [
  'ess',
  block([
    '.table <- wtable(B1_polintr, F2_gndr)',
    'print(.table)',
    'chisq.test(.table)'
  ])
]));
```

```text
using(
  ess,
  {
    .table <- wtable(B1_polintr, F2_gndr)
    print(.table)
    chisq.test(.table)
  }
)
```

The indentation is worked out from how deeply each piece is nested, so a dialog
never needs to write line breaks or count spaces. Arguments that are empty are
dropped, which means an optional part of a command can be added unconditionally.
See the [API reference](API.md) for the details, including `indent()`.

9. Refer to the selected dataset in the command

```javascript
updateSyntax(call('using', [
  getReference(c_datasets),
  't.testhv(F3_agea ~ F2_gndr)'
]));
```

Use `getSelected(c_datasets)[0]` for the dialog's own logic, and
`getReference(c_datasets)` for the text that goes into the command. They are
usually the same name, but a target app may have a filter active on that
dataset, in which case `getReference()` returns the matching `subset()` call and
the command runs on that subset instead:

```text
using(
  subset(
    ess,
    F1_cntry == "RO"
  ),
  t.testhv(F3_agea ~ F2_gndr)
)
```

The dialog does not need to know whether a filter is active, and `call()` takes
care of indenting the nested `subset()` correctly. In Preview there is no host
data environment, so `getReference()` returns the plain dataset name.

Events:

- Buttons and custom checkboxes/radios usually use `'click'`.
- Text inputs can use `'change'` (on blur) or `'input'` (as you type).
- Selects use `'change'`.
- Tip: Prefer the helpers `onClick`, `onChange`, `onInput` for readability.
- Radio groups: pass the group name to `onChange(groupName, handler)` to attach a handler to every radio in that group. Similar to element names, if the group name is a valid identifier (e.g. `radiogroup1`), the quotes may be omitted.

Programmatic events:

- Convenience functions: `triggerChange(name)` and `triggerClick(name)` are shortcuts for triggering 'change' and 'click' events respectively.

Initialization

- The top-level custom code runs after the Preview is ready (elements rendered and listeners attached). Handlers can be directly registered and initial state can be set without extra lifecycle wrappers.
- Event helpers:
  - `onClick(name, fn)`
  - `onChange(name, fn)`
  - `onInput(name, fn)`


```javascript
onClick(button1, () => {
  // do something
});
```


## File menu actions

- **New** starts a blank dialog.
- **Load** opens a `.dc.zip` package. The desktop app can also open an unzipped dialog directory containing `dialog.json` and `actions.js`.
- **Save** updates the existing dialog on desktop. **Save As** saves it to a new location. In the browser, both commands download a `.dc.zip` package containing `dialog.json` and `actions.js`.
- **Preview** opens the live preview.

If you start a new dialog or open another one with unsaved edits, choose **Save**, **Don't Save**, or **Cancel**. In the browser, finish saving the downloaded package before choosing **Continue**. On desktop, **Reload from disk** asks for confirmation before discarding unsaved edits.

## Multi-selection and grouping

### Select multiple elements

- Shift + Click to add or remove elements from the current selection.
- Lasso selection: Click and drag on an empty area of the dialog canvas to draw a selection rectangle. All elements overlapping the rectangle are selected.
  - Hold Shift while lassoing to add to the existing selection instead of replacing it.

### Move multiple elements together (ephemeral selection)

- When two or more elements are selected (but not grouped), dragging any selected element will move all selected elements together.
- Arrow key nudging also moves all selected elements together.
- In the Properties panel, the Type field shows "Multiple selection" and only Left and Top are editable; changing these moves the whole selection.

### Group selection (persistent group)

- To lock a multi-selection into a single movable unit, click the Group button in the toolbar or press Cmd/Ctrl + G.
- A group container is created around the selected elements. Selecting a child of a group selects the whole group.
- Groups can be moved and nudged like individual elements.

### Ungroup

- Select the group container and click Ungroup in the toolbar or press Cmd/Ctrl + Shift + G to return the elements to the top level. The former members remain selected.


## Tips and tricks

- Right-click an element or group to access quick actions like Duplicate, Group, or Ungroup.
- Press Enter while editing a property field to commit changes (the editor will blur the field to trigger the update).
- Some numeric fields are constrained (e.g., size within the canvas, line clamp limited to a small maximum). If a value is out of range, the editor will adjust it automatically.
- Element Name (ID) must be unique. If a duplicate is entered, it will be rejected and an error shown.
- Visibility (isVisible) and Enabled (isEnabled) toggles affect how elements render and behave in the editor.


## Troubleshooting

- Arrange buttons are disabled
  - Ensure an element is selected. Click an element on the canvas.

- Delete key doesn't remove the element
  - Make sure focus isn't inside a text field. Click on the canvas and try again.

- Property change seems ignored
  - Most properties apply on blur (when the input loses focus). Press Enter or click elsewhere to commit.

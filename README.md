# Glass Design for ONLYOFFICE Slides

An offline presentation add-on for ONLYOFFICE Desktop Editors 10. Apply silver or transparent glass to editable shapes, or add reusable architecture, comparison, and field-results layouts. No account, API key, embedded macro, or external rendering service is required.

![Native slide shapes and a connector behind a glass pane](preview.png)

## Install

1. Download **Glass-Design.plugin** from the [latest release](https://github.com/mud-the-developer/onlyoffice-glass-design/releases/latest).
2. Open a presentation. Under **Plugins → Plugin Manager**, choose **Install plugin manually** and select the downloaded file.
3. Open **Plugins → Glass Design**. If the new version is not visible, reopen the editor.

## Use

- Select **Silver** or **Clear Glass** and set **Transparency** (0–100%, in steps of 5). The panel shows a preview; it does not change the presentation until you press a command.
- Click a shape's **border**, not the text inside it. Click **Style selected shapes**. Ordinary styling supports multiple selected shapes; the glass panes keep their editable geometry and text.
- To bend a backdrop, select **one unrotated rectangular or rounded pane**, turn on **Refract backdrop behind block**, and apply the style. Try a diagonal straight line crossing the pane over an opaque solid background at 80–85% transparency. The line remains a separate, editable object: only a narrow band of the glass fill changes.
- **Add glass layouts** registers three native layouts in the current presentation. Find them under **Home → Add Slide**. The clear and silver layout families can coexist.

## What refraction can sample

The add-on reads supported objects behind the pane in stacking order: plain rectangles, rounded rectangles, ellipses, straight lines and supported straight connectors, and embedded PNG/JPEG pictures. Use a known opaque base. If an intersecting object cannot be represented faithfully, the add-on reports a limitation rather than changing the backdrop or inventing missing pixels. Text, groups, charts, complex paths, and picture effects are not general-purpose refraction sources.

After applying refraction, leave the panel open. When you finish moving or resizing the pane or moving a drawing behind it, the add-on recalculates the fill on the active slide without selecting or flattening any object. If the new backdrop cannot be sampled, the pane switches to plain glass until a supported move is made. Apply the style again after changing backdrop colors, or to resume tracking after closing and reopening the panel or document. The last rendered correction stays in the saved shape fill: recipients can view it without the add-on, but it is not a live PowerPoint shader.

## Install from this checkout on macOS

Quit ONLYOFFICE normally. From the repository root:

```sh
plugins="$HOME/Library/Application Support/asc.onlyoffice.ONLYOFFICE/data/sdkjs-plugins"
destination="$plugins/{D129BF8F-7E3F-4937-B836-B9EED7A3C27E}"
mkdir -p "$destination"
cp glass-addon/* "$destination/"
```

The add-on uses the editor's local `v1/plugins.js` bootstrap. Do not modify the signed application bundle. To build an installable archive, zip the **contents** of `glass-addon/` at the archive root, including `config.json`. See [ONLYOFFICE's desktop plugin installation guide](https://api.onlyoffice.com/docs/plugins/development-workflow/installing-and-testing/desktop-editors-installation).

This is an independent add-on, not an official ONLYOFFICE product.

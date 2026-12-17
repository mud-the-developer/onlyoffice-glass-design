# Glass Design for ONLYOFFICE Slides

An offline presentation add-on for ONLYOFFICE Desktop Editors 10. Choose from five glass finishes for editable shapes and reusable architecture, comparison, and field-results layouts. No account, API key, embedded macro, or external rendering service is required.

![Silver, Clear Glass, Liquid Lens, Frosted Satin and Smoked Glass over the same backdrop](glass-design-set.png)

## Install

1. Download **Glass-Design.plugin** from the [latest release](https://github.com/mud-the-developer/onlyoffice-glass-design/releases/latest).
2. Open a presentation. Under **Plugins → Plugin Manager**, choose **Install plugin manually** and select the downloaded file.
3. Open **Glass Design → Materials**. If the ribbon tab is missing, enable **Glass Design** under **Plugins → Background plugins**.

## Use

- Select **Silver** (opaque silver), **Clear Glass** (thin clear rim), **Liquid Lens** (polished lip and directional glint), **Frosted Satin** (soft diffuse reflection) or **Smoked Glass** (graphite edges). Adjust **Transparency** in 5% steps. Changing the picker updates the preview, not the presentation.
- Click a shape's **border**, not the text inside it. Click **Style selected shapes**. Ordinary styling supports multiple selected shapes; the glass panes keep their editable geometry and text.
- To bend a backdrop, select **one unrotated rectangular or rounded pane**, turn on **Refract backdrop behind block**, and apply the style. Try a diagonal straight line crossing the pane over an opaque solid background at 80–85% transparency. The line remains a separate, editable object: only a narrow band of the glass fill changes.
- **Add glass layouts** registers three native layouts in the current presentation. Find them under **Home → Add Slide**. Each material has its own family; adding another does not replace the previous family.

## What refraction can sample

The add-on reads supported objects behind the pane in stacking order: plain rectangles, rounded rectangles, ellipses, straight lines and supported straight connectors, and embedded PNG/JPEG pictures. Use a known opaque base. If an intersecting object cannot be represented faithfully, the add-on reports a limitation rather than changing the backdrop or inventing missing pixels. Text, groups, charts, complex paths, and picture effects are not general-purpose refraction sources.

After applying refraction, you can close the Materials panel. The background plugin continues to watch the active slide in this open presentation and updates the fill after a move or resize. When the new backdrop cannot be sampled, the pane temporarily switches to plain glass. Apply the style again after changing backdrop colors or reopening the document. Disabling the background plugin ends its session. The last rendered correction stays in the saved fill and is visible without the add-on; it is not a live PowerPoint or Apple shader.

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

## License

The original plug-in code and instructions are under the [MIT License](LICENSE). Keep `LICENSE` and `ARTWORK.txt` in the plug-in archive. The icon (`glass-addon/icon.svg`) and the preview images (`glass-design-set.png`, `preview.png`) may be viewed for reference and redistributed unchanged with the tool. They are not licensed for separate reuse. This does not restrict slides you create with the plug-in. Third-party software and trademarks remain subject to their owners' terms.

// ONLYOFFICE serializes this function for callCommand. Keep its helpers inside it.
// Inspect drawings inside the editor; only the paint whitelist below crosses to the panel.
function glassBackdrop() {
    'use strict';
    var pick = 'Select one visible, ungrouped rectangle or rounded rectangle by its border.';
    var background = 'Set a solid slide background or place an opaque rectangle beneath the artwork.';
    var plain = 'Use a visible, uncropped local PNG or JPEG without borders, masking or picture effects.';
    var effects = 'Remove shadows, effects and unsupported styling from the backdrop artwork.';
    var privateText = 'Text cannot be sampled. Move the text above the glass or place an opaque rectangle between it and the glass.';
    var message = 'The editor could not safely read this drawing stack.';
    var limit = 8 * 1024 * 1024, imageBytes = 0, pane, slide, selection;
    var layers = [], base = null;
    function stop(reason) { message = reason; throw 0; }
    function frame(d) {
        var b = {x: d.GetPosX(), y: d.GetPosY(), w: d.GetWidth(), h: d.GetHeight(),
            angle: d.GetRotation(), flipH: d.GetFlipH(), flipV: d.GetFlipV()};
        if (![b.x, b.y, b.w, b.h, b.angle].every(Number.isFinite) || b.w < 0 || b.h < 0 ||
            !(b.flipH == null || typeof b.flipH === 'boolean') || !(b.flipV == null || typeof b.flipV === 'boolean')) stop(message);
        // An omitted DrawingML xfrm flip attribute is false. The xfrm itself is checked separately.
        b.flipH = !!b.flipH; b.flipV = !!b.flipV;
        return b;
    }
    function touches(b, pen) {
        var a = b.angle * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
        var dx = (b.w * c + b.h * s) / 2 + pen, dy = (b.h * c + b.w * s) / 2 + pen;
        var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        return cx + dx >= pane.x && cx - dx <= pane.x + pane.w && cy + dy >= pane.y && cy - dy <= pane.y + pane.h;
    }
    function covers(b) {
        // Rectangle containment in the layer's local axes. Flips do not change a rectangular footprint.
        var a = b.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        var dx = pane.x + pane.w / 2 - b.x - b.w / 2, dy = pane.y + pane.h / 2 - b.y - b.h / 2;
        return 2 * Math.abs(c * dx + s * dy) + Math.abs(c) * pane.w + Math.abs(s) * pane.h <= b.w &&
            2 * Math.abs(c * dy - s * dx) + Math.abs(s) * pane.w + Math.abs(c) * pane.h <= b.h;
    }
    function radius(d, preset, b) {
        if (preset !== 'roundRect') return 0;
        var adj = d.GetGeometry().GetAdjValue('adj');
        if (!Number.isFinite(adj)) stop('The editor could not resolve the rounded rectangle adjustment.');
        return Math.min(b.w, b.h) * Math.max(0, Math.min(50000, adj)) / 100000;
    }
    function metadata(d) {
        var raw = d.ToJSON();
        if (typeof raw !== 'string' || raw.length > limit + 65536) stop('Use smaller artwork (8 MiB maximum encoded picture data).');
        return JSON.parse(raw);
    }
    function visible(meta) {
        var nv = meta.nvSpPr || meta.nvCxnSpPr || meta.nvPicPr;
        if (!nv || !nv.cNvPr) stop('The editor could not establish whether the drawing is visible.');
        var hidden = nv.cNvPr.hidden;
        if (hidden === true) return false;
        if (hidden != null && hidden !== false) stop('The editor could not establish whether the drawing is visible.');
        return true;
    }
    function checkEffects(d, meta) {
        var sp = meta.spPr, ref = meta.style && meta.style.effectRef;
        if (!sp || !sp.xfrm || sp.effectDag || (sp.effectLst && Object.keys(sp.effectLst).some(function (key) {
            return sp.effectLst[key] != null;
        })) || (ref && ref.idx !== 0) || d.GetShadow() ||
            (sp.bwMode != null && sp.bwMode !== 0 && sp.bwMode !== 'auto')) stop(effects);
    }
    function color(r, g, b, opacity, reason) {
        if (![r, g, b].every(function (v) { return Number.isInteger(v) && v >= 0 && v <= 255; }) ||
            !Number.isFinite(opacity) || opacity < 0 || opacity > 255) stop(reason);
        if (opacity === 0) return null;
        return opacity === 255 ? 'rgb(' + [r, g, b] + ')' : 'rgba(' + [r, g, b, opacity / 255] + ')';
    }
    function paint(data, computed, reason) {
        var f = data && data.fill;
        if (!f) stop(reason);
        if (f.type === 'noFill') return null;
        var uni = f.color, src = uni && uni.color;
        if (f.type !== 'solid' || !src || (uni.mods != null && !Array.isArray(uni.mods))) stop(reason);
        // Stored direct RGB is authoritative: the top-level cache of a slide background can still be black.
        // Calculated shape brushes/pens, on the other hand, have already applied scheme mapping and modifiers.
        var rgba = src.type === 'srgb' && !(uni.mods && uni.mods.length) ? src.rgba :
            computed && ['srgb', 'scheme', 'sys', 'prst'].indexOf(src.type) !== -1 ? uni.rgba : null;
        if (!rgba) stop(reason);
        return color(rgba.red, rgba.green, rgba.blue, data.transparent == null ? rgba.alpha : data.transparent, reason);
    }
    var dashes = {solid: [], dash: [4, 3], dashDot: [4, 3, 1, 3], dot: [1, 3], lgDash: [8, 3],
        lgDashDot: [8, 3, 1, 3], lgDashDotDot: [8, 3, 1, 3, 1, 3], sysDash: [3, 1],
        sysDashDot: [3, 1, 1, 1], sysDashDotDot: [3, 1, 1, 1, 1, 1], sysDot: [1, 1]};
    function width(line) {
        if (!line) return 0;
        var w = line.GetWidth();
        // GetWidth returns 0 for invisible pens, null for the SDK's one-point default.
        if (w === null) return 12700;
        if (!Number.isFinite(w) || w < 0) stop(effects);
        return w;
    }
    function stroke(layer, line, w) {
        if (!w) return;
        var p = JSON.parse(line.ToJSON()), dash = p.prstDash == null ? 'solid' : p.prstDash;
        if ((p.algn && p.algn !== 'ctr') || (p.cmpd && p.cmpd !== 'sng') ||
            (p.headEnd && p.headEnd.type !== 'none') || (p.tailEnd && p.tailEnd.type !== 'none') ||
            !Object.prototype.hasOwnProperty.call(dashes, dash) ||
            (p.cap && p.cap !== 'flat' && (layer.kind === 'line' || dash !== 'solid')) ||
            (p.lineJoin && p.lineJoin.type && ['miter', 'empty'].indexOf(p.lineJoin.type) === -1 && layer.kind === 'rect'))
            stop('Use ordinary centered strokes without arrowheads, compound lines or custom caps and joins.');
        layer.stroke = paint(p.fill, true, effects);
        if (layer.stroke) { layer.strokeWidth = w; layer.dash = dashes[dash]; }
    }
    function full(r) { return !r || (r.l === 0 && r.t === 0 && r.r === 100 && r.b === 100); }
    function picture(d, meta, layer, w) {
        var f = meta.blipFill, sp = meta.spPr, nv = meta.nvPicPr && meta.nvPicPr.nvPr;
        if (meta.type !== 'image' || !f || f.type !== 'blipFill' || !layer.w || !layer.h || w || d.GetPlaceholder() ||
            (sp.custGeom && sp.custGeom.preset !== 'rect') || (sp.fill && sp.fill.fill && sp.fill.fill.type !== 'noFill') ||
            (nv && (nv.audio || nv.video || nv.ph)) || !Array.isArray(f.blip) || f.blip.length ||
            !full(f.srcRect) || f.tile || (f.stretch && !full(f.stretch.fillRect)) ||
            (f.rotWithShape === false && layer.angle % 360 !== 0)) stop(plain);
        var uri = f.rasterImageId;
        if (typeof uri !== 'string' || uri.length > limit || !/^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]*={0,2}$/.test(uri)) stop(plain);
        imageBytes += uri.length;
        if (imageBytes > limit) stop('Use smaller pictures (8 MiB total encoded picture data).');
        layer.uri = uri;
    }
    function readDrawing(d) {
        var type = d.GetClassType(), b = frame(d), line = d.GetLine(), w = width(line);
        // A chart/group can paint outside its own frame; there is no safe public ink bound for it.
        if (type !== 'image' && type !== 'shape') stop('Use ungrouped rectangles, rounded rectangles, ellipses, straight lines and plain pictures.');
        // Check intersecting text locally before asking the SDK to serialize any drawing metadata.
        var near = touches(b, w * 8);
        var hasText = type === 'shape' && d.HasTextContent() &&
            d.GetTextRange().GetText({ParaSeparator: '', NewLineSeparator: ''}).length > 0;
        if (near && hasText) stop(privateText);
        var meta = metadata(d);
        if (!visible(meta)) return false;
        checkEffects(d, meta);
        if (hasText) {
            var body = meta.content && meta.content.bodyPr || meta.bodyPr;
            if (!body || body.vertOverflow !== 'clip' || body.horzOverflow !== 'clip') stop(privateText);
        }
        if (type === 'shape' && (!meta.spPr.custGeom || !meta.spPr.custGeom.preset)) stop('Use preset shapes rather than freeform artwork behind the glass.');
        if (!near) return false;
        if (d.GetPlaceholder()) stop('Move slide placeholders outside the glass backdrop.');
        var kind = type === 'image' ? type : d.GetGeometry().GetPreset();
        var linear = kind === 'line' || kind === 'lineInv' || kind === 'straightConnector1';
        if (!linear && ['image', 'rect', 'roundRect', 'ellipse'].indexOf(kind) === -1) stop('Use an ordinary rectangle, rounded rectangle, ellipse or straight connector in the backdrop.');
        var layer = {kind: linear ? 'line' : kind, x: b.x - pane.x, y: b.y - pane.y, w: b.w, h: b.h,
            angle: b.angle, flipH: b.flipH, flipV: kind === 'lineInv' ? !b.flipV : b.flipV,
            fill: null, stroke: null, strokeWidth: 0, dash: [], radius: 0};
        if (type === 'image') {
            picture(d, meta, layer, w);
        } else {
            if (meta.type !== 'shape' && !(linear && meta.type === 'connectShape')) stop(effects);
            if (!meta.spPr.custGeom || meta.spPr.custGeom.preset !== kind) stop(effects);
            if (!linear) {
                var fill = d.GetFill();
                if (fill) layer.fill = paint(JSON.parse(fill.ToJSON()), true, 'Use a solid fill or no fill on each backdrop shape.');
                else if (!meta.spPr.fill || !meta.spPr.fill.fill || meta.spPr.fill.fill.type !== 'noFill') stop(effects);
                layer.radius = radius(d, kind, b);
            }
            stroke(layer, line, w);
            if (!layer.fill && !layer.stroke) return false;
            if (!touches(b, layer.strokeWidth)) return false;
        }
        layers.push(layer);
        // Stop before reading concealed objects. For a covering PNG the compositor must still
        // verify that every contributing sample is opaque; it cannot assume all PNGs are opaque.
        return covers(b) && (type === 'image' || (kind === 'rect' && layer.fill && layer.fill.indexOf('rgb(') === 0));
    }
    function selectedSlideProps() {
        // The live editor's Slide properties are computed from the resolved background (including
        // layout/master/bgRef). Never serialize a slide, master, notes, or its drawing tree for this.
        if (typeof Asc === 'undefined' || !Asc.editor || typeof Asc.editor.getSelectedElements !== 'function' ||
            !Asc.c_oAscTypeSelectElement || !Asc.c_oAscFill) return null;
        var slides = selection.GetSlides(), index = slide.GetSlideIndex();
        if (slides.length !== 1 || index < 0 || slides[0].GetSlideIndex() !== index || Asc.editor.getCurrentPage() !== index) return null;
        var items = Asc.editor.getSelectedElements(true);
        for (var i = 0; i < items.length; i++) if (items[i].get_ObjectType() === Asc.c_oAscTypeSelectElement.Slide)
            return items[i].get_ObjectValue();
        return null;
    }
    function slideBase() {
        var props = null;
        try { props = selectedSlideProps(); } catch (_) { /* Headless Builder has no live property panel. */ }
        if (!props || props.get_ShowMasterSp() !== false) {
            var layout = slide.GetLayout(), master = layout && layout.GetMaster();
            if (!master) stop(background);
            [layout, master].forEach(function (owner) {
                // Inherited placeholders are not painted; their slide-level instances are in the stack.
                owner.GetAllDrawings().forEach(function (d) {
                    if (d.GetPlaceholder()) return;
                    if (d.GetClassType() !== 'shape' && d.GetClassType() !== 'image') stop(background);
                    var meta = metadata(d);
                    if (!visible(meta)) return;
                    checkEffects(d, meta);
                    if (touches(frame(d), width(d.GetLine()) * 8) || (d.HasTextContent() && d.GetTextRange().GetText().trim()))
                        stop('Place an opaque rectangle behind the artwork to separate it from layout or master graphics.');
                });
            });
        }
        var fill = slide.GetBackground();
        if (fill) {
            if (fill.GetType() !== 'solid') stop(background);
            var json = JSON.parse(fill.ToJSON()), uni = json.fill && json.fill.color;
            if (uni && uni.color && uni.color.type === 'srgb' && !(uni.mods && uni.mods.length)) base = paint(json, false, background);
        }
        if (!base && props) {
            var bg = props.get_background();
            if (bg && bg.get_type() === Asc.c_oAscFill.FILL_TYPE_SOLID) {
                var ink = bg.get_fill().get_color(), opacity = bg.get_transparent();
                base = color(ink.get_r(), ink.get_g(), ink.get_b(), opacity == null ? ink.get_a() : opacity, background);
            }
        }
        // GetBackground() returns null for BOTH inheritance and an overriding bgRef. Without a
        // resolved property panel, falling through to layout/master.GetBackground() would be wrong.
        if (!base || base.indexOf('rgb(') !== 0) stop(background);
    }
    try {
        selection = Api.GetSelection();
        var follow = typeof Asc !== 'undefined' && Asc.scope && Asc.scope.glassFollowId;
        var shape;
        if (follow != null) {
            var current = Api.GetPresentation().GetCurrentSlide();
            var objects = current ? current.GetAllDrawings() : [];
            for (var k = 0; k < objects.length; k++)
                if (objects[k].GetInternalId() === follow) { shape = objects[k]; break; }
            if (!shape) stop(pick);
        } else {
            var selected = selection.GetType() === 'shapes' ? selection.GetShapes() : [];
            if (selected.length !== 1) stop(pick);
            shape = selected[0];
        }
        if (shape.GetClassType() !== 'shape' || shape.GetPlaceholder()) stop(pick);
        slide = shape.GetParentSlide();
        var geo = shape.GetGeometry(), preset = geo && geo.GetPreset();
        if (!slide || !slide.GetVisible() || (preset !== 'rect' && preset !== 'roundRect')) stop(pick);
        // GetTimeLine() creates timing on empty slides. Inspect the presence flag only; don't mutate the slide.
        if (slide.Slide && slide.Slide.timing && slide.GetTimeLine().GetAllEffects().length)
            stop('Use static, non-animated artwork for a glass backdrop.');
        pane = frame(shape);
        if (!pane.w || !pane.h || pane.angle % 360 || pane.flipH || pane.flipV) stop('Remove the pane rotation and flips and give it a nonzero size.');
        var sw = slide.GetWidth(), sh = slide.GetHeight();
        if (!Number.isFinite(sw) || !Number.isFinite(sh) || pane.x < 0 || pane.y < 0 ||
            pane.x + pane.w > sw || pane.y + pane.h > sh) stop('Keep the entire glass pane inside the slide.');
        var target = metadata(shape);
        if (!visible(target) || !target.spPr || !target.spPr.xfrm) stop(pick);
        checkEffects(shape, target);
        var id = shape.GetInternalId(), stack = slide.GetAllDrawings(), index = -1;
        if (id == null || id === '') stop(pick);
        for (var i = 0; i < stack.length; i++) if (stack[i].GetInternalId() === id) { index = i; break; }
        if (index < 0) stop(pick);
        var r = radius(shape, preset, pane), covered = false;
        // Objects above the pane remain native foreground objects, not part of its optical fill.
        for (var j = index - 1; j >= 0; j--) {
            if (readDrawing(stack[j])) { covered = true; break; }
        }
        if (!covered) slideBase();
        return JSON.stringify({id: id, rx: r / pane.w, ry: r / pane.h, width: pane.w, height: pane.h,
            base: base, layers: layers.reverse()});
    } catch (_) { return JSON.stringify({error: message}); }
}

// Inspect only picture-filled shapes, never pictures or groups. Do not fetch external URLs.
function glassFillCandidates() {
    var selection = Api.GetSelection(), candidates = [], shapes = [];
    if (Asc.scope.glassTarget === 'layouts') {
        var deck = Api.GetPresentation();
        var scheme = Asc.scope.glassFinish === 'clear' ? 'Clear glass' : 'Neutral silver';
        for (var m = 0; m < deck.GetMastersCount(); m++) {
            var master = deck.GetMaster(m), theme = master.GetTheme();
            if (!theme || theme.GetColorScheme().GetSchemeName() !== scheme ||
                theme.GetFontScheme().GetSchemeName() !== 'Glass Sans') continue;
            var layouts = master.GetAllLayouts();
            for (var l = 0; l < layouts.length; l++) shapes = shapes.concat(layouts[l].GetAllShapes());
        }
    } else if (selection.GetType() === 'shapes') {
        shapes = selection.GetShapes();
    }
    for (var i = 0; i < shapes.length; i++) {
        var s = shapes[i];
        if (s.GetClassType() !== 'shape') continue;
        var fill = s.GetFill();
        if (!fill || fill.GetType() !== 'blip') continue;
        var uri = JSON.parse(fill.ToJSON()).fill.rasterImageId;
        if (typeof uri === 'string' && uri.indexOf('data:image/png;base64,') === 0)
            candidates.push([s.GetInternalId(), uri]);
    }
    return JSON.stringify(candidates);
}

/* This function is serialized by ONLYOFFICE. Keep its helpers inside it. */
function styleGlassSelection() {
    var selection = Api.GetSelection();
    if (selection.GetType() !== 'shapes') return 'Select a shape by its border, then try again.';
    var shapes = selection.GetShapes();
    if (Asc.scope.glassRefractId != null && (shapes.length !== 1 ||
        shapes[0].GetInternalId() !== Asc.scope.glassRefractId)) return 'Selection changed. Reapply the refraction.';
    var transmission = Asc.scope.glassTransparency / 100;
    var count = 0;
    function stop(gray, position) {
        return Api.CreateGradientStop(Api.RGB(gray, gray, gray), position);
    }
    for (var i = 0; i < shapes.length; i++) {
        var shape = shapes[i];
        if (shape.GetClassType() !== 'shape' || !shape.GetParentSlide()) continue;
        var geometry = shape.GetGeometry();
        var preset = geometry && geometry.GetPreset();
        if (!preset || /^(line(Inv)?|arc|(?:straight|bent|curved)Connector\d+|(?:brace|bracket)Pair|(?:left|right)(?:Brace|Bracket))$/.test(preset)) continue;
        var fill = shape.GetFill();
        if (fill && (fill.GetType() === 'pattern' || (fill.GetType() === 'blip' &&
            Asc.scope.glassBlockIds.indexOf(shape.GetInternalId()) === -1))) continue;
        var line = shape.GetLine();
        var dash = (line && line.GetDashType()) || 'solid';
        var block = preset === 'rect' || preset === 'roundRect';
        var clear = Asc.scope.glassFinish === 'clear';
        var surface = block || clear ? Api.CreateBlipFill(Asc.scope.glassTexture, 'stretch') :
            Api.CreateLinearGradientFill([
                stop(255, 0), stop(249, 7000), stop(235, 43000), stop(220, 89000), stop(248, 100000)
            ], 90 * 60000);
        if (!block && !clear) surface.SetTransparent(transmission);
        shape.SetFill(surface);
        var edge = block ? 128 : 96;
        var outline = Api.CreateSolidFill(Api.RGB(edge, edge, edge));
        outline.SetTransparent(.72 * transmission);
        shape.SetLine(Api.CreateStroke(block ? 8500 : 12700, outline, dash));
        // A transparent pane may sit on a dark photograph. Retain the author's ink.
        if (!clear && transmission < .5 && shape.HasTextContent()) shape.GetTextRange().SetColor(Api.RGB(36, 36, 36));
        count++;
    }
    return count ? 'Styled ' + count + (count === 1 ? ' shape.' : ' shapes.') : 'Select a filled shape, not a picture, group or connector.';
}

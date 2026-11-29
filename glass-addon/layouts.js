// callCommand serializes this function. All helpers and artwork must stay inside it.
function installGlassLayouts() {
    "use strict";
    var stage = "reading the presentation";
    try {
        var deck = Api.GetPresentation();
        if (!deck) return "Open a presentation to install Glass Design layouts.";
        var width = deck.GetWidth(), height = deck.GetHeight();
        if (!(width > 0 && height > 0)) return "The presentation has no usable slide size.";
        var names = ["System Architecture", "Technology Comparison", "Field Results"];
        var clear = Asc.scope.glassFinish === "clear";
        if (clear) names = names.map(function (name) { return name + " - Clear"; });
        var master = null, masterCount = deck.GetMastersCount();
        var colorName = clear ? "Clear glass" : "Neutral silver", fontName = "Glass Sans";
        // These scheme names also identify the original Glass Design presentation template.
        for (var m = 0; m < masterCount; m++) {
            var candidate = deck.GetMaster(m), theme = candidate.GetTheme();
            var colors = theme && theme.GetColorScheme(), fonts = theme && theme.GetFontScheme();
            if (colors && fonts && colors.GetSchemeName() === colorName && fonts.GetSchemeName() === fontName) {
                master = candidate;
                break;
            }
        }
        var isNew = !master, present = [], refreshed = 0;

        // Center the original 960 × 540 pt design without stretching its text or its 4:3 photo slot.
        var unit = Math.min(width / 960, height / 540);
        var left = (width - 960 * unit) / 2, top = (height - 540 * unit) / 2;
        function emu(value) { return Math.round(value * unit); }
        function gray(n) { return Api.RGB(n, n, n); }
        function solid(n) { return Api.CreateSolidFill(gray(n)); }
        function stop(n, pos) { return Api.CreateGradientStop(gray(n), pos); }
        function edge(widthPt, n) { return Api.CreateStroke(emu(widthPt), solid(n)); }
        function ensure(value, message) { if (!value) throw new Error(message); return value; }
        var empty = Api.CreateNoFill(), noLine = Api.CreateStroke(0, empty);
        function paintBlock(s) {
            s.SetFill(Api.CreateBlipFill(Asc.scope.glassTexture, "stretch"));
            var outline = solid(128);
            outline.SetTransparent(.72 * Asc.scope.glassTransparency / 100);
            s.SetLine(Api.CreateStroke(emu(.67), outline));
        }
        if (master) {
            // Upgrade only our named v1 blocks with their original fill. Do not reset
            // customized layouts, post-install edits, or any slide-level overrides.
            var blockNames = [["First component", "Network or interface", "Second component"],
                              ["Technology 1", "Technology 2", "Technology 3"], []];
            var v1Fill = Api.CreateLinearGradientFill([stop(255, 0), stop(251, 2600), stop(239, 9000),
                stop(226, 62000), stop(215, 92500), stop(250, 98700), stop(242, 100000)], 5400000);
            function signature(fill) {
                if (!fill || fill.GetType() !== "gradient") return "";
                var grad = JSON.parse(fill.ToJSON()).fill;
                // Ignore cached display RGB: it is black until the SDK resolves the fill.
                return JSON.stringify([grad.lin && grad.lin.ang, grad.gsLst.map(function (g) {
                    return [g.pos, g.color.color, g.color.mods];
                })]);
            }
            var oldSignature = signature(v1Fill);
            for (var l = 0; l < master.GetLayoutsCount(); l++) {
                var layout = master.GetLayout(l), which = names.indexOf(layout.GetName());
                if (which < 0) continue;
                present[which] = true;
                var shapes = layout.GetAllShapes();
                for (var j = 0; j < shapes.length; j++) {
                    var s = shapes[j];
                    if (blockNames[which].indexOf(s.GetName()) < 0) continue;
                    if (s.GetGeometry().GetPreset() !== "roundRect") continue;
                    if ((Asc.scope.glassBlockIds || []).indexOf(s.GetInternalId()) !== -1) {
                        paintBlock(s);
                        refreshed++;
                    } else if (oldSignature && signature(s.GetFill()) === oldSignature) {
                        // Keep any custom outline/dash on a pre-existing block.
                        s.SetFill(Api.CreateBlipFill(Asc.scope.glassTexture, "stretch"));
                        refreshed++;
                    }
                }
            }
            if (present[0] && present[1] && present[2]) return refreshed
                ? "Updated the finish on " + refreshed + " layout blocks."
                : "All three Glass Design layouts are already installed.";
        }
        var panel = Api.CreateLinearGradientFill([stop(240, 0), stop(233, 100000)], 5400000);
        var rim = edge(0.8, 96), ruleFill = solid(194);
        var ink = JSON.parse(solid(36).ToJSON()), muted = JSON.parse(solid(80).ToJSON());
        var target, index;
        function shape(x, y, w, h, preset, fill, line) {
            var s = Api.CreateShape(preset, emu(w), emu(h), fill, line);
            s.SetPosition(Math.round(left + x * unit), Math.round(top + y * unit));
            return s;
        }
        function add(s, name) {
            ensure(target.AddObject(s), "Could not add " + name + ".");
            // Set names only after attachment so the SDK resolves them on the new layout/master.
            ensure(s.SetName(name), "Could not name " + name + ".");
        }
        function placeholder(s, kind) {
            var p = Api.CreatePlaceholder(kind);
            ensure(p.SetIndex(++index) && s.SetPlaceholder(p), "Could not create a " + kind + " placeholder.");
        }
        // Native list-level styles survive new-slide insertion, which clears the prompt's runs.
        // The SDK exposes hasCustomPrompt and lstStyle through shape ToJSON/FromJSON,
        // but not through ApiPlaceholder setters. Only serialize our own new shape.
        function text(name, x, y, w, h, pt, opt) {
            opt = opt || {};
            var s = shape(x, y, w, h, opt.silver ? "roundRect" : "rect", empty, noLine);
            s.SetPaddings(0, 0, 0, 0);
            s.SetVerticalTextAlign(opt.top ? "top" : "center");
            s.GetContent().GetElement(0).AddText(name);
            if (!opt.label) placeholder(s, opt.kind || "body");
            var data = JSON.parse(s.ToJSON());
            if (!opt.label) data.nvSpPr.nvPr.ph.hasCustomPrompt = true;
            var run = {sz: Math.round(pt * unit / 12700 * 100), b: !!opt.bold, latin: "Arial",
                ea: "NanumBarunGothic", cs: "Arial", uniFill: opt.muted ? muted : ink, lang: "en-US"};
            var level = {algn: opt.center ? "ctr" : "l", marL: 0, indent: 0, bullet: {bulletType: {type: "none"}},
                spcBef: {spcPts: 0}, spcAft: {spcPts: 0}, defRPr: run};
            data.content.lstStyle = [level];
            var para = data.content.content.content[0];
            para.pPr = level;
            para.rPr = run;
            for (var r = 0; r < para.content.length; r++) para.content[r].rPr = run;
            var styled = Api.FromJSON(JSON.stringify(data));
            if (opt.silver) paintBlock(styled);
            add(styled, opt.label ? "Layout name" : name);
        }
        function rule(name, x, y, w) { add(shape(x, y, w, 0.8, "rect", ruleFill, noLine), name); }
        var bold = {bold: true}, subdued = {muted: true}, body = {top: true};
        var button = {bold: true, center: true, silver: true};
        var title = {kind: "title", bold: true};
        function header(name) {
            text(name.toUpperCase(), 48, 24, 864, 17, 11, {label: true, bold: true, muted: true});
            text("Slide title", 48, 46, 864, 49, 32, title);
            text("One-sentence introduction", 48, 97, 864, 36, 17, subdued);
        }
        function architecture() {
            add(shape(48, 153, 864, 170, "roundRect", panel, edge(0.8, 183)), "System boundary");
            text("System name", 70, 167, 820, 27, 17, bold);
            var parts = ["First component", "Network or interface", "Second component"];
            var roles = ["First component role", "Interface role", "Second component role"];
            for (var i = 0; i < parts.length; i++) {
                text(parts[i], 76 + 300 * i, 212, 208, 65, 20, button);
                text(roles[i], 61 + 300 * i, 280, 238, 28, 15, {center: true, muted: true});
            }
            text("Task label", 48, 354, 864, 23, 17, bold);
            text("System task or takeaway", 48, 388, 864, 69, 22, body);
        }
        function comparison() {
            for (var i = 0; i < 3; i++) {
                var x = 48 + i * 296, n = " " + (i + 1);
                text("Technology" + n, x, 153, 272, 48, 20, button);
                text("Decision" + n, x, 222, 272, 33, 20, bold);
                text("Approach" + n, x, 270, 264, 92, 17, body);
                rule("Result divider" + n, x, 368, 272);
                text("Outcome" + n, x, 388, 264, 87, 17, body);
            }
        }
        function field() {
            var photo = shape(48, 147, 436, 327, "rect", solid(234), rim);
            placeholder(photo, "picture");
            add(photo, "Field photograph");
            text("Observation label", 520, 154, 392, 25, 17, bold);
            text("Field observation", 520, 194, 388, 116, 21, body);
            rule("Observation separator", 520, 329, 392);
            text("Site and date label", 520, 353, 392, 25, 17, bold);
            text("Location and dates", 520, 392, 388, 76, 20, body);
        }
        if (isNew) {
            stage = "creating the Glass Design master";
            master = ensure(Api.CreateMaster(), "The presentation has no usable theme.");
            var palette = Api.CreateThemeColorScheme([187, 136, 221, 102, 170, 119, 36, 80, 90, 66, 255, 245].map(gray), colorName);
            var face = Api.CreateThemeFontScheme("Arial", "NanumBarunGothic", "Arial", "Arial", "NanumBarunGothic", "Arial", fontName);
            ensure(Api.CreateTheme(clear ? "Glass Design - Clear" : "Glass Design", master, palette, master.GetTheme().GetFormatScheme(), face), "Could not create the Glass Design theme.");
            ensure(master.SetBackground(solid(245)), "Could not set the master background.");
            target = master;
            index = 0;
            text("Slide title", 48, 46, 864, 49, 32, title);
            text("Body text", 48, 148, 864, 325, 18, body);
        }
        var recipes = [architecture, comparison, field], additions = [];
        for (var k = 0; k < names.length; k++) {
            if (present[k]) continue;
            stage = "creating " + names[k];
            target = Api.CreateLayout();
            index = 0;
            ensure(target.SetName(names[k]), "Could not name the layout.");
            header(names[k]);
            recipes[k]();
            rule("Source separator", 48, 491, 864);
            text("Source or credit", 48, 498, 864, 23, 11, subdued);
            additions.push(target);
        }
        stage = "registering the layouts";
        for (var a = 0; a < additions.length; a++) {
            ensure(master.AddLayout(master.GetLayoutsCount(), additions[a]), "Could not attach a layout.");
        }
        if (isNew) ensure(deck.AddMaster(masterCount, master), "Could not add the Glass Design master.");
        return "Installed " + additions.length + " Glass Design layout" + (additions.length === 1 ? "" : "s") + ". Existing slides were not changed.";
    } catch (error) {
        return "Glass Design stopped while " + stage + ": " + (error.message || String(error));
    }
}

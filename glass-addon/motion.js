// Serialized by ONLYOFFICE. Probes read geometry, not slide text or image bytes.
function glassMotionState() {
    var scope = Asc.scope, slide = Api.GetPresentation().GetCurrentSlide();
    if (!slide) return JSON.stringify({ids: []});
    var drawings = slide.GetAllDrawings(), wanted = scope.glassMotionIds, ids = [], rows = [], target;
    var last = -1;
    for (var i = drawings.length - 1; i >= 0; i--) {
        var id = drawings[i].GetInternalId();
        if (wanted.indexOf(id) < 0) continue;
        if (last < 0) last = i;
        ids.push(id);
        if (id === scope.glassMotionId) target = drawings[i];
    }
    for (var j = 0; j <= last; j++) {
        var d = drawings[j];
        rows.push([d.GetInternalId(), d.GetPosX(), d.GetPosY(), d.GetWidth(), d.GetHeight(),
            d.GetRotation(), d.GetFlipH(), d.GetFlipV()]);
    }
    var state = {ids: ids, stamp: JSON.stringify(rows)};
    if (scope.glassMotionOp === 'probe' || !target) return JSON.stringify(state);
    if (scope.glassMotionOp === 'update' && state.stamp !== scope.glassMotionStamp)
        return JSON.stringify({retry: true});
    function image() {
        var fill = target.GetFill();
        return fill && fill.GetType() === 'blip' && JSON.parse(fill.ToJSON()).fill.rasterImageId;
    }
    function token(uri) {
        if (typeof uri !== 'string' || uri.indexOf('data:image/png;base64,') !== 0) return null;
        var hash = 2166136261;
        for (var n = 0; n < uri.length; n++) hash = Math.imul(hash ^ uri.charCodeAt(n), 16777619);
        return uri.length + ':' + (hash >>> 0);
    }
    var before = image();
    state.token = token(before);
    if (scope.glassMotionOp === 'update') {
        // Undo, manual restyling and replacing a fill take precedence over automatic refresh.
        if (!state.token || state.token !== scope.glassMotionToken) return JSON.stringify({detached: true});
        if (before !== scope.glassTexture) {
            target.SetFill(Api.CreateBlipFill(scope.glassTexture, 'stretch'));
            state.token = token(image());
        }
    }
    return JSON.stringify(state);
}

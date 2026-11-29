// Bake only the light field. The host shape supplies the silhouette, text and connectors.
// A texture survives PDF export, unlike a gradient stroke (flattened by Desktop Editors 10).
function glassPercent(finish, percent) {
    if (percent == null || !Number.isFinite(Number(percent))) return finish === 'clear' ? 85 : 0;
    return Math.max(0, Math.min(100, 5 * Math.round(Number(percent) / 5)));
}

function paintGlass(ctx, finish, percent) {
    const { width: w, height: h } = ctx.canvas;
    const clear = finish === 'clear';
    const body = 1 - glassPercent(finish, percent) / 100;
    const image = ctx.createImageData(w, h), rgba = image.data;
    const wall = new Float64Array(w);
    const wallGray = clear ? 60 : 72;

    // Smooth, single-lobed reflections: no abrupt stop changes or nested rings.
    // Each layer is neutral, and both rim opacities decrease as the body clears.
    for (let x = 0; x < w; x++) {
        const u = (Math.min(x, w - 1 - x) + .5) / w / (clear ? .018 : .026);
        wall[x] = (clear ? .095 + .27 * body : .14 + .31 * body) * Math.exp(-u * u);
    }
    for (let y = 0, i = 0; y < h; y++) {
        const v = (y + .5) / h, bow = v * v * (3 - 2 * v);
        const faceGray = clear ? 246 - 15 * bow : 241 - 31 * bow;
        const top = v / (clear ? .035 : .052), bottom = (1 - v) / (clear ? .045 : .072);
        const light = (clear ? .22 + .67 * body : .14 + .77 * body) *
            (Math.exp(-top * top) + .94 * Math.exp(-bottom * bottom));
        const faceAlpha = light + (1 - light) * body;
        const facePremul = 255 * light + faceGray * body * (1 - light);
        for (let x = 0; x < w; x++, i += 4) {
            const side = wall[x], alpha = side + (1 - side) * faceAlpha;
            const gray = alpha ? (side * wallGray + (1 - side) * facePremul) / alpha : 0;
            rgba[i] = rgba[i + 1] = rgba[i + 2] = gray;
            rgba[i + 3] = alpha * 255;
        }
    }
    ctx.putImageData(image, 0, 0);
}

function createGlassTexture(finish, transparency, width = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round(width * 3 / 8);
    paintGlass(canvas.getContext('2d'), finish, transparency);
    return canvas.toDataURL('image/png');
}

// Reconstruct 1.1 silver and 1.2 silver/clear only for small reference samples.
function paintLegacyGlass(ctx, clear) {
    const { width: w, height: h } = ctx.canvas;
    const face = ctx.createLinearGradient(0, 0, 0, h);
    if (clear) {
        // Most of the pane is unpainted. Keep bright narrow rims and an inner return,
        // rather than reducing the opacity of the entire opaque silver bitmap.
        for (const [at, gray, alpha] of [[0, 188, .38], [.013, 255, .94], [.032, 255, .62],
            [.057, 76, .13], [.083, 255, .27], [.22, 255, .13], [.46, 255, .055],
            [.72, 255, .05], [.87, 60, .07], [.936, 255, .12], [.972, 255, .78],
            [.986, 255, .94], [1, 172, .35]]) {
            face.addColorStop(at, `rgba(${gray},${gray},${gray},${alpha})`);
        }
    } else {
        for (const [at, gray] of [[0, 241], [.013, 255], [.032, 252], [.065, 241],
            [.16, 242], [.38, 231], [.66, 218], [.84, 210], [.925, 217],
            [.963, 239], [.982, 255], [1, 242]]) {
            face.addColorStop(at, `rgb(${gray},${gray},${gray})`);
        }
    }
    ctx.fillStyle = face;
    ctx.fillRect(0, 0, w, h);
    if (clear) {
        const reflection = ctx.createLinearGradient(0, 0, w * .72, h * .64);
        for (const [at, alpha] of [[0, 0], [.27, 0], [.35, .13], [.43, .07], [.45, 0], [1, 0]]) {
            reflection.addColorStop(at, `rgba(255,255,255,${alpha})`);
        }
        ctx.fillStyle = reflection;
        ctx.fillRect(0, 0, w, h);
    }

    // Side walls absorb light, with a small return just inside each edge.
    // The narrow stops are symmetric; there is no painted outline or corner radius.
    const side = ctx.createLinearGradient(0, 0, w, 0);
    const wall = [[0, .58], [.004, .48], [.011, .33], [.019, .17],
        [.025, .05], [.032, .09], [.047, .035], [.09, 0]];
    for (const [at, opacity] of wall) {
        const shade = `rgba(42,42,42,${clear ? opacity * .7 : opacity})`;
        side.addColorStop(at, shade);
        side.addColorStop(1 - at, shade);
    }
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);
}

// The editor may resample and re-encode fills on save. A deterministic 4×4
// supersample (nearest source texels) avoids browser-dependent downscale kernels
// bleeding content from the optional refracted band into the material signature.
const glassSigWidth = 64, glassSigHeight = 24, glassSigScale = 4;
const glassRefs = new Map();

function glassSampleContext() {
    const canvas = document.createElement('canvas');
    canvas.width = glassSigWidth * glassSigScale;
    canvas.height = glassSigHeight * glassSigScale;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    return ctx;
}

function glassSignature(ctx) {
    const { width, height } = ctx.canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    const values = new Uint8ClampedArray(glassSigWidth * glassSigHeight * 4);
    const area = glassSigScale * glassSigScale;
    for (let y = 0, out = 0; y < height; y += glassSigScale) {
        for (let x = 0; x < width; x += glassSigScale, out += 4) {
            let r = 0, g = 0, b = 0, a = 0;
            for (let dy = 0; dy < glassSigScale; dy++) {
                let i = 4 * ((y + dy) * width + x);
                for (let dx = 0; dx < glassSigScale; dx++, i += 4) {
                    const alpha = data[i + 3];
                    r += data[i] * alpha; g += data[i + 1] * alpha; b += data[i + 2] * alpha;
                    a += alpha;
                }
            }
            values[out] = r / (255 * area); values[out + 1] = g / (255 * area);
            values[out + 2] = b / (255 * area); values[out + 3] = a / area;
        }
    }
    return values;
}

function glassReference(finish, percent) {
    const key = finish + ':' + percent;
    if (!glassRefs.has(key)) {
        const ctx = glassSampleContext();
        if (percent === 'legacy') paintLegacyGlass(ctx, finish === 'clear');
        else paintGlass(ctx, finish, percent);
        glassRefs.set(key, glassSignature(ctx));
    }
    return glassRefs.get(key);
}

// Keep cells wholly outside [0.065,0.145] in normalized nearest-edge distance,
// with two supersample rows of headroom on both sides for SDK interpolation.
// This retains the first top/bottom rows, lateral walls and unwarped face.
const glassStableCells = new Uint8Array(glassSigWidth * glassSigHeight);
for (let y = 0; y < glassSigHeight; y++) {
    const dy = Math.min(y, glassSigHeight - 1 - y);
    for (let x = 0; x < glassSigWidth; x++) {
        const dx = Math.min(x, glassSigWidth - 1 - x);
        const min = Math.min(dx / glassSigWidth, dy / glassSigHeight);
        const max = Math.min((dx + 1) / glassSigWidth, (dy + 1) / glassSigHeight);
        const margin = 2 / (glassSigHeight * glassSigScale);
        glassStableCells[y * glassSigWidth + x] = max < .065 - margin || min > .145 + margin;
    }
}

function glassError(data, reference, stableOnly) {
    let total = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (stableOnly && !glassStableCells[i / 4]) continue;
        for (let c = 0; c < 4; c++) {
            const error = Math.abs(data[i + c] - reference[i + c]);
            if (error > 16) return Infinity;
            total += error;
        }
        count += 4;
    }
    return total <= 2 * count ? total / count : Infinity;
}

async function glassCandidate(uri) {
    if (typeof uri !== 'string' || !uri.startsWith('data:image/png;base64,')) return null;
    const image = new Image();
    image.src = uri;
    try { await image.decode(); } catch (_) { return null; }
    if (Math.abs(image.naturalWidth / image.naturalHeight - 8 / 3) > .02) return null;
    const ctx = glassSampleContext();
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
    return glassSignature(ctx);
}

// The exact center opacity determines the nearest 5% setting for new textures.
// Compare both finishes there; older releases had only two fixed profiles.
// No media name, picker state, network access or full-size reference is needed.
async function identifyGlassFills(candidates, texture, exclude) {
    function eligible(data) {
        if (!data) return false;
        const center = 4 * ((glassSigHeight / 2) * glassSigWidth + glassSigWidth / 2) + 3;
        const percent = glassPercent('silver', (1 - data[center] / 255) * 100);
        let best = Infinity, matchedFinish;
        for (const finish of ['silver', 'clear']) {
            const error = glassError(data, glassReference(finish, percent), true);
            if (error < best) { best = error; matchedFinish = finish; }
        }
        if (matchedFinish) {
            if (!exclude || matchedFinish !== exclude.finish ||
                percent !== glassPercent(exclude.finish, exclude.transparency)) return true;
            // Skip a layout update only for a matching *unwarped* target. A
            // matching rim/center alone does not establish that the band is clean.
            return !Number.isFinite(glassError(data, glassReference(matchedFinish, percent), false));
        }
        return ['silver', 'clear'].some(finish =>
            Number.isFinite(glassError(data, glassReference(finish, 'legacy'), true)));
    }
    const seen = new Map(), ids = [];
    for (const [id, uri] of candidates) {
        if (!seen.has(uri)) {
            seen.set(uri, eligible(await glassCandidate(uri)));
        }
        if (seen.get(uri)) ids.push(id);
    }
    return ids;
}

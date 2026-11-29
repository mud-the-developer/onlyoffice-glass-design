// Accept embedded raster bytes only. Never resolve a document URL, file path or SVG.
function requireGlassRaster(uri) {
    if (typeof uri !== 'string' || uri.length > 8 * 1024 * 1024 ||
        !/^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]*={0,2}$/.test(uri))
        throw new Error('Use an embedded PNG or JPEG no larger than 8 MiB encoded.');
}

async function decodeGlassRaster(uri) {
    requireGlassRaster(uri);
    const image = new Image();
    image.src = uri;
    try { await image.decode(); } catch (_) { throw new Error('The picture could not be decoded. Reinsert it as a PNG or JPEG.'); }
    return image;
}

async function paintGlassScene(ctx, scene, pixelWidth, pixelHeight) {
    const invalid = 'The underlying drawing has unsupported geometry or paint.';
    function paint(key, value) {
        // Canvas silently retains the previous style for an invalid color. Use a
        // second sentinel only if the requested color could equal the first.
        if (typeof value !== 'string') throw new Error(invalid);
        ctx[key] = '#010203';
        ctx[key] = value;
        if (ctx[key] === '#010203') {
            ctx[key] = '#040506';
            ctx[key] = value;
            if (ctx[key] !== '#010203') throw new Error(invalid);
        }
    }

    // Keep rotations, corner radii, pen widths and dash lengths in slide units.
    // The outer transform alone maps the pane to the material's pixel aspect ratio.
    ctx.save();
    ctx.scale(pixelWidth / scene.width, pixelHeight / scene.height);
    if (scene.base !== null) {
        paint('fillStyle', scene.base);
        ctx.fillRect(0, 0, scene.width, scene.height);
    }
    for (const layer of scene.layers) {
        const {kind, x, y, w, h, angle, flipH, flipV} = layer;
        if (![x, y, w, h, angle].every(Number.isFinite) || w < 0 || h < 0 ||
            (kind !== 'line' && (!w || !h)) || typeof flipH !== 'boolean' || typeof flipV !== 'boolean')
            throw new Error(invalid);
        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate(angle * Math.PI / 180);
        ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
        ctx.translate(-w / 2, -h / 2);
        if (kind === 'image') {
            // Decode in painter's order; there is no need to retain every bitmap.
            ctx.drawImage(await decodeGlassRaster(layer.uri), 0, 0, w, h);
        } else {
            ctx.beginPath();
            switch (kind) {
            case 'rect':
                ctx.rect(0, 0, w, h);
                break;
            case 'roundRect': {
                const r = layer.radius;
                if (!Number.isFinite(r) || r < 0 || r > Math.min(w, h) / 2) throw new Error(invalid);
                ctx.moveTo(0, r);
                ctx.arcTo(0, 0, r, 0, r);
                ctx.lineTo(w - r, 0);
                ctx.arcTo(w, 0, w, r, r);
                ctx.lineTo(w, h - r);
                ctx.arcTo(w, h, w - r, h, r);
                ctx.lineTo(r, h);
                ctx.arcTo(0, h, 0, h - r, r);
                ctx.closePath();
                break;
            }
            case 'ellipse':
                ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, Math.PI, 3 * Math.PI);
                ctx.closePath();
                break;
            case 'line':
                ctx.moveTo(0, 0);
                ctx.lineTo(w, h);
                break;
            default:
                throw new Error(invalid);
            }
            if (kind !== 'line' && layer.fill != null) {
                paint('fillStyle', layer.fill);
                ctx.fill();
            }
            if (layer.stroke != null) {
                const pen = layer.strokeWidth, dash = layer.dash;
                if (!Number.isFinite(pen) || pen <= 0 || !Array.isArray(dash) ||
                    !dash.every(n => typeof n === 'number' && n >= 0 && Number.isFinite(n * pen)))
                    throw new Error(invalid);
                paint('strokeStyle', layer.stroke);
                ctx.lineWidth = pen;
                ctx.setLineDash(dash.map(n => n * pen));
                ctx.stroke();
            }
        }
        ctx.restore();
    }
    ctx.restore();
}

// Static material: reapply after moving/resizing the pane or changing its backdrop.
async function refractGlassTexture(backdrop, materialUri, transparency) {
    const level = transparency / 100;
    if (!Number.isFinite(level) || level < 0 || level > 1) throw new Error('Transparency must be between 0 and 100%.');
    if (level === 0) {
        requireGlassRaster(materialUri);
        return materialUri;
    }
    if (!backdrop || ![backdrop.width, backdrop.height].every(n => Number.isFinite(n) && n > 0) ||
        ![backdrop.rx, backdrop.ry].every(n => Number.isFinite(n) && n >= 0 && n <= .5) || !Array.isArray(backdrop.layers))
        throw new Error('The pane has an invalid backdrop or outline.');
    const material = await decodeGlassRaster(materialUri);
    const canvas = document.createElement('canvas'), w = canvas.width = material.naturalWidth, h = canvas.height = material.naturalHeight;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(material, 0, 0);
    const result = ctx.getImageData(0, 0, w, h), out = result.data;
    ctx.clearRect(0, 0, w, h);
    await paintGlassScene(ctx, backdrop, w, h);
    const src = ctx.getImageData(0, 0, w, h).data;
    const {rx, ry} = backdrop;
    function correctionAlpha(delta, base) {
        return delta > 0 ? delta / (255 - base) : delta < 0 ? -delta / base : 0;
    }
    for (let y = 0; y < h; y++) {
        const v = (y + .5) / h, ey = Math.min(v, 1 - v);
        for (let x = 0; x < w; x++) {
            const u = (x + .5) / w, ex = Math.min(u, 1 - u), edge = Math.min(ex, ey);
            if (edge <= .065 || edge >= .145) continue;
            if (ex < rx && ey < ry && (1 - ex / rx) ** 2 + (1 - ey / ry) ** 2 >= 1) continue;
            const at = 4 * (y * w + x), face = out[at + 3] / 255;
            if (face === 1) continue;
            const z = (edge - .065) / .080;
            // A smooth pulse peaking on the outer half; corner normals blend, rather than jumping at a diagonal.
            const bend = Math.sin(Math.PI * z) ** 2 * (1 - .4 * z);
            const nx = Math.max(0, 1 - (ex - edge) / .025), ny = Math.max(0, 1 - (ey - edge) / .025);
            const shift = 4 * level * bend / Math.hypot(nx, ny);
            const sx = Math.max(0, Math.min(w - 1, x + (u < .5 ? nx : -nx) * shift));
            const sy = Math.max(0, Math.min(h - 1, y + (v < .5 ? ny : -ny) * shift));
            const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
            const p = 4 * (iy * w + ix), right = ix + 1 < w ? 4 : 0, down = iy + 1 < h ? 4 * w : 0;
            if (src[at + 3] !== 255 || src[p + 3] !== 255 || (fx > 0 && src[p + right + 3] !== 255) ||
                (fy > 0 && src[p + down + 3] !== 255) || (fx > 0 && fy > 0 && src[p + down + right + 3] !== 255))
                throw new Error('Place a solid background or opaque artwork beneath the pane’s refracting edge.');
            const mix = .88 * level * bend;
            function delta(channel) {
                const a = p + channel, b = a + down;
                const top = src[a] + fx * (src[a + right] - src[a]);
                const bottom = src[b] + fx * (src[b + right] - src[b]);
                return mix * ((top + fy * (bottom - top)) - src[at + channel]);
            }
            const r = delta(0), g = delta(1), b = delta(2), through = 1 - face;
            if (through * Math.max(Math.abs(r), Math.abs(g), Math.abs(b)) < .5) continue;
            // Store the minimum-alpha RGB correction that yields the displaced sample over
            // this actual background. No unchanged backdrop pixels are copied into the fill.
            const alpha = Math.max(correctionAlpha(r, src[at]), correctionAlpha(g, src[at + 1]), correctionAlpha(b, src[at + 2]));
            const combined = face + through * alpha;
            out[at] = (out[at] * face + through * (alpha * src[at] + r)) / combined;
            out[at + 1] = (out[at + 1] * face + through * (alpha * src[at + 1] + g)) / combined;
            out[at + 2] = (out[at + 2] * face + through * (alpha * src[at + 2] + b)) / combined;
            out[at + 3] = 255 * combined;
        }
    }
    ctx.putImageData(result, 0, 0);
    return canvas.toDataURL('image/png');
}

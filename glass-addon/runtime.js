(function () {
  "use strict";

  const plugin = window.Asc.plugin;
  let panel = null, busy = false, status = 'Ready.';
  function report(message) {
    status = message;
    if (panel) panel.command('glassState', {busy, status});
  }

  function call(command, recalc) {
    return new Promise(resolve => plugin.callCommand(command, false, recalc, resolve));
  }
  // Document-owned state: closing the child panel does not unload this runtime.
  // Poll committed geometry: Desktop does not send plugins a drawing-moved event.
  const watched = new Map();
  let timer = 0, updating = null, quiet = null;
  function arm() {
    if (!timer && watched.size) timer = setTimeout(tick, 650);
  }
  async function motion(op, id, stamp, token) {
    const scope = window.Asc.scope;
    scope.glassMotionOp = op;
    scope.glassMotionIds = Array.from(watched.keys());
    scope.glassMotionId = id;
    scope.glassMotionStamp = stamp;
    scope.glassMotionToken = token;
    const raw = await call(window.glassMotionState, op === 'update');
    // Desktop can decline commands briefly while saving or switching documents.
    return typeof raw === 'string' ? JSON.parse(raw) : {ids: [], retry: true};
  }
  async function refresh() {
    const scope = window.Asc.scope, {ids, stamp} = await motion('probe');
    if (!ids.length || quiet !== stamp) { quiet = stamp; return; }
    for (const id of ids) {
      const entry = watched.get(id);
      if (!entry || entry.stamp === stamp) continue;
      scope.glassFollowId = id;
      let message = 'Refraction updated after movement.';
      try {
        const raw = await call(window.glassBackdrop, false);
        if (typeof raw !== 'string') { quiet = null; return; }
        const scene = JSON.parse(raw);
        if (scene.error) throw new Error(scene.error);
        scope.glassTexture = await refractGlassTexture(scene, entry.material, entry.transparency);
      } catch (error) {
        // Do not leave a fragment of the previous backdrop at the new location.
        scope.glassTexture = entry.material;
        message = 'Refraction paused: ' + error.message;
      }
      if (scope.glassTexture === entry.last) {
        entry.stamp = stamp;
        if (message.startsWith('Refraction paused:')) report(message);
        scope.glassTexture = '';
        continue;
      }
      const rendered = scope.glassTexture;
      const result = await motion('update', id, stamp, entry.token);
      scope.glassTexture = '';
      if (result.detached) { watched.delete(id); continue; }
      if (result.retry || !result.token) { quiet = null; break; }
      entry.token = result.token;
      entry.stamp = stamp;
      entry.last = rendered;
      report(message);
    }
  }
  async function tick() {
    timer = 0;
    if (!busy && !updating && watched.size) {
      updating = refresh();
      try { await updating; }
      catch (error) { report(error.message || 'Could not refresh refraction.'); }
      finally {
        window.Asc.scope.glassFollowId = null;
        window.Asc.scope.glassTexture = '';
        updating = null;
      }
    }
    arm();
  }
  async function run(request) {
    if (!request || !Object.hasOwn(glassFinishes, request.finish) ||
        !['layouts', 'selection'].includes(request.target)) return;
    if (updating) await updating.catch(() => {});
    if (busy) return;
    busy = true;
    const layoutsOnly = request.target === 'layouts';
    const command = layoutsOnly ? window.installGlassLayouts : window.styleGlassSelection;
    report(layoutsOnly ? 'Adding glass layouts…' : 'Styling selected shapes…');
    const scope = window.Asc.scope;
    try {
      const finish = request.finish, transparency = glassPercent(finish, request.transparency);
      scope.glassScheme = glassFinishes[finish].scheme;
      scope.glassSuffix = glassFinishes[finish].suffix;
      scope.glassFinish = finish;
      scope.glassTransparency = transparency;
      scope.glassTarget = layoutsOnly ? "layouts" : "selection";
      scope.glassTexture = "";
      scope.glassFollowId = null;
      scope.glassRefractId = null;
      scope.glassBlockIds = [];
      const candidates = JSON.parse(await call(window.glassFillCandidates, false));
      scope.glassBlockIds = await identifyGlassFills(candidates, createGlassTexture,
        layoutsOnly ? { finish, transparency } : null);
      const material = createGlassTexture(finish, transparency);
      let uri = material;
      if (!layoutsOnly && request.refract && transparency > 0) {
        const backdrop = JSON.parse(await call(window.glassBackdrop, false));
        if (backdrop.error) throw new Error(backdrop.error);
        uri = await refractGlassTexture(backdrop, uri, transparency);
        scope.glassRefractId = backdrop.id;
      }
      scope.glassTexture = uri;
      const message = await call(command, true);
      status = typeof message === 'string' && message ? message : 'The editor did not report a result.';
      if (!layoutsOnly && typeof message === 'string' && message.startsWith('Styled ')) {
        for (const id of scope.glassBlockIds) watched.delete(id);
        const id = scope.glassRefractId;
        if (id != null) {
          scope.glassTexture = '';
          watched.set(id, {material, transparency, last: uri});
          const bound = await motion('bind', id);
          if (bound.token) {
            watched.get(id).token = bound.token;
            // Re-read once in case the stack moved while the first fill was rendering.
            arm();
          } else watched.delete(id);
        }
      }
    } catch (error) {
      status = error.message || 'Could not apply the material.';
    } finally {
      scope.glassTexture = "";
      scope.glassRefractId = null;
      busy = false;
      report(status);
    }
  }

  function openMaterials() {
    if (panel) { panel.activate(); return; }
    panel = new window.Asc.PluginWindow();
    panel.attachEvent('glassReady', () => report(status));
    panel.attachEvent('glassApply', run);
    panel.show({url: 'index.html', type: 'panel', isVisual: true, description: 'Glass Design',
      EditorsSupport: ['slide'], buttons: [], icons: 'icon.svg'});
  }
  plugin.init = function () {
    const tab = new Asc.ButtonToolbar(null, 'glass-design');
    tab.text = 'Glass Design';
    const materials = new Asc.ButtonToolbar(tab, 'glass-materials');
    materials.text = 'Materials';
    materials.icons = 'icon.svg';
    materials.attachOnClick(openMaterials);
    Asc.Buttons.registerToolbarMenu();
  };
  plugin.button = function (id, windowId) {
    if (id === -1 && panel && panel.id === windowId) {
      panel.close();
      panel = null;
    }
  };
})();

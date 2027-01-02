/* Avisos y actualizaciones en Android. */
(function () {
  "use strict";
  const C = window.Capacitor;
  const activo = !!(C && typeof C.isNativePlatform === "function" && C.isNativePlatform());
  const N = window.Nexus;
  const plugin = (nombre) => (C && C.Plugins && C.Plugins[nombre]) || null;
  const config = window.NEXUS_NATIVO || {};
  const NN = { activo, version: "", estadoAvisos: "", alRepintar: null };
  window.NexusNativo = NN;
  if (!activo) return;

  let obtenerDatos = () => null, temporizador = null, cola = Promise.resolve(), ultimaComprobacion = 0;
  const repintar = () => { if (NN.alRepintar) NN.alRepintar(); };

  async function leerPermiso() {
    const LN = plugin("LocalNotifications");
    if (!LN) return "";
    try { return (await LN.checkPermissions()).display || ""; } catch (e) { return ""; }
  }

  async function reprogramar() {
    const LN = plugin("LocalNotifications"), datos = obtenerDatos();
    if (!LN || !datos || NN.estadoAvisos !== "granted") return;
    const lista = N.avisosPendientes(datos, new Date());
    try {
      try { await LN.createChannel({ id: "recordatorios", name: "Recordatorios", description: "Avisos de tus recordatorios", importance: 4, visibility: 1, vibration: true }); } catch (e) { }
      const pendientes = await LN.getPending();
      if (pendientes && pendientes.notifications && pendientes.notifications.length) await LN.cancel({ notifications: pendientes.notifications.map((n) => ({ id: n.id })) });
      if (lista.length) {
        await LN.schedule({ notifications: lista.map((a) => ({ id: a.id, title: a.titulo, body: a.cuerpo, channelId: "recordatorios",
          smallIcon: "ic_stat_nexus", schedule: { at: new Date(a.enMs), allowWhileIdle: true } })) });
      }
    } catch (e) { }
  }

  const encolar = () => { cola = cola.then(reprogramar).catch(() => {}); return cola; };

  NN.alCambiarDatos = () => { clearTimeout(temporizador); temporizador = setTimeout(encolar, 800); };

  NN.pedirPermisoAvisos = async () => {
    const LN = plugin("LocalNotifications");
    if (!LN) return;
    try { NN.estadoAvisos = (await LN.requestPermissions()).display || ""; } catch (e) { }
    await encolar();
    repintar();
  };

  function aviso(texto) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  NN.compartir = async (texto) => {
    const S = plugin("Share");
    if (!S) return;
    try { await S.share({ text: texto, dialogTitle: "Compartir" }); } catch (e) { return; }
  };

  NN.compartirArchivo = async (url, nombre) => {
    const F = plugin("Filesystem"), S = plugin("Share");
    if (!F || !S) return;
    await F.downloadFile({ url, path: nombre, directory: "CACHE" });
    const { uri } = await F.getUri({ path: nombre, directory: "CACHE" });
    try { await S.share({ files: [uri], dialogTitle: "Compartir" }); } catch (e) { return; }
  };

  function abrir(url) { const B = plugin("Browser"); if (B) B.open({ url }); else window.open(url, "_system"); }

  function dialogo(info) {
    if (document.querySelector && document.querySelector(".modal")) return;
    const d = document.createElement("div");
    d.className = "modal";
    d.innerHTML = `<div class="caja"><h2>Hay una versión nueva</h2><p>NEXUS <b>${N.esc(info.version)}</b> está disponible (tienes la ${N.esc(NN.version)}).</p>` +
      (info.notas ? `<p class="muted">${N.esc(info.notas)}</p>` : "") +
      `<p class="muted">Se descargará ahora y Android te pedirá confirmar la instalación.</p>` +
      `<button class="btn" data-nativo="actualizar" data-url="${N.esc(info.url)}">Actualizar ahora</button>` +
      `<button class="btn sec" data-nativo="despues">Más tarde</button></div>`;
    document.body.appendChild(d);
    NN._dialogo = d;
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-nativo]");
    if (!b) return;
    if (b.dataset.nativo === "actualizar") abrir(b.dataset.url);
    if (NN._dialogo) { NN._dialogo.remove(); NN._dialogo = null; }
  });

  NN.buscarActualizacion = async (manual) => {
    ultimaComprobacion = Date.now();
    if (!config.repo || !NN.version) { if (manual) aviso("Las actualizaciones no están configuradas en esta app."); return; }
    let info;
    try {
      const r = await fetch(`https://api.github.com/repos/${config.repo}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      info = N.elegirApk(await r.json());
    } catch (e) { if (manual) aviso("No se pudo comprobar: sin conexión."); return; }
    if (info && N.compararVersiones(NN.version, info.version) < 0) dialogo(info);
    else if (manual) aviso("Ya tienes la última versión.");
  };

  NN.iniciar = (obtener) => {
    obtenerDatos = obtener;
    (async () => {
      const App = plugin("App");
      try { NN.version = (await App.getInfo()).version || ""; } catch (e) { }
      NN.estadoAvisos = await leerPermiso();
      await encolar();
      repintar();
      NN.buscarActualizacion(false);
    })();
    const App = plugin("App");
    if (App && App.addListener) {
      App.addListener("appStateChange", async (estado) => {
        if (!estado.isActive) return;
        NN.estadoAvisos = await leerPermiso();
        await encolar();
        repintar();
        if (Date.now() - ultimaComprobacion > 3600000) NN.buscarActualizacion(false);
      });
    }
  };
})();

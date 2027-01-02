/* Pantallas y sincronización de la app móvil. */
(function () {
  "use strict";
  const N = window.Nexus, S = window.NexusNube, NN = window.NexusNativo;
  const nativo = !!(NN && NN.activo);
  const K_DATOS = "nexus_movil_datos", K_META = "nexus_movil_meta", K_SB = "nexus_movil_sb";
  const $ = (id) => document.getElementById(id);

  function leer(clave) {
    try { return JSON.parse(localStorage.getItem(clave)); } catch (e) { return null; }
  }

  let datos = N.normalizarDatos(leer(K_DATOS));
  let meta = Object.assign({ moneda: "MXN", version: 0, huella: "", ultima_sync: "" }, leer(K_META));
  let cuenta = leer(K_SB);
  let cliente = null;
  let vista = "hoy", editando = null, q = "", errorVincular = "", sincronizando = false, aviso = "", temporizador = null;
  let otra = false, editRec = "", editMov = "";
  const K_FONDO = "nexus_movil_fondo", K_AJ = "nexus_movil_ajustes", MAXIMO = 50 * 1024 * 1024;
  let ajustes = {}, qt = "";
  let qa = "", tipoA = "Todos", carpetaA = "", archivoAbierto = null;

  function guardar() {
    try {
      localStorage.setItem(K_DATOS, JSON.stringify(datos));
      localStorage.setItem(K_META, JSON.stringify(meta));
    } catch (e) { aviso = "No hay espacio para guardar en este teléfono."; }
    if (NN && NN.alCambiarDatos) NN.alCambiarDatos();
  }

  function guardarCuenta() {
    cuenta = { url: cliente.url, clave: cliente.clave, refresh: cliente.refresh, usuario: cliente.usuario, correo: cuenta && cuenta.correo };
    localStorage.setItem(K_SB, JSON.stringify(cuenta));
  }

  async function conectarCliente() {
    if (!cliente) { cliente = S.crear(cuenta); cliente.alRenovar = guardarCuenta; }
    if (!cliente.token) { await cliente.renovar(); guardarCuenta(); }
    return cliente;
  }

  function hace(iso) {
    if (!iso) return "";
    const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
    return min < 1 ? "ahora mismo" : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} días`;
  }

  function textoEstado() {
    if (aviso) return aviso;
    if (sincronizando) return "Sincronizando…";
    return meta.ultima_sync ? `Sincronizado ${hace(meta.ultima_sync)}` : "Aún sin sincronizar";
  }

  const ctx = () => ({ hoy: N.fechaLocal(), moneda: ajustes.moneda || meta.moneda, qt, tema: ajustes.tema, inicio: ajustes.inicio, q, qa, tipoA, carpetaA, editRec, editMov, fondo: !!localStorage.getItem(K_FONDO), estado: textoEstado(),
    nativo, version: NN && NN.version, servidor: cuenta && cuenta.correo, avisos: NN && NN.estadoAvisos });

  function aplicarFondo() {
    const f = leer(K_FONDO), raiz = document.documentElement;
    if (!raiz) return;
    for (const v of Object.keys(N.temaDe([110, 76, 245]))) raiz.style.removeProperty(v);
    document.body.style.background = "";
    if (!f) return;
    for (const [v, c] of Object.entries(N.temaDe(f.color))) raiz.style.setProperty(v, c);
    document.body.style.background = `linear-gradient(rgba(0,0,0,.5),rgba(0,0,0,.65)), url(${f.imagen}) center / cover fixed`;
  }

  async function elegirFondo(archivo) {
    try {
      const foto = await createImageBitmap(archivo);
      const escala = Math.min(1, 1440 / Math.max(foto.width, foto.height));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.round(foto.width * escala); lienzo.height = Math.round(foto.height * escala);
      lienzo.getContext("2d").drawImage(foto, 0, 0, lienzo.width, lienzo.height);
      const mini = document.createElement("canvas");
      mini.width = mini.height = 64;
      mini.getContext("2d").drawImage(foto, 0, 0, 64, 64);
      const color = N.colorPrincipal(mini.getContext("2d").getImageData(0, 0, 64, 64).data);
      localStorage.setItem(K_FONDO, JSON.stringify({ imagen: lienzo.toDataURL("image/jpeg", 0.8), color }));
      aplicarFondo();
      pintar();
    } catch (e) { alert("No pude usar esa imagen."); }
  }

  function aplicarTema() {
    const raiz = document.documentElement;
    if (raiz && raiz.setAttribute) raiz.setAttribute("data-tema", ajustes.tema || "");
  }

  async function reducir(archivo) {
    const foto = await createImageBitmap(archivo);
    const escala = Math.min(1, 640 / foto.width);
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(foto.width * escala); lienzo.height = Math.round(foto.height * escala);
    lienzo.getContext("2d").drawImage(foto, 0, 0, lienzo.width, lienzo.height);
    return new Promise((ok) => lienzo.toBlob(ok, "image/jpeg", 0.8));
  }

  async function subirDatos(c) {
    while (sincronizando) await new Promise((ok) => setTimeout(ok, 200));
    sincronizando = true;
    try {
      const r = await S.sincronizar(c, datos, meta);
      datos = N.fusionar(datos, r.datos);
      meta = Object.assign({}, r.meta, { ultima_sync: N.ahora() });
      guardar();
    } finally { sincronizando = false; }
  }

  async function subir(lista) {
    let fallos = 0;
    for (const archivo of lista) {
      if (archivo.size > MAXIMO) { alert(`${archivo.name} pesa más de 50 MB.`); continue; }
      aviso = `Subiendo ${archivo.name}…`; pintarEstado();
      let ficha = null;
      try {
        const c = await conectarCliente();
        const nombre = archivo.name === "image.jpg" ? `foto_${N.ahora().slice(0, 19).replace(/[:T]/g, "-")}.jpg` : archivo.name;
        ficha = N.nuevoArchivo(datos, nombre, archivo.size);
        guardar();
        await subirDatos(c);
        await c.subir(S.rutaMedio(c.usuario, "archivo", ficha.archivo), archivo, archivo.type);
        if (/\.(png|jpe?g|gif|bmp|webp)$/i.test(ficha.archivo)) {
          try { await c.subir(S.rutaMedio(c.usuario, "archivo", ficha.archivo, 640), await reducir(archivo), "image/jpeg"); } catch (e) { aviso = ""; }
        }
      } catch (e) {
        fallos++;
        if (ficha) { N.borrar(datos, "archivos", ficha.id); guardar(); }
      }
    }
    aviso = "";
    if (fallos) alert("No se pudo subir. Revisa tu conexión e inténtalo de nuevo.");
    pintar();
    await sincronizar();
  }

  async function compartirArchivo(id) {
    const a = datos.archivos.find((x) => x.id === id);
    if (!a || !(NN && NN.compartirArchivo)) return;
    try {
      const c = await conectarCliente();
      const ruta = S.rutaMedio(c.usuario, "archivo", a.archivo);
      const url = (await c.firmar([ruta]))[ruta];
      if (!url) { alert("Ese archivo aún no está en la nube."); return; }
      await NN.compartirArchivo(url, a.archivo);
    } catch (e) { alert("No se pudo compartir. Revisa tu conexión."); }
  }

  async function compartir(id) {
    const n = datos.notas.find((x) => x.id === id);
    if (!n) return;
    const texto = [n.titulo, n.texto].filter(Boolean).join("\n\n");
    if (NN && NN.compartir) await NN.compartir(texto);
    else if (typeof navigator !== "undefined" && navigator.share) await navigator.share({ text: texto }).catch(() => {});
  }

  function pintarEstado() { const e = $("estado"); if (e) e.textContent = textoEstado(); }

  function pintar(recuperarFoco) {
    const el = $("vista"), nav = $("nav");
    if (!cuenta) {
      nav.hidden = true;
      $("estado").hidden = true;
      el.innerHTML = N.vistaVincular(errorVincular);
      return;
    }
    nav.hidden = false;
    $("estado").hidden = false;
    const c = ctx();
    el.innerHTML = vista === "nota" ? N.vistaNota(editando || {})
      : vista === "ideas" ? N.vistaIdeas(datos, c)
      : vista === "archivos" ? N.vistaArchivos(datos, c)
      : vista === "archivo" ? N.vistaArchivo(datos.archivos.find((a) => a.id === archivoAbierto), datos)
      : vista === "recordatorios" ? N.vistaRecordatorios(datos, c)
      : vista === "finanzas" ? N.vistaFinanzas(datos, c)
      : vista === "mas" ? N.vistaMas(datos, c)
      : vista === "buscar" ? N.vistaBuscar(datos, c)
      : vista === "datos" ? N.vistaDatos(datos, c)
      : vista === "novedades" ? N.vistaNovedades(window.NEXUS_NOVEDADES)
      : vista === "ajustes" ? N.vistaAjustes(c)
      : N.vistaHoy(datos, c);
    for (const b of document.querySelectorAll("[data-nav]")) b.classList.toggle("activa", b.dataset.nav === (vista === "nota" ? "ideas" : vista === "archivo" ? "archivos" : ["buscar", "datos", "novedades", "ajustes"].includes(vista) ? "mas" : vista));
    pintarEstado();
    cargarMedios();
    if (recuperarFoco) {
      const campo = el.querySelector(typeof recuperarFoco === "string" ? `[data-in="${recuperarFoco}"]` : "[data-in]");
      if (campo) { campo.focus(); try { campo.setSelectionRange(campo.value.length, campo.value.length); } catch (e) { return; } }
    }
  }

  const urls = new Map();
  const hayCache = () => typeof caches !== "undefined" && caches && typeof caches.open === "function";
  const rutaDe = (e) => S.rutaMedio(cuenta.usuario, e.dataset.medio === "imagen" ? "imagen" : "archivo", e.dataset.nombre, e.dataset.w);

  async function imagenGuardada(e, ruta) {
    if (!hayCache() || e.tagName !== "IMG") return false;
    try {
      const r = await (await caches.open("nexus-imagenes")).match("/medio/" + encodeURI(ruta));
      if (!r) return false;
      e.src = URL.createObjectURL(await r.blob());
      return true;
    } catch (err) { return false; }
  }

  async function mostrarImagen(e, url, ruta) {
    if (!hayCache()) { e.src = url; return; }
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      try { await (await caches.open("nexus-imagenes")).put("/medio/" + encodeURI(ruta), r.clone()); } catch (err) { aviso = ""; }
      e.src = URL.createObjectURL(await r.blob());
    } catch (err) { e.src = url; }
  }

  async function cargarMedios() {
    if (!cuenta) return;
    const todos = Array.from(document.querySelectorAll("[data-medio]"));
    const pendientes = [];
    for (const e of todos) if (!(await imagenGuardada(e, rutaDe(e)))) pendientes.push(e);
    if (!pendientes.length) return;
    const faltan = [...new Set(pendientes.map(rutaDe))].filter((r) => !(urls.get(r) && urls.get(r).hasta > Date.now()));
    try {
      if (faltan.length) {
        const firmadas = await (await conectarCliente()).firmar(faltan);
        for (const [r, url] of Object.entries(firmadas)) urls.set(r, { url, hasta: Date.now() + 9 * 60 * 1000 });
      }
    } catch (err) {
      for (const e of pendientes) { if (e.tagName === "IMG") e.alt = "Sin conexión"; if (e.classList) e.classList.add("sin"); }
      return;
    }
    for (const e of pendientes) {
      const ruta = rutaDe(e), x = urls.get(ruta);
      if (!x) { if (e.tagName === "IMG") e.alt = "No disponible"; if (e.classList) e.classList.add("sin"); continue; }
      if (e.tagName === "A") e.href = x.url;
      else if (e.tagName === "IMG") mostrarImagen(e, x.url, ruta);
      else e.src = x.url;
    }
  }

  function escribiendo() {
    const a = document.activeElement;
    return !!a && ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName);
  }

  function cambiar() {
    guardar();
    pintar();
    clearTimeout(temporizador);
    temporizador = setTimeout(sincronizar, 500);
  }

  async function sincronizar() {
    if (!cuenta) return;
    if (sincronizando) { otra = true; return; }
    sincronizando = true;
    aviso = "";
    pintarEstado();
    let repintar = false;
    try {
      const c = await conectarCliente();
      const antes = JSON.stringify(datos);
      const r = await S.sincronizar(c, datos, meta);
      datos = N.fusionar(datos, r.datos);
      meta = Object.assign({}, r.meta, { ultima_sync: N.ahora() });
      guardar();
      repintar = JSON.stringify(datos) !== antes;
    } catch (e) {
      if (e.sesion) {
        sincronizando = false;
        cuenta = null; cliente = null;
        localStorage.removeItem(K_SB);
        errorVincular = "La sesión caducó: vuelve a entrar.";
        return pintar();
      }
      cliente = e.sinRed ? cliente : null;
      aviso = e.sinRed ? "Sin conexión: los cambios se enviarán después." : e.message;
    }
    sincronizando = false;
    if (repintar && !escribiendo()) pintar(); else pintarEstado();
    if (otra) { otra = false; temporizador = setTimeout(sincronizar, 300); }
  }

  async function vincular(direccion, llave, correo, contrasena) {
    errorVincular = "";
    try {
      const c = S.crear({ url: direccion, clave: String(llave).trim() });
      await c.iniciar(correo, contrasena);
      cliente = c;
      cuenta = { correo: String(correo).trim() };
      guardarCuenta();
      meta = Object.assign(meta, { version: 0, huella: "" });
      if (nativo && NN.pedirPermisoAvisos) NN.pedirPermisoAvisos();
      pintar();
      return sincronizar();
    } catch (e) { errorVincular = e.sinRed ? "No se pudo conectar. Revisa la dirección y tu internet." : e.message; }
    pintar();
  }

  const hoy = () => N.fechaLocal();
  const acciones = {
    "rec-hecho": (id) => { N.completarRecordatorio(datos, id, hoy()); cambiar(); },
    "rec-deshacer": (id) => { N.actualizar(datos, "recordatorios", id, { completado: false }); cambiar(); },
    "rec-borrar": (id) => { if (confirm("¿Eliminar este recordatorio?")) { N.borrar(datos, "recordatorios", id); cambiar(); } },
    "mov-borrar": (id) => { if (confirm("¿Eliminar este movimiento?")) { N.borrar(datos, "finanzas", id); cambiar(); } },
    "nota-abrir": (id) => { editando = datos.notas.find((n) => n.id === id) || null; vista = "nota"; pintar(); },
    "nota-nueva": () => { editando = {}; vista = "nota"; pintar(); },
    "nota-borrar": (id) => { if (confirm("¿Eliminar esta idea?")) { N.borrar(datos, "notas", id); editando = null; vista = "ideas"; cambiar(); } },
    "volver": () => { editando = null; vista = "ideas"; pintar(); },
    "rec-editar": (id) => { editRec = id; vista = "recordatorios"; pintar(); window.scrollTo && window.scrollTo(0, 0); },
    "mov-editar": (id) => { editMov = id; vista = "finanzas"; pintar(); window.scrollTo && window.scrollTo(0, 0); },
    "editar-cancelar": () => { editRec = ""; editMov = ""; pintar(); },
    "compartir": (id) => compartir(id),
    "archivo-compartir": (id) => compartirArchivo(id),
    "ir": (id) => { vista = id; pintar(); },
    "fondo-quitar": () => { localStorage.removeItem(K_FONDO); aplicarFondo(); pintar(); },
    "archivos-tipo": (id) => { tipoA = id || "Todos"; pintar(); },
    "archivo-abrir": (id) => { archivoAbierto = id; vista = "archivo"; pintar(); },
    "volver-archivos": () => { archivoAbierto = null; vista = "archivos"; pintar(); },
    "sync": () => sincronizar(),
    "buscar-actualizacion": () => { if (NN && NN.buscarActualizacion) NN.buscarActualizacion(true); },
    "activar-avisos": () => { if (NN && NN.pedirPermisoAvisos) NN.pedirPermisoAvisos(); },
    "desvincular": () => {
      if (confirm("¿Cerrar sesión en este teléfono? Tus datos se quedan aquí.")) {
        cuenta = null; cliente = null; localStorage.removeItem(K_SB); errorVincular = ""; pintar();
      }
    },
  };

  const campo = (f, nombre) => (f.elements[nombre] ? f.elements[nombre].value : "");

  const formularios = {
    captura(f) {
      const t = campo(f, "texto").trim();
      if (!t) return;
      const corto = t.length <= 60 && !t.includes("\n");
      N.crear(datos, "notas", { titulo: corto ? t : t.slice(0, 57).trimEnd() + "…", texto: corto ? "" : t });
      cambiar();
    },
    nota(f) {
      const titulo = campo(f, "titulo").trim(), texto = campo(f, "texto"), fijada = !!(f.elements.fijada && f.elements.fijada.checked);
      const id = f.dataset.id;
      if (id) N.actualizar(datos, "notas", id, { titulo, texto, fijada });
      else if (titulo || texto.trim()) N.crear(datos, "notas", { titulo, texto, fijada });
      editando = null; vista = "ideas"; cambiar();
    },
    recordatorio(f) {
      const titulo = campo(f, "titulo").trim(), fecha = campo(f, "fecha"), repetir = campo(f, "repetir");
      if (!titulo || !fecha) return;
      const campos = { titulo, fecha, hora: campo(f, "hora"), repetir };
      if (repetir === "mensual" || repetir === "anual") campos.dia = Number(fecha.slice(8, 10));
      if (f.dataset.id) N.actualizar(datos, "recordatorios", f.dataset.id, campos);
      else N.crear(datos, "recordatorios", campos);
      editRec = "";
      cambiar();
    },
    movimiento(f) {
      const monto = N.leerMonto(campo(f, "monto"), ctx().moneda);
      if (monto === null || monto === 0) { alert("Escribe un monto válido, mayor que cero."); return; }
      const campos = { tipo: campo(f, "tipo") === "ingreso" ? "ingreso" : "gasto", monto, categoria: campo(f, "categoria") || "Otros",
        descripcion: campo(f, "descripcion").trim() };
      if (f.dataset.id) N.actualizar(datos, "finanzas", f.dataset.id, campos);
      else N.crear(datos, "finanzas", { ...campos, fecha: hoy() });
      editMov = "";
      cambiar();
    },
    vincular(f) { return vincular(campo(f, "url"), campo(f, "clave"), campo(f, "correo"), campo(f, "contrasena")); },
  };

  document.addEventListener("click", (e) => {
    const n = e.target.closest("[data-nav]");
    if (n) { vista = n.dataset.nav; editando = null; editRec = ""; editMov = ""; pintar(); return; }
    const a = e.target.closest("[data-acc]");
    if (a && acciones[a.dataset.acc]) acciones[a.dataset.acc](a.dataset.id, a);
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest("[data-form]");
    if (!f) return;
    e.preventDefault();
    if (formularios[f.dataset.form]) formularios[f.dataset.form](f);
  });
  document.addEventListener("input", (e) => {
    const c = e.target.dataset && e.target.dataset.in;
    if (c === "buscar-notas") { q = e.target.value; pintar(true); }
    else if (c === "buscar-todo") { qt = e.target.value; pintar("buscar-todo"); }
    else if (c === "buscar-archivos") { qa = e.target.value; pintar("buscar-archivos"); }
    else if (c === "carpeta-archivos") { carpetaA = e.target.value; pintar("carpeta-archivos"); }
  });

  window.addEventListener("online", sincronizar);
  document.addEventListener("change", (e) => {
    const c = e.target.dataset && e.target.dataset.in;
    if (c === "fondo" && e.target.files && e.target.files[0]) elegirFondo(e.target.files[0]);
    else if (c === "subir" && e.target.files && e.target.files.length) subir(Array.from(e.target.files));
    else if (["moneda", "tema", "inicio"].includes(c)) {
      ajustes = { ...ajustes, [c]: e.target.value };
      localStorage.setItem(K_AJ, JSON.stringify(ajustes));
      aplicarTema();
      pintar();
    }
  });
  aplicarFondo();
  ajustes = leer(K_AJ) || {};
  vista = ajustes.inicio || "hoy";
  aplicarTema();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pintar(!escribiendo()); clearTimeout(temporizador); sincronizar(); });
  setInterval(() => { if (!document.hidden) sincronizar(); }, 8000);
  if (NN) NN.alRepintar = () => { if (vista === "mas") pintar(); };
  if (nativo && NN.iniciar) NN.iniciar(() => datos);
  pintar();
  if (cuenta) sincronizar();
})();

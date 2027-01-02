/* Lógica y vistas de la app móvil. */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.Nexus = fabrica();
})(this, function () {
  "use strict";

  const ESQUEMA = 3;
  const COLECCIONES = ["notas", "recordatorios", "finanzas", "archivos", "carpetas"];
  const TIPOS_ARCHIVO = {
    "Imágenes": ["png", "jpg", "jpeg", "gif", "bmp", "webp"],
    "Documentos": ["pdf", "doc", "docx", "odt", "rtf", "txt", "md", "xls", "xlsx", "csv", "ppt", "pptx"],
    "Videos": ["mp4", "mov", "avi", "mkv", "webm", "wmv"],
    "Audio": ["mp3", "wav", "flac", "ogg", "m4a", "aac"],
  };
  const FILTROS_ARCHIVO = ["Todos", "Imágenes", "Documentos", "Videos", "Audio", "Otros"];
  const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
    "noviembre", "diciembre"];
  const CATEGORIAS = ["Comida", "Transporte", "Hogar", "Ocio", "Salud", "Estudios", "Salario", "Otros"];
  const REPETICIONES = [["", "No se repite"], ["diaria", "Cada día"], ["semanal", "Cada semana"],
    ["mensual", "Cada mes"], ["anual", "Cada año"]];
  const DIAS_BORRADOS = 180;
  const MONEDAS = {
    MXN: ["Peso mexicano", "$", true, ",", "."], USD: ["Dólar estadounidense", "US$", true, ",", "."],
    EUR: ["Euro", "€", false, ".", ","], COP: ["Peso colombiano", "$", true, ".", ","],
    ARS: ["Peso argentino", "$", true, ".", ","], PEN: ["Sol peruano", "S/", true, ",", "."],
    BRL: ["Real brasileño", "R$", true, ".", ","], GBP: ["Libra esterlina", "£", true, ",", "."],
    CAD: ["Dólar canadiense", "CA$", true, ",", "."],
  };

  function nuevoId() {
    const b = new Uint8Array(16);
    const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
    if (c && c.getRandomValues) c.getRandomValues(b);
    else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  function ahora(d) {
    return (d || new Date()).toISOString().replace("Z", "+00:00");
  }

  const p2 = (n) => String(n).padStart(2, "0");
  function fechaLocal(d) { d = d || new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
  function parseF(s) { const [y, m, d] = s.split("-").map(Number); return { y, m, d }; }
  function fmtF(y, m, d) { return `${String(y).padStart(4, "0")}-${p2(m)}-${p2(d)}`; }
  function sumarDias(s, n) {
    const p = parseF(s);
    const t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return fmtF(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  function diasDelMes(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function sumarMeses(s, n, dia) {
    const p = parseF(s);
    const total = p.m - 1 + n;
    const y = p.y + Math.floor(total / 12);
    const m = ((total % 12) + 12) % 12 + 1;
    return fmtF(y, m, Math.min(dia || p.d, diasDelMes(y, m)));
  }
  function diaSemana(s) { const p = parseF(s); return (new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7; }
  function inicioSemana(s) { return sumarDias(s, -diaSemana(s)); }

  function proximaOcurrencia(fecha, repetir, hoy, dia) {
    const pasos = {
      diaria: (k) => sumarDias(fecha, k), semanal: (k) => sumarDias(fecha, 7 * k),
      mensual: (k) => sumarMeses(fecha, k, dia), anual: (k) => sumarMeses(fecha, 12 * k, dia),
    };
    if (!pasos[repetir]) return fecha;
    const ref = fecha > hoy ? fecha : hoy;
    let k = 1;
    while (pasos[repetir](k) <= ref) k++;
    return pasos[repetir](k);
  }

  function datosMoneda(codigo) { return MONEDAS[MONEDAS[codigo] ? codigo : "MXN"]; }

  function dinero(v, codigo) {
    const [, simbolo, delante, miles, decimal] = datosMoneda(codigo);
    const [entero, dec] = Math.abs(v).toFixed(2).split(".");
    const texto = entero.replace(/\B(?=(\d{3})+(?!\d))/g, "\u0000") + "\u0001" + dec;
    const t = texto.replace(/\u0000/g, miles).replace("\u0001", decimal);
    const signo = v < 0 ? "−" : "";
    return delante ? `${signo}${simbolo}${t}` : `${signo}${t} ${simbolo}`;
  }

  function leerMonto(texto, codigo) {
    let s = String(texto == null ? "" : texto).trim().replace(/\$/g, "").replace(/ /g, "");
    const cuenta = (c) => s.split(c).length - 1;
    if (s.includes(",") && s.includes(".")) {
      s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else if (s.includes(",")) {
      const partes = s.split(",");
      s = partes.length === 2 && (partes[1].length === 1 || partes[1].length === 2) ? partes.join(".") : s.replace(/,/g, "");
    } else if (cuenta(".") > 1) {
      s = s.replace(/\./g, "");
    } else if (cuenta(".") === 1 && datosMoneda(codigo)[3] === "." && s.split(".")[1].length === 3) {
      s = s.replace(".", "");
    }
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const v = Number(s);
    return Number.isFinite(v) && v >= 0 ? v : null;
  }

  function vacios() { return { version: ESQUEMA, notas: [], recordatorios: [], finanzas: [], archivos: [], carpetas: [], borrados: [] }; }

  function normalizarDatos(d) {
    const out = vacios();
    if (d && typeof d === "object") {
      for (const k of COLECCIONES) out[k] = Array.isArray(d[k]) ? d[k].filter((x) => x && x.id) : [];
      out.borrados = Array.isArray(d.borrados) ? d.borrados.filter((b) => b && b.id && COLECCIONES.includes(b.tipo)) : [];
    }
    return out;
  }

  const BASE = {
    notas: { titulo: "", texto: "", enlaces: [], imagenes: [], etiquetas: [], fijada: false, archivada: false },
    recordatorios: { titulo: "", nota: "", fecha: "", hora: "", completado: false, repetir: "" },
    finanzas: { tipo: "gasto", monto: 0, categoria: "Otros", descripcion: "", fecha: "" },
  };

  function crear(datos, coleccion, campos) {
    const t = ahora();
    const item = Object.assign(JSON.parse(JSON.stringify(BASE[coleccion])), campos, { id: nuevoId(), creado: t, modificado: t });
    datos[coleccion].push(item);
    return item;
  }

  function sinFechas(it) {
    const c = Object.assign({}, it);
    delete c.creado; delete c.modificado;
    return JSON.stringify(Object.keys(c).sort().map((k) => [k, c[k]]));
  }

  function actualizar(datos, coleccion, id, cambios) {
    const i = datos[coleccion].findIndex((x) => x.id === id);
    if (i < 0) return null;
    const viejo = datos[coleccion][i];
    const nuevo = Object.assign({}, viejo, cambios);
    if (sinFechas(viejo) === sinFechas(nuevo)) return viejo;
    nuevo.modificado = ahora();
    datos[coleccion][i] = nuevo;
    return nuevo;
  }

  function borrar(datos, coleccion, id) {
    const antes = datos[coleccion].length;
    datos[coleccion] = datos[coleccion].filter((x) => x.id !== id);
    if (datos[coleccion].length !== antes) datos.borrados.push({ id, tipo: coleccion, eliminado: ahora() });
  }

  function completarRecordatorio(datos, id, hoy) {
    const r = datos.recordatorios.find((x) => x.id === id);
    if (!r) return null;
    if (r.repetir) {
      const dia = r.dia;
      const nueva = proximaOcurrencia(r.fecha, r.repetir, hoy, dia);
      actualizar(datos, "recordatorios", id, { fecha: nueva });
      return nueva;
    }
    actualizar(datos, "recordatorios", id, { completado: true });
    return null;
  }

  function fechaDe(it) { return it.modificado || it.creado || ""; }
  function texto(v) {
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return v.toFixed(2);
    if (Array.isArray(v)) return "[" + v.map(texto).join(",") + "]";
    return v === null || v === undefined ? "null" : String(v);
  }
  function desempate(it) {
    return Object.keys(it).sort().map((k) => texto(it[k])).join("|");
  }
  function gana(a, b) {
    const fa = fechaDe(a), fb = fechaDe(b);
    if (fa !== fb) return fa > fb ? a : b;
    return desempate(a) >= desempate(b) ? a : b;
  }
  function orden(a, b) {
    const ka = (a.creado || "") + "\u0000" + a.id, kb = (b.creado || "") + "\u0000" + b.id;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  }

  function fusionar(local, remoto, ahoraIso) {
    const L = normalizarDatos(local), R = normalizarDatos(remoto);
    const out = JSON.parse(JSON.stringify(L));
    const borrados = new Map();
    for (const b of L.borrados.concat(R.borrados)) {
      const k = b.tipo + "|" + b.id;
      if (!borrados.has(k) || b.eliminado > borrados.get(k).eliminado) borrados.set(k, Object.assign({}, b));
    }
    for (const kind of COLECCIONES) {
      const porId = new Map();
      for (const it of L[kind].concat(R[kind])) porId.set(it.id, porId.has(it.id) ? gana(porId.get(it.id), it) : it);
      const vivos = [];
      for (const [id, it] of porId) {
        const b = borrados.get(kind + "|" + id);
        if (b) {
          if (fechaDe(it) > b.eliminado) borrados.delete(kind + "|" + id);
          else continue;
        }
        vivos.push(JSON.parse(JSON.stringify(it)));
      }
      out[kind] = vivos.sort(orden);
    }
    const limite = ahora(new Date(Date.parse(ahoraIso || ahora()) - DIAS_BORRADOS * 86400000));
    out.borrados = Array.from(borrados.values()).filter((b) => b.eliminado >= limite)
      .sort((a, b) => (a.tipo + a.id < b.tipo + b.id ? -1 : 1));
    return out;
  }

  function idAviso(texto) {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return (h & 0x7fffffff) || 1;
  }

  function fechaHoraLocal(fecha, hora) {
    const p = parseF(fecha), [hh, mm] = hora.split(":").map(Number);
    return new Date(p.y, p.m - 1, p.d, hh, mm, 0, 0).getTime();
  }

  function ocurrencias(r, hasta, hoyIso) {
    const pasos = {
      diaria: (k) => sumarDias(r.fecha, k), semanal: (k) => sumarDias(r.fecha, 7 * k),
      mensual: (k) => sumarMeses(r.fecha, k, r.dia), anual: (k) => sumarMeses(r.fecha, 12 * k, r.dia),
    };
    const paso = pasos[r.repetir];
    const out = [];
    for (let k = 0; k < 5000; k++) {
      const f = k === 0 ? r.fecha : paso ? paso(k) : null;
      if (!f || f > hasta) break;
      if (f >= hoyIso) out.push(f);
      if (!paso) break;
    }
    return out;
  }

  function avisosPendientes(datos, ahora, opciones) {
    const { dias = 60, max = 64, horaPorDefecto = "09:00" } = opciones || {};
    const ahoraMs = ahora.getTime();
    const hoyIso = fechaLocal(ahora);
    const hasta = fechaLocal(new Date(ahoraMs + dias * 86400000));
    const lista = [];
    for (const r of datos.recordatorios) {
      if (r.completado || !r.fecha) continue;
      for (const f of ocurrencias(r, hasta, hoyIso)) {
        const hora = r.hora || horaPorDefecto;
        const enMs = fechaHoraLocal(f, hora);
        if (!(enMs > ahoraMs)) continue;
        lista.push({ id: idAviso(`${r.id}|${f}|${hora}`), titulo: "NEXUS · Recordatorio",
          cuerpo: r.hora ? `${r.titulo} · ${r.hora}` : f === hoyIso ? `${r.titulo} · hoy` : r.titulo, enMs });
      }
    }
    return lista.sort((a, b) => a.enMs - b.enMs || a.id - b.id).slice(0, max);
  }

  function compararVersiones(a, b) {
    const nums = (v) => String(v || "").trim().replace(/^v/i, "").split(/[.\-+]/).map((x) => parseInt(x, 10)).filter((x) => Number.isFinite(x));
    const A = nums(a), B = nums(b);
    for (let i = 0; i < Math.max(A.length, B.length); i++) {
      const x = A[i] || 0, y = B[i] || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }

  function elegirApk(publicacion) {
    if (!publicacion || publicacion.draft || publicacion.prerelease || !Array.isArray(publicacion.assets)) return null;
    const apks = publicacion.assets.filter((a) => a && /\.apk$/i.test(a.name || "") && /^https:\/\//.test(a.browser_download_url || ""));
    if (!apks.length) return null;
    const apk = apks.find((a) => /nexus/i.test(a.name)) || apks[0];
    return { version: String(publicacion.tag_name || "").replace(/^v/i, ""), url: apk.browser_download_url, notas: String(publicacion.body || "").slice(0, 400) };
  }

  function norm(t) { return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

  function bucket(fecha, hoy) {
    if (!fecha) return "lejano";
    if (fecha < hoy) return "vencido";
    if (fecha === hoy) return "hoy";
    return fecha <= sumarDias(hoy, 7) ? "semana" : "lejano";
  }

  function resumenSemana(datos, hoy) {
    const desde = inicioSemana(hoy);
    let ing = 0, gas = 0;
    for (const m of datos.finanzas) {
      if (m.fecha >= desde && m.fecha <= sumarDias(desde, 6)) { if (m.tipo === "ingreso") ing += m.monto; else gas += m.monto; }
    }
    return { ing, gas, bal: ing - gas };
  }

  function resumenMes(datos, hoy) {
    const mes = hoy.slice(0, 7);
    let ing = 0, gas = 0;
    for (const m of datos.finanzas) if ((m.fecha || "").slice(0, 7) === mes) { if (m.tipo === "ingreso") ing += m.monto; else gas += m.monto; }
    return { ing, gas, bal: ing - gas };
  }

  function fechaLarga(hoy) {
    const p = parseF(hoy);
    return `${DIAS[diaSemana(hoy)]} ${p.d} de ${MESES[p.m - 1]} de ${p.y}`;
  }

  function cuando(r, hoy) {
    const b = bucket(r.fecha, hoy);
    let t = b === "hoy" ? "Hoy" : b === "vencido" ? "Vencido" : r.fecha === sumarDias(hoy, 1) ? "Mañana" : r.fecha;
    if (r.hora) t += " · " + r.hora;
    const rep = REPETICIONES.find((x) => x[0] === r.repetir && x[0]);
    return t + (rep ? " · ↻ " + rep[1] : "");
  }

  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  const vacio = (t) => `<p class="vacio">${esc(t)}</p>`;

  function filaRecordatorio(r, hoy, hecho) {
    const b = hecho ? "hecho" : bucket(r.fecha, hoy);
    return `<div class="fila"><button class="chk" data-acc="rec-${hecho ? "deshacer" : "hecho"}" data-id="${esc(r.id)}" aria-label="${hecho ? "Deshacer" : "Completar"}">${hecho ? "✓" : "○"}</button>` +
      `<div class="info tocable" data-acc="rec-editar" data-id="${esc(r.id)}"><b class="${hecho ? "tachado" : ""}">${esc(r.titulo)}</b><span class="muted c-${b}">${esc(cuando(r, hoy))}</span></div>` +
      `<button class="icono" data-acc="rec-borrar" data-id="${esc(r.id)}" aria-label="Eliminar">✕</button></div>`;
  }

  function tipoArchivo(nombre) {
    const ext = String(nombre || "").split(".").pop().toLowerCase();
    for (const [tipo, lista] of Object.entries(TIPOS_ARCHIVO)) if (lista.includes(ext)) return tipo;
    return "Otros";
  }

  function tamano(bytes) {
    let v = Number(bytes) || 0;
    for (const u of ["B", "KB", "MB", "GB"]) { if (v < 1024 || u === "GB") return (u === "B" ? String(v) : v.toFixed(1)) + " " + u; v /= 1024; }
  }

  function filtrarArchivos(archivos, { q = "", tipo = "Todos", carpeta = "" } = {}) {
    const f = norm(q);
    return archivos.filter((a) =>
      (carpeta === "" || (carpeta === "__sin__" ? !a.carpeta : a.carpeta === carpeta)) &&
      (tipo === "Todos" || tipoArchivo(a.archivo) === tipo) &&
      (!f || norm(a.nombre + " " + (a.etiquetas || []).join(" ")).includes(f)))
      .sort((a, b) => norm(a.nombre) < norm(b.nombre) ? -1 : 1);
  }

  const ICONOS = { "Videos": "🎬", "Audio": "🎵", "Documentos": "📄", "Otros": "📎" };

  function filaArchivo(a, carpetas) {
    const tipo = tipoArchivo(a.archivo);
    const carpeta = carpetas.find((c) => c.id === a.carpeta);
    const detalle = [carpeta ? carpeta.nombre : "", ...(a.etiquetas || []).map((t) => "#" + t), tamano(a.tamano)].filter(Boolean).join(" · ");
    const mini = tipo === "Imágenes"
      ? `<img class="mini" data-medio="archivo" data-nombre="${esc(a.archivo)}" data-w="160" alt="">`
      : `<span class="mini icono-tipo">${ICONOS[tipo] || "📎"}</span>`;
    return `<div class="fila tocable" data-acc="archivo-abrir" data-id="${esc(a.id)}">${mini}<div class="info"><b>${esc(a.nombre)}</b><span class="muted">${esc(detalle)}</span></div></div>`;
  }

  function vistaArchivos(d, ctx) {
    const lista = filtrarArchivos(d.archivos, { q: ctx.qa, tipo: ctx.tipoA || "Todos", carpeta: ctx.carpetaA || "" });
    const carpetas = d.carpetas.slice().sort((a, b) => (norm(a.nombre) < norm(b.nombre) ? -1 : 1));
    const opciones = [["", "Todas las carpetas"], ["__sin__", "Sin carpeta"]].concat(carpetas.map((c) => [c.id, c.nombre]));
    return `<h1>Archivos</h1><div class="dos"><label class="btn">＋ Subir archivo<input type="file" multiple hidden data-in="subir"></label><label class="btn sec">📷 Tomar foto<input type="file" accept="image/*" capture="environment" hidden data-in="subir"></label></div><input class="buscar" data-in="buscar-archivos" placeholder="Buscar nombre o etiqueta" value="${esc(ctx.qa || "")}" autocomplete="off">` +
      `<div class="chips">${FILTROS_ARCHIVO.map((t) => `<button class="chip ${(ctx.tipoA || "Todos") === t ? "on" : ""}" data-acc="archivos-tipo" data-id="${esc(t)}">${esc(t)}</button>`).join("")}</div>` +
      (carpetas.length ? `<select data-in="carpeta-archivos">${opciones.map(([v, t]) => `<option value="${esc(v)}" ${v === (ctx.carpetaA || "") ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : "") +
      (lista.length ? lista.map((a) => filaArchivo(a, d.carpetas)).join("") : vacio(d.archivos.length ? "Ningún archivo coincide." : "Aún no hay archivos.")) +
      `<p class="muted centrado">${d.archivos.length} archivos en la PC</p>`;
  }

  function vistaArchivo(a, d) {
    if (!a) return vacio("Ese archivo ya no existe.") + `<button class="btn sec" data-acc="volver-archivos">‹ Volver</button>`;
    const tipo = tipoArchivo(a.archivo), nombre = esc(a.archivo);
    const carpeta = d.carpetas.find((c) => c.id === a.carpeta);
    const medio = tipo === "Imágenes" ? `<img class="grande" data-medio="archivo" data-nombre="${nombre}" data-w="1400" alt="">`
      : tipo === "Videos" ? `<video class="grande" controls playsinline preload="metadata" data-medio="archivo" data-nombre="${nombre}"></video>`
      : tipo === "Audio" ? `<audio class="grande" controls preload="metadata" data-medio="archivo" data-nombre="${nombre}"></audio>` : "";
    return `<div class="barra"><button class="btn sec" data-acc="volver-archivos">‹ Volver</button></div><h1>${esc(a.nombre)}</h1>` +
      `<p class="muted">${esc(tipo)} · ${esc(tamano(a.tamano))}${carpeta ? " · " + esc(carpeta.nombre) : ""}${(a.etiquetas || []).length ? " · " + a.etiquetas.map((t) => "#" + esc(t)).join(" ") : ""}</p>` +
      medio + `<button class="btn" data-acc="archivo-compartir" data-id="${esc(a.id)}">Compartir</button> <a class="btn sec" data-medio="archivo" data-nombre="${nombre}" target="_blank" rel="noopener" download>${tipo === "Imágenes" || tipo === "Videos" || tipo === "Audio" ? "Guardar en el teléfono" : "Abrir / descargar"}</a>`;
  }

  function listaNotas(notas, q) {
    const f = norm(q);
    return notas.filter((n) => !n.archivada && (!f || norm(n.titulo + " " + n.texto + " " + (n.etiquetas || []).join(" ")).includes(f)))
      .sort((a, b) => (b.fijada ? 1 : 0) - (a.fijada ? 1 : 0) || (a.modificado < b.modificado ? 1 : -1));
  }

  function filaNota(n) {
    const fotos = (n.imagenes || []).length;
    const linea = String(n.texto || "").trim().split("\n")[0].slice(0, 90) + (fotos ? (n.texto ? " · " : "") + `🖼 ${fotos}` : "");
    return `<div class="fila tocable" data-acc="nota-abrir" data-id="${esc(n.id)}"><div class="info"><b>${n.fijada ? "★ " : ""}${esc(n.titulo || "(sin título)")}</b>` +
      (linea ? `<span class="muted">${esc(linea)}</span>` : "") + `</div></div>`;
  }

  function vistaHoy(d, ctx) {
    const pend = d.recordatorios.filter((r) => !r.completado);
    const orden2 = (a, b) => (a.fecha + (a.hora || "99:99") < b.fecha + (b.hora || "99:99") ? -1 : 1);
    const urgentes = pend.filter((r) => ["vencido", "hoy"].includes(bucket(r.fecha, ctx.hoy))).sort(orden2);
    const proximos = pend.filter((r) => bucket(r.fecha, ctx.hoy) === "semana").sort(orden2).slice(0, 3);
    const fijadas = listaNotas(d.notas, "").filter((n) => n.fijada).slice(0, 5);
    const s = resumenSemana(d, ctx.hoy);
    return `<h1>Hoy</h1><p class="muted">${esc(fechaLarga(ctx.hoy))}</p>` +
      `<form class="tarjeta captura" data-form="captura"><input name="texto" placeholder="Captura rápida: escribe una idea" autocomplete="off" required><button class="btn">Guardar</button></form>` +
      `<h2>Recordatorios</h2>` + (urgentes.length + proximos.length ? urgentes.concat(proximos).map((r) => filaRecordatorio(r, ctx.hoy, false)).join("") : vacio("Nada pendiente para hoy.")) +
      (d.archivos.length ? `<h2>Archivos recientes</h2>` + d.archivos.slice().sort((a, b) => (a.creado < b.creado ? 1 : -1)).slice(0, 3).map((a) => filaArchivo(a, d.carpetas)).join("") : "") +
      `<h2>Notas fijadas</h2>` + (fijadas.length ? fijadas.map(filaNota).join("") : vacio("Fija notas en NEXUS para verlas aquí.")) +
      `<h2>Esta semana</h2><div class="tarjeta resumen"><div><span class="muted">Ingresos</span><b class="verde">${esc(dinero(s.ing, ctx.moneda))}</b></div>` +
      `<div><span class="muted">Gastos</span><b class="rojo">${esc(dinero(s.gas, ctx.moneda))}</b></div><div><span class="muted">Balance</span><b class="${s.bal < 0 ? "rojo" : "verde"}">${esc(dinero(s.bal, ctx.moneda))}</b></div></div>`;
  }

  function vistaIdeas(d, ctx) {
    const lista = listaNotas(d.notas, ctx.q || "");
    return `<h1>Ideas</h1><input class="buscar" data-in="buscar-notas" placeholder="Buscar" value="${esc(ctx.q || "")}" autocomplete="off">` +
      (lista.length ? lista.map(filaNota).join("") : vacio(ctx.q ? "Ninguna idea coincide." : "Aún no hay ideas.")) +
      `<button class="fab" data-acc="nota-nueva" aria-label="Nueva idea">+</button>`;
  }

  function vistaNota(n) {
    const nueva = !n.id;
    return `<form class="editor" data-form="nota" data-id="${esc(n.id || "")}"><div class="barra"><button type="button" class="btn sec" data-acc="volver">‹ Volver</button>` +
      `<button class="btn">Guardar</button></div><input name="titulo" placeholder="Título" value="${esc(n.titulo || "")}" autocomplete="off">` +
      `<textarea name="texto" placeholder="Escribe aquí…" rows="12">${esc(n.texto || "")}</textarea>` +
      ((n.imagenes || []).length ? `<div class="galeria">${n.imagenes.map((f) => `<img class="foto" data-medio="imagen" data-nombre="${esc(f)}" data-w="900" alt="">`).join("")}</div>` : "") +
      `<label class="check"><input type="checkbox" name="fijada" ${n.fijada ? "checked" : ""}> Fijada</label>` +
      (nueva ? "" : `<button type="button" class="btn sec" data-acc="compartir" data-id="${esc(n.id)}">Compartir</button> <button type="button" class="btn peligro" data-acc="nota-borrar" data-id="${esc(n.id)}">Eliminar</button>`) + `</form>`;
  }

  function vistaRecordatorios(d, ctx) {
    const pend = d.recordatorios.filter((r) => !r.completado).sort((a, b) => (a.fecha + (a.hora || "99:99") < b.fecha + (b.hora || "99:99") ? -1 : 1));
    const hechos = d.recordatorios.filter((r) => r.completado).sort((a, b) => (a.modificado < b.modificado ? 1 : -1)).slice(0, 8);
    const e = d.recordatorios.find((r) => r.id === ctx.editRec) || {};
    return `<h1>Recordatorios</h1><form class="tarjeta form" data-form="recordatorio" data-id="${esc(e.id || "")}">${e.id ? "<b>Editar recordatorio</b>" : ""}<input name="titulo" placeholder="¿Qué quieres recordar?" value="${esc(e.titulo || "")}" autocomplete="off" required>` +
      `<div class="dos"><input type="date" name="fecha" value="${esc(e.fecha || ctx.hoy)}" required><input type="time" name="hora" value="${esc(e.hora || "")}"></div>` +
      `<select name="repetir">${REPETICIONES.map(([v, t]) => `<option value="${v}" ${v === (e.repetir || "") ? "selected" : ""}>${esc(t)}</option>`).join("")}</select><button class="btn">${e.id ? "Guardar cambios" : "Añadir"}</button>` +
      (e.id ? `<button type="button" class="btn sec" data-acc="editar-cancelar">Cancelar</button>` : "") + `</form>` +
      (pend.length ? pend.map((r) => filaRecordatorio(r, ctx.hoy, false)).join("") : vacio("Sin recordatorios pendientes.")) +
      (hechos.length ? `<h2>Hechos</h2>` + hechos.map((r) => filaRecordatorio(r, ctx.hoy, true)).join("") : "");
  }

  function vistaFinanzas(d, ctx) {
    const m = resumenMes(d, ctx.hoy);
    const movs = d.finanzas.slice().sort((a, b) => (a.fecha + a.creado < b.fecha + b.creado ? 1 : -1)).slice(0, 15);
    const e = d.finanzas.find((x) => x.id === ctx.editMov) || {};
    const fila = (x) => `<div class="fila"><div class="info tocable" data-acc="mov-editar" data-id="${esc(x.id)}"><b>${esc(x.descripcion || x.categoria)}</b><span class="muted">${esc(x.categoria)} · ${esc(x.fecha)}</span></div>` +
      `<b class="${x.tipo === "ingreso" ? "verde" : "rojo"}">${x.tipo === "ingreso" ? "+" : "−"}${esc(dinero(x.monto, ctx.moneda))}</b>` +
      `<button class="icono" data-acc="mov-borrar" data-id="${esc(x.id)}" aria-label="Eliminar">✕</button></div>`;
    return `<h1>Finanzas</h1><div class="tarjeta resumen"><div><span class="muted">Ingresos del mes</span><b class="verde">${esc(dinero(m.ing, ctx.moneda))}</b></div>` +
      `<div><span class="muted">Gastos del mes</span><b class="rojo">${esc(dinero(m.gas, ctx.moneda))}</b></div><div><span class="muted">Balance</span><b class="${m.bal < 0 ? "rojo" : "verde"}">${esc(dinero(m.bal, ctx.moneda))}</b></div></div>` +
      `<form class="tarjeta form" data-form="movimiento" data-id="${esc(e.id || "")}">${e.id ? "<b>Editar movimiento</b>" : ""}<div class="dos"><label class="radio"><input type="radio" name="tipo" value="gasto" ${e.tipo === "ingreso" ? "" : "checked"}> Gasto</label>` +
      `<label class="radio"><input type="radio" name="tipo" value="ingreso" ${e.tipo === "ingreso" ? "checked" : ""}> Ingreso</label></div><input name="monto" inputmode="decimal" placeholder="Monto" value="${e.id ? esc(montoEditable(e.monto, ctx.moneda)) : ""}" autocomplete="off" required>` +
      `<select name="categoria">${[...new Set(CATEGORIAS.concat(e.categoria ? [e.categoria] : []))].map((c) => `<option ${c === e.categoria ? "selected" : ""}>${esc(c)}</option>`).join("")}</select><input name="descripcion" placeholder="Descripción (opcional)" value="${esc(e.descripcion || "")}" autocomplete="off"><button class="btn">${e.id ? "Guardar cambios" : "Registrar"}</button>` +
      (e.id ? `<button type="button" class="btn sec" data-acc="editar-cancelar">Cancelar</button>` : "") + `</form>` +
      `<h2>Últimos movimientos</h2>` + (movs.length ? movs.map(fila).join("") : vacio("Aún no hay movimientos."));
  }

  function montoEditable(monto, moneda) {
    const coma = /,\d{2}(\D*)$/.test(dinero(1.5, moneda));
    return coma ? String(monto).replace(".", ",") : String(monto);
  }

  function luminancia(rgb) {
    const [r, g, b] = rgb.map((c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function hslRgb(h, s, l) {
    const f = (n) => { const k = (n + h * 12) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }

  function colorPrincipal(pixeles) {
    const cubos = new Map();
    for (let i = 0; i < pixeles.length; i += 4) {
      const [r, g, b] = [pixeles[i], pixeles[i + 1], pixeles[i + 2]];
      const max = Math.max(r, g, b), sat = max ? (max - Math.min(r, g, b)) / max : 0;
      const llave = (r >> 5) + "," + (g >> 5) + "," + (b >> 5);
      const c = cubos.get(llave) || { peso: 0, n: 0, r: 0, g: 0, b: 0 };
      c.peso += 0.03 + sat * sat * (max / 255); c.n += 1; c.r += r; c.g += g; c.b += b;
      cubos.set(llave, c);
    }
    let mejor = null;
    for (const c of cubos.values()) if (!mejor || c.peso > mejor.peso) mejor = c;
    return mejor ? [mejor.r / mejor.n, mejor.g / mejor.n, mejor.b / mejor.n].map(Math.round) : [110, 76, 245];
  }

  function temaDe(rgb) {
    const [r, g, b] = rgb.map((c) => c / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let h = 0;
    if (d) h = (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6;
    const k = max && d / max >= 0.12 ? 1 : 0;
    let l = 0.6;
    while (1.05 / (luminancia(hslRgb(h, 0.7 * k, l)) + 0.05) < 4.7) l -= 0.02;
    const hex = (s, luz) => "#" + hslRgb(h, s * k, luz).map((c) => c.toString(16).padStart(2, "0")).join("");
    return { "--btn": hex(0.7, l), "--btn-t": "#ffffff", "--bg": hex(0.4, 0.05), "--card": hex(0.35, 0.1) + "d9",
      "--card2": hex(0.3, 0.14), "--borde": hex(0.4, 0.26), "--texto": "#f6f5ff", "--muted": "#c3c0d6",
      "--rojo": "#ff7a93", "--verde": "#4ee3a8", "--ambar": "#f5c05c" };
  }

  function vistaNativo(ctx) {
    const avisos = { granted: "Activados ✓", denied: "Bloqueados: actívalos en Ajustes de Android → Aplicaciones → NEXUS → Notificaciones" }[ctx.avisos] || "Sin activar";
    return `<div class="tarjeta"><p><b>App NEXUS${ctx.version ? " " + esc(ctx.version) : ""}</b></p><p class="muted">Cuenta: ${esc(ctx.servidor || "—")}</p>` +
      `<p class="muted" data-id="avisos">Avisos de recordatorios: ${esc(avisos)}</p>` +
      (ctx.avisos === "granted" ? "" : `<button class="btn" data-acc="activar-avisos">Activar avisos</button> `) +
      `<button class="btn sec" data-acc="buscar-actualizacion">Buscar actualización</button></div>`;
  }

  function nuevoArchivo(d, original, tamano) {
    const limpio = String(original || "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/^\.+/, "").slice(-120) || "archivo";
    const usados = new Set(d.archivos.map((a) => a.archivo.toLowerCase()));
    const m = /^(.*?)(\.[^.]*)?$/.exec(limpio);
    let nombre = limpio;
    for (let i = 2; usados.has(nombre.toLowerCase()); i++) nombre = `${m[1]} (${i})${m[2] || ""}`;
    const t = ahora();
    const ficha = { id: nuevoId(), nombre, archivo: nombre, carpeta: "", etiquetas: [], tamano: Number(tamano) || 0, creado: t, modificado: t };
    d.archivos.push(ficha);
    return ficha;
  }

  function buscarTodo(d, q) {
    const f = norm(String(q || "").trim());
    const si = (...textos) => !!f && norm(textos.filter(Boolean).join(" ")).includes(f);
    return {
      notas: d.notas.filter((n) => !n.archivada && si(n.titulo, n.texto, ...(n.etiquetas || []))),
      recordatorios: d.recordatorios.filter((r) => si(r.titulo, r.nota)),
      finanzas: d.finanzas.filter((m) => si(m.descripcion, m.categoria)),
      archivos: d.archivos.filter((a) => si(a.nombre, ...(a.etiquetas || []))),
    };
  }

  const resultado = (acc, id, titulo, detalle) =>
    `<div class="fila tocable" data-acc="${acc}" data-id="${esc(id)}"><div class="info"><b>${esc(titulo)}</b><span class="muted">${esc(detalle)}</span></div></div>`;

  function vistaBuscar(d, ctx) {
    const r = buscarTodo(d, ctx.qt);
    const grupos = [
      ["Ideas", r.notas.map((n) => resultado("nota-abrir", n.id, n.titulo || "Sin título", String(n.texto || "").slice(0, 60)))],
      ["Recordatorios", r.recordatorios.map((x) => resultado("rec-editar", x.id, x.titulo, `${x.fecha} ${x.hora || ""}`))],
      ["Finanzas", r.finanzas.map((x) => resultado("mov-editar", x.id, x.descripcion || x.categoria, `${x.fecha} · ${dinero(x.monto, ctx.moneda)}`))],
      ["Archivos", r.archivos.map((x) => resultado("archivo-abrir", x.id, x.nombre, tamano(x.tamano)))],
    ];
    const html = grupos.filter(([, l]) => l.length).map(([t, l]) => `<h2>${t}</h2>${l.slice(0, 30).join("")}`).join("");
    return `<h1>Buscar</h1><input class="buscar" data-in="buscar-todo" placeholder="Busca en todo NEXUS" value="${esc(ctx.qt || "")}" autocomplete="off">` +
      (html || vacio(ctx.qt ? "Sin resultados." : "Escribe para buscar ideas, recordatorios, gastos y archivos."));
  }

  function vistaDatos(d, ctx) {
    const hechos = d.recordatorios.filter((r) => r.completado).length;
    const pct = d.recordatorios.length ? Math.round((100 * hechos) / d.recordatorios.length) : 0;
    const partes = [["Ideas", d.notas.length, "#8a6cff"], ["Recordatorios", d.recordatorios.length, "#ff5c7a"], ["Movimientos", d.finanzas.length, "#3ddc97"], ["Archivos", d.archivos.length, "#6fa8ff"]];
    const total = partes.reduce((n, p) => n + p[1], 0) || 1;
    let desde = 0;
    const dona = partes.map(([, n, c]) => { const ini = desde; desde += (100 * n) / total; return `${c} ${ini}% ${desde}%`; }).join(",");
    const dias = [];
    for (let i = 13; i >= 0; i--) {
      const dia = sumarDias(ctx.hoy, -i);
      dias.push([d.notas, d.recordatorios, d.finanzas, d.archivos].reduce((n, l) => n + l.filter((x) => String(x.creado).slice(0, 10) === dia).length, 0));
    }
    const maximo = Math.max(...dias, 1);
    const gastos = {};
    for (const m of d.finanzas) if (m.tipo !== "ingreso" && String(m.fecha).startsWith(ctx.hoy.slice(0, 7))) gastos[m.categoria] = (gastos[m.categoria] || 0) + m.monto;
    const mayor = Math.max(...Object.values(gastos), 1);
    return `<h1>Estadísticas</h1><div class="tarjeta resumen"><div><span class="muted">Hechos</span><b class="verde">${pct}%</b></div><div><span class="muted">Ideas</span><b>${d.notas.length}</b></div><div><span class="muted">Archivos</span><b>${d.archivos.length}</b></div></div>` +
      `<h2>Actividad de 14 días</h2><div class="tarjeta barras">${dias.map((n) => `<i style="height:${Math.max(4, Math.round((100 * n) / maximo))}%"></i>`).join("")}</div>` +
      `<h2>Distribución</h2><div class="tarjeta dona-caja"><div class="dona" style="background:conic-gradient(${dona})"></div><div>${partes.map(([t, n, c]) => `<p><span style="color:${c}">●</span> ${t}: ${n}</p>`).join("")}</div></div>` +
      `<h2>Gastos del mes</h2>` + (Object.keys(gastos).length ? Object.entries(gastos).sort((x, y) => y[1] - x[1]).map(([c, v]) =>
        `<div class="tarjeta"><div class="barra"><span>${esc(c)}</span><b>${esc(dinero(v, ctx.moneda))}</b></div><div class="medidor"><i style="width:${Math.round((100 * v) / mayor)}%"></i></div></div>`).join("") : vacio("Sin gastos este mes."));
  }

  function vistaNovedades(lista) {
    return `<h1>Novedades</h1>` + ((lista || []).map((v) => `<div class="tarjeta"><b>v${esc(v.version)} · ${esc(v.titulo)}</b><p class="muted">${esc(v.fecha)}</p>${v.resumen.map((t) => `<p>• ${esc(t)}</p>`).join("")}</div>`).join("") || vacio("Sin novedades."));
  }

  function vistaAjustes(ctx) {
    const opciones = (lista, actual) => lista.map(([v, t]) => `<option value="${v}" ${v === actual ? "selected" : ""}>${t}</option>`).join("");
    return `<h1>Ajustes</h1><div class="tarjeta"><b>Moneda</b><p class="muted">Solo para este teléfono.</p><select data-in="moneda">${opciones(Object.keys(MONEDAS).map((m) => [m, m]), ctx.moneda)}</select></div>` +
      `<div class="tarjeta"><b>Tema</b><select data-in="tema">${opciones([["", "Según el teléfono"], ["oscuro", "Oscuro"], ["claro", "Claro"]], ctx.tema || "")}</select></div>` +
      `<div class="tarjeta"><b>Abrir en</b><select data-in="inicio">${opciones([["hoy", "Hoy"], ["ideas", "Ideas"], ["recordatorios", "Recordatorios"], ["finanzas", "Finanzas"], ["archivos", "Archivos"]], ctx.inicio || "hoy")}</select></div>` +
      `<div class="tarjeta"><b>Fondo y colores</b><p class="muted">Elige una imagen y la app toma sus colores.</p><input type="file" accept="image/*" data-in="fondo">` +
      (ctx.fondo ? `<button class="btn sec" data-acc="fondo-quitar">Quitar fondo</button>` : "") + `</div>`;
  }

  function vistaMas(d, ctx) {
    return `<h1>Más</h1><div class="mosaico">${[["buscar", "🔍", "Buscar"], ["datos", "📊", "Estadísticas"], ["novedades", "✨", "Novedades"], ["ajustes", "⚙️", "Ajustes"]]
      .map(([v, i, t]) => `<button class="tarjeta" data-acc="ir" data-id="${v}"><span>${i}</span>${t}</button>`).join("")}</div>${ctx.nativo ? vistaNativo(ctx) : ""}` +
      `<div class="tarjeta"><p><b>Sincronización</b></p><p class="muted">${esc(ctx.estado || "")}</p><button class="btn" data-acc="sync">Sincronizar ahora</button></div>` +
      `<div class="tarjeta"><p class="muted">${d.notas.length} ideas · ${d.recordatorios.length} recordatorios · ${d.finanzas.length} movimientos · ${d.archivos.length} archivos</p>` +
      `<button class="btn peligro" data-acc="desvincular">Cerrar sesión</button></div>`;
  }

  function vistaVincular(error) {
    const campo = (n, t, ph) => `<input name="${n}" type="${t}" placeholder="${ph}" autocapitalize="none" autocomplete="off" required>`;
    return `<div class="vincular"><img src="icon-192.png" alt="" width="110" height="110"><h1>NEXUS</h1><p class="muted">Entra con tu proyecto de Supabase.</p>` +
      `<form data-form="vincular">${campo("url", "url", "https://tu-proyecto.supabase.co")}${campo("clave", "text", "Llave anon / publishable")}` +
      `${campo("correo", "email", "Correo")}${campo("contrasena", "password", "Contraseña")}<button class="btn">Entrar</button></form>` +
      (error ? `<p class="aviso">${esc(error)}</p>` : "") + `</div>`;
  }

  return {
    ESQUEMA, COLECCIONES, CATEGORIAS, REPETICIONES, MONEDAS, nuevoId, ahora, fechaLocal, sumarDias, sumarMeses,
    proximaOcurrencia, dinero, leerMonto, vacios, normalizarDatos, crear, actualizar, borrar, completarRecordatorio,
    fusionar, norm, bucket, resumenSemana, resumenMes, fechaLarga, esc, listaNotas, vistaHoy, vistaIdeas, vistaNota,
    vistaRecordatorios, vistaFinanzas, vistaMas, vistaVincular, vistaArchivos, vistaArchivo, filtrarArchivos, tipoArchivo, tamano,
    FILTROS_ARCHIVO, idAviso, avisosPendientes, compararVersiones, elegirApk, vistaNativo, nuevoArchivo, buscarTodo, vistaBuscar, vistaDatos, vistaNovedades, vistaAjustes, montoEditable, colorPrincipal, temaDe, luminancia,
  };
});

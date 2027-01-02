/* Cliente de Supabase del teléfono. */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica(require("./nucleo.js"));
  else raiz.NexusNube = fabrica(raiz.Nexus);
})(this, function (N) {
  "use strict";
  const ES_IMAGEN = /\.(png|jpe?g|gif|bmp|webp)$/i;

  function validarUrl(u) {
    const url = String(u || "").trim().replace(/\/+$/, "");
    if (/^https:\/\/[^\s/]+/.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) return url;
    throw new Error("La dirección debe empezar por https://");
  }

  function estable(v) {
    if (Array.isArray(v)) return "[" + v.map(estable).join(",") + "]";
    if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + estable(v[k])).join(",") + "}";
    return JSON.stringify(v === undefined ? null : v);
  }

  function canonico(p) {
    const o = { moneda: p.moneda || "MXN" };
    for (const k of N.COLECCIONES) o[k] = (p[k] || []).slice().sort((a, b) => (a.id < b.id ? -1 : 1));
    o.borrados = (p.borrados || []).slice().sort((a, b) => (a.tipo + a.id < b.tipo + b.id ? -1 : 1));
    return estable(o);
  }

  function huella(p) {
    const t = canonico(p);
    return N.idAviso(t) + ":" + t.length;
  }

  function clave(nombre) {
    if (/^[A-Za-z0-9_ .\-()'!*&$@=;:+,]+$/.test(nombre) && !nombre.startsWith("u8-")) return nombre;
    const m = /^(.*)\.([A-Za-z0-9]{1,8})$/.exec(nombre);
    const hex = Array.from(new TextEncoder().encode(m ? m[1] : nombre), (b) => b.toString(16).padStart(2, "0")).join("");
    return "u8-" + hex + (m ? "." + m[2] : "");
  }

  function rutaMedio(usuario, tipo, nombre, ancho) {
    const carpeta = tipo === "imagen" ? "imagenes" : "archivos";
    if (ancho && Number(ancho) <= 900 && ES_IMAGEN.test(nombre)) return `${usuario}/miniaturas/${clave(`${carpeta}-${nombre}.jpg`)}`;
    return `${usuario}/${carpeta}/${clave(nombre)}`;
  }

  function crear({ url, clave, refresh = "", usuario = "", pedirRed }) {
    const base = validarUrl(url);
    const red = pedirRed || ((u, o) => fetch(u, o));
    const clave_ = clave;
    const s = { url: base, clave: clave_, refresh, usuario, token: "", expira: 0, alRenovar: null };

    async function pedir(metodo, ruta, cuerpo, cabeceras) {
      const headers = Object.assign({ apikey: clave, "Content-Type": "application/json" }, cabeceras || {});
      if (s.token) headers.Authorization = "Bearer " + s.token;
      let r;
      try { r = await red(base + ruta, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }); }
      catch (e) { throw Object.assign(new Error("Sin conexión."), { sinRed: true }); }
      return r;
    }

    async function json(metodo, ruta, cuerpo, cabeceras, correctos) {
      if (s.token && Date.now() >= s.expira) await renovar();
      let r = await pedir(metodo, ruta, cuerpo, cabeceras);
      if ((r.status === 401 || r.status === 403) && s.token) { await renovar(); r = await pedir(metodo, ruta, cuerpo, cabeceras); }
      if (r.status === 404 && ruta.includes("nexus_estado")) throw new Error("Falta ejecutar supabase/nexus.sql en tu proyecto.");
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error("Sesión no válida."), { sesion: true });
      if (!(correctos || [200, 201]).includes(r.status)) throw new Error("Supabase respondió con un error (" + r.status + ").");
      return { status: r.status, cuerpo: r.status === 409 ? null : await r.json() };
    }

    const renovar = () => sesion("refresh_token", { refresh_token: s.refresh });

    async function sesion(tipo, cuerpo) {
      const r = await pedir("POST", "/auth/v1/token?grant_type=" + tipo, cuerpo);
      if ([400, 401, 422].includes(r.status))
        throw Object.assign(new Error(tipo === "password" ? "Correo o contraseña incorrectos." : "La sesión caducó: vuelve a entrar."), { sesion: true });
      if (r.status !== 200) throw new Error("No se pudo iniciar sesión (" + r.status + ").");
      const d = await r.json();
      s.token = d.access_token; s.refresh = d.refresh_token; s.usuario = d.user.id;
      s.expira = Date.now() + ((d.expires_in || 3600) - 120) * 1000;
      if (s.alRenovar) s.alRenovar();
    }

    return Object.assign(s, {
      iniciar: (correo, contrasena) => sesion("password", { email: String(correo).trim(), password: contrasena }),
      renovar,
      async leerVersion() {
        const { cuerpo } = await json("GET", "/rest/v1/nexus_estado?select=version");
        return cuerpo.length ? cuerpo[0].version : null;
      },
      async leer() {
        const { cuerpo } = await json("GET", "/rest/v1/nexus_estado?select=datos,version");
        return cuerpo.length ? cuerpo[0] : null;
      },
      async insertar(datos) {
        const { status } = await json("POST", "/rest/v1/nexus_estado", { datos, version: 1 }, { Prefer: "return=representation" }, [201, 409]);
        return status === 201;
      },
      async actualizar(datos, version) {
        const { cuerpo } = await json("PATCH", "/rest/v1/nexus_estado?version=eq." + Number(version),
          { datos, version: Number(version) + 1, actualizado: N.ahora() }, { Prefer: "return=representation" }, [200]);
        return cuerpo.length > 0;
      },
      async subir(ruta, contenido, tipo) {
        if (s.token && Date.now() >= s.expira) await renovar();
        const url = base + "/storage/v1/object/nexus/" + ruta.split("/").map(encodeURIComponent).join("/");
        const enviar = () => red(url, { method: "POST", body: contenido,
          headers: { apikey: clave_, Authorization: "Bearer " + s.token, "Content-Type": tipo || "application/octet-stream", "x-upsert": "true" } });
        let r = await enviar();
        if (r.status === 401 || r.status === 403) { await renovar(); r = await enviar(); }
        if (r.status !== 200 && r.status !== 201) throw new Error("No se pudo subir (" + r.status + ").");
      },
      async firmar(rutas) {
        const { cuerpo } = await json("POST", "/storage/v1/object/sign/nexus", { expiresIn: 600, paths: rutas });
        const salida = {};
        for (const x of cuerpo) if (x.signedURL) salida[x.path] = base + "/storage/v1" + x.signedURL;
        return salida;
      },
    });
  }

  async function sincronizar(nube, datos, meta) {
    let actual = datos;
    for (let intento = 0; intento < 5; intento++) {
      const moneda = meta.moneda || "MXN";
      const local = Object.assign({}, actual, { moneda, version: N.ESQUEMA });
      const version = await nube.leerVersion();
      if (version !== null && version === meta.version && huella(local) === meta.huella) return { datos: actual, meta };
      if (version === null) {
        if (await nube.insertar(local)) return { datos: actual, meta: { ...meta, version: 1, huella: huella(local) } };
        continue;
      }
      const fila = await nube.leer();
      const fusion = N.fusionar(actual, fila.datos);
      const nuevaMoneda = fila.datos.moneda || moneda;
      const paquete = Object.assign({}, fusion, { moneda: nuevaMoneda, version: N.ESQUEMA });
      let v = fila.version;
      if (canonico(paquete) !== canonico(Object.assign(N.normalizarDatos(fila.datos), { moneda: nuevaMoneda }))) {
        if (!(await nube.actualizar(paquete, fila.version))) { actual = fusion; continue; }
        v += 1;
      }
      return { datos: fusion, meta: { ...meta, version: v, huella: huella(paquete), moneda: nuevaMoneda } };
    }
    throw new Error("Otro dispositivo está sincronizando; inténtalo de nuevo.");
  }

  return { validarUrl, canonico, huella, clave, rutaMedio, crear, sincronizar };
});

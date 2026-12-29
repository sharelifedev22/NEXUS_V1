# App de NEXUS para Android

Es una app instalable de verdad (un archivo `.apk`), con **avisos de recordatorios en el teléfono** aunque la app esté
cerrada, y que **te avisa cuando hay una versión nueva** cada vez que la abres. La compila GitHub por ti, gratis.

Antes prepara Supabase (`supabase/LEEME.md`), porque la app se sincroniza con él.

## Preparar GitHub (una sola vez)

1. **Crea un repositorio público** en GitHub (por ejemplo, `nexus`). Público es necesario para que la app pueda
   descargar sus propias actualizaciones. Tus datos nunca se suben: el archivo `.gitignore` los excluye (notas,
   archivos, copias, llaves y contraseñas).
2. **Sube el proyecto.** Lo más fácil es **GitHub Desktop**: *File → Add local repository* (elige la carpeta de NEXUS)
   → *Publish repository*. Comprueba que NO aparezcan `nexus_data.json`, `nexus_files` ni `imagenes` en la lista de cambios.
3. **Crea tu llave de firma** (Android solo instala actualizaciones firmadas con la misma llave de siempre).
   En la carpeta de NEXUS ejecuta:
   ```
   pip install cryptography
   python herramientas/crear_llave_android.py
   ```
   Se crean dos archivos: `nexus-llave.p12` (**guárdala en un lugar seguro, no la subas ni la compartas**; si la pierdes,
   habrá que desinstalar la app y volver a instalarla) y `nexus-llave-secretos.txt`.
4. **Guarda dos secretos en GitHub:** en tu repositorio, *Settings → Secrets and variables → Actions → New repository
   secret*. Crea `ANDROID_KEYSTORE_PASSWORD` y `ANDROID_KEYSTORE_BASE64` con los valores de
   `nexus-llave-secretos.txt`. Después **borra ese archivo**.

## Compilar la app

1. En tu repositorio, pestaña **Actions** → **Compilar app Android** → **Run workflow**.
2. Escribe la versión: **1.0.0** la primera vez. Tarda unos 10 minutos.
3. Cuando termine con una palomita verde, ve a **Releases** (columna derecha del repositorio): ahí está
   `NEXUS-1.0.0.apk`.

## Instalarla en el teléfono

1. En el teléfono abre la página de **Releases** de tu repositorio con Chrome y toca el archivo `.apk`.
2. Android pedirá permiso para «instalar apps desconocidas» desde Chrome: actívalo, vuelve y toca **Instalar**.
3. Abre NEXUS: escribe la **URL** y la **llave anon** de tu proyecto de Supabase, tu **correo** y tu **contraseña**.
4. Cuando pregunte, **permite las notificaciones**. En *Más* verás «Avisos de recordatorios: Activados ✓».

## Actualizaciones

* Cuando quieras publicar una versión nueva, repite *Compilar app Android* con un número más alto (1.0.1, 1.1.0…).
* La próxima vez que abras la app te aparecerá **«Hay una versión nueva»**. Pulsa *Actualizar ahora*: se descarga el
  `.apk` y Android te pide confirmar la instalación (Android no permite instalar en silencio; es un toque). Tus datos
  se conservan.
* También puedes ir a *Más → Buscar actualización*.

## Cosas que conviene saber

* Los avisos se programan en el teléfono para los próximos 60 días y se actualizan cada vez que cambias algo o abres
  la app. Los recordatorios sin hora avisan a las 09:00.
* Si Android recorta los avisos para ahorrar batería, en *Ajustes → Aplicaciones → NEXUS → Batería* elige «Sin restricciones».
* El teléfono ve tus archivos en solo lectura; se añaden y organizan desde la PC.

## Si la compilación falla

Entra a la ejecución fallida (Actions → la que tiene la ✗), abre el paso en rojo y copia las últimas líneas del
mensaje. El script de preparación dice qué archivo y qué le falta cuando la plantilla de Android cambia.

"""Prepara el proyecto Android para compilar."""

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent.parent
PERMISOS = ("INTERNET", "POST_NOTIFICATIONS", "SCHEDULE_EXACT_ALARM", "USE_EXACT_ALARM", "RECEIVE_BOOT_COMPLETED", "VIBRATE", "WAKE_LOCK")


class ErrorPreparar(Exception):
    pass


def codigo_de_version(version):
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", str(version).strip())
    if not m or int(m.group(2)) > 99 or int(m.group(3)) > 99:
        raise ErrorPreparar(f"La versión debe tener tres números (como 1.0.0, con el 2.º y el 3.º menores de 100): «{version}»")
    a, b, c = (int(x) for x in m.groups())
    return a * 10000 + b * 100 + c


def copiar_web(repo, raiz=None):
    raiz = raiz or RAIZ
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/(?!\.{1,2}$)[\w.-]{1,100}", str(repo)):
        raise ErrorPreparar(f"El repositorio debe tener la forma usuario/nombre: «{repo}»")
    origen, destino = raiz / "movil", raiz / "android-app" / "www"
    if destino.exists():
        shutil.rmtree(destino)
    shutil.copytree(origen, destino, ignore=shutil.ignore_patterns("sw.js"))
    (destino / "nativo-config.js").write_text(f"window.NEXUS_NATIVO = {{ repo: {json.dumps(repo)} }};\n", encoding="utf-8")
    return destino


def parchear_manifest(ruta):
    texto = Path(ruta).read_text(encoding="utf-8")
    if "<application" not in texto:
        raise ErrorPreparar(f"{ruta}: no encuentro <application> (¿cambió la plantilla de Capacitor?)")
    faltan = [p for p in PERMISOS if f"android.permission.{p}" not in texto]
    if faltan:
        lineas = "".join(f'    <uses-permission android:name="android.permission.{p}" />\n' for p in faltan)
        texto = texto.replace("<application", lineas + "    <application", 1)
        Path(ruta).write_text(texto, encoding="utf-8")
    return faltan


def parchear_version(ruta, nombre, codigo):
    texto = Path(ruta).read_text(encoding="utf-8")
    texto, n1 = re.subn(r'(versionCode)(\s*=?\s*)\d+', rf"\g<1>\g<2>{codigo}", texto, count=1)
    texto, n2 = re.subn(r'(versionName)(\s*=?\s*)"[^"]*"', rf'\g<1>\g<2>"{nombre}"', texto, count=1)
    if not (n1 and n2):
        raise ErrorPreparar(f"{ruta}: no encuentro versionCode/versionName (¿cambió la plantilla de Capacitor?)")
    Path(ruta).write_text(texto, encoding="utf-8")


def preparar_android(version, raiz=None):
    raiz = raiz or RAIZ
    proyecto = raiz / "android-app" / "android" / "app"
    manifiesto, gradle = proyecto / "src" / "main" / "AndroidManifest.xml", proyecto / "build.gradle"
    for ruta in (manifiesto, gradle):
        if not ruta.exists():
            raise ErrorPreparar(f"No existe {ruta}. ¿Se ejecutó antes `npx cap add android`?")
    codigo = codigo_de_version(version)
    parchear_manifest(manifiesto)
    parchear_version(gradle, version, codigo)
    recursos = raiz / "android-app" / "recursos" / "res"
    if not recursos.is_dir():
        raise ErrorPreparar(f"Faltan los iconos en {recursos} (ejecuta herramientas/generar_iconos_android.py)")
    shutil.copytree(recursos, proyecto / "src" / "main" / "res", dirs_exist_ok=True)
    return codigo


def main(argv=None):
    ap = argparse.ArgumentParser(description="Prepara el proyecto de Android")
    sub = ap.add_subparsers(dest="orden", required=True)
    w = sub.add_parser("web")
    w.add_argument("--repo", required=True)
    a = sub.add_parser("android")
    a.add_argument("--version", required=True)
    args = ap.parse_args(argv)
    try:
        if args.orden == "web":
            print("Web copiada en", copiar_web(args.repo))
        else:
            print("Proyecto ajustado. versionCode =", preparar_android(args.version))
    except ErrorPreparar as e:
        print("ERROR:", e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

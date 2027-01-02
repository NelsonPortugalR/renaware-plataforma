"""Lee el PDF semanal «COMISIONES POR FACTURAR SEM NN/AAAA» y deja lista la consulta que lo carga.

Uso:  python3 -I leer_fpd.py FPD.pdf [carpeta_salida]

Escribe cargar.sql: una sola consulta, `select fact__cargar_fpd(<filas>, <huella>)`, que se corre tal cual en la base.
La huella (md5 de las filas) evita cargar una copia incompleta o con un número cambiado. Lo demás lo hace la base: compara con el
PDF anterior, se detiene si cambió un monto o si desaparecen demasiadas, da por facturadas las que ya no están, agrega las nuevas
y dice qué cambió. Aquí no hay ningún dato de nadie: el PDF y lo que sale de él se quedan en la carpeta de trabajo.

El texto del PDF viene desordenado: nombres partidos en dos líneas, el RUC pegado al nombre y el «0» de la columna zona pegado al
apellido. Por eso cada fila se comprueba con ingreso + IGV = total: si una no cuadra, no se escribe nada.
"""
import hashlib, os, re, subprocess, sys

# RUC: 10 persona natural; 15, 16 y 17, persona natural con otro documento; 20, empresa.
RUC = r"(?<!\d)((?:10|15|16|17|20)\d{9})(?!\d)"
NUM = re.compile(r"\d{1,3}(?:,\d{3})*\.\d{2}")
INICIO = re.compile(r"^\s*WV08\s+(\d+)\s+(\d{1,2})/(\d{2})\b(.*)$")
TITULO = re.compile(r"COMISIONES POR FACTURAR\s+SEM\.?\s*(\d{1,2})/(\d{4})")
LET = "A-Za-zÑÁÉÍÓÚÜñáéíóúü"


def texto(pdf):
    return subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout


def limpio(t):
    """El nombre, sin RUC ni el 0 de la zona: «0QUISPE», «PEREZ0LOPEZ» o «LOPEZ0»."""
    t = re.sub(RUC, " ", t)
    t = re.sub(r"(?<=[%s])0\b" % LET, "", t)
    t = re.sub(r"(?:^|\s)0(?=\s|$)", " ", t)
    t = re.sub(r"(?<=[%s])0(?=[%s])" % (LET, LET), " ", t)
    t = re.sub(r"(?:^|(?<=\s))0(?=[%s])" % LET, "", t)
    return re.sub(r"[|\s]+", " ", t).strip()[:120]


def filas_de(txt):
    recs, cur = [], None
    for ln in txt.split("\n"):
        m = INICIO.match(ln)
        if m:
            cur = [m.group(1), int(m.group(2)), m.group(3), m.group(4)]
            recs.append(cur)
        elif cur is not None and not re.search(r"COMISIONES POR FACTURAR|DIVISION\s+CODIGO", ln):
            cur[3] += " " + ln
    filas, malas = [], []
    for cod, sem, anio, resto in recs:
        ns = NUM.findall(resto)
        if len(ns) < 3:
            malas.append("%s semana %d: faltan montos" % (cod, sem))
            continue
        neto, igv, total = [round(float(x.replace(",", "")), 2) for x in ns[-3:]]
        if abs(round(neto + igv, 2) - total) > 0.011:
            malas.append("%s semana %d: ingreso + IGV no da el total" % (cod, sem))
        for x in ns[-3:]:
            resto = resto.replace(x, " ")
        ruc = re.findall(RUC, resto)
        filas.append("%s|%02d|%s|%.2f|%.2f|%.2f|%s|%s" % (cod, sem, anio, neto, igv, total, ruc[0] if ruc else "", limpio(resto)))
    dobles = [k for k in {tuple(f.split("|")[:3]) for f in filas} if sum(f.startswith("|".join(k) + "|") for f in filas) > 1]
    return filas, malas + ["%s semana %s sale dos veces" % (k[0], k[1]) for k in dobles]


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    txt, sal = texto(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "."
    m = TITULO.search(txt)
    if not m:
        sys.exit("ALTO: no encuentro el título «COMISIONES POR FACTURAR SEM NN/AAAA». No se sabe de qué semana es.")
    filas, malas = filas_de(txt)
    if malas or not filas:
        sys.exit("ALTO: " + ("; ".join(malas) or "no encuentro ninguna comisión en el PDF") + ".")
    cuerpo = "\n".join(["FPD|%d|%s" % (int(m.group(1)), m.group(2))] + filas)
    if "$fpd$" in cuerpo:
        sys.exit("ALTO: el texto del PDF trae un símbolo raro.")
    os.makedirs(sal, exist_ok=True)
    ruta = os.path.join(sal, "cargar.sql")
    with open(ruta, "w", encoding="utf-8") as f:
        f.write("select fact__cargar_fpd($fpd$%s$fpd$, '%s');\n" % (cuerpo, hashlib.md5(cuerpo.encode("utf-8")).hexdigest()))
    print("Semana %s/%s: %d comisiones de %d personas, S/ %.2f sin IGV." % (
        m.group(1), m.group(2), len(filas), len({f.split("|")[0] for f in filas}), sum(float(f.split("|")[3]) for f in filas)))
    print("Consulta lista en %s (%d caracteres)." % (ruta, os.path.getsize(ruta)))

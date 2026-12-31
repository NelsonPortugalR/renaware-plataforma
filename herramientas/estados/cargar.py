#!/usr/bin/env python3
"""Carga un calendario de fotos y videos en «Redes sociales» (Entrenamientos › Consigue citas).

Parte del paquete de estados del equipo, que se arma en el repositorio leads-flujo (motor-comercial/tools/estados/equipo):
  PLAN    plan.json: una fila por turno, {date, at, n, id}
  BANCO   la carpeta con banco.json, cada pieza y su miniatura (<id>.mini.jpg)
  CARPETA la carpeta del bucket «entrenamientos» para esta carga: el id de una fila nueva de ent_subidas, que vale 30
          minutos (insert into ent_subidas default values returning id)

  python3 herramientas/estados/cargar.py PLAN BANCO CARPETA --cambiadas DIR --desde 2026-12-29 --subir --sql carga.sql

--cambiadas  carpeta con las piezas que para el equipo van distintas de las de Nelson (los saludos, sin su firma)
--desde      no carga los turnos anteriores a esa fecha
--ya         ids ya cargados en un mes anterior, separados por comas: no se vuelven a subir ni se cambia su archivo
--subir      sube los archivos y comprueba cada uno bajándolo; sin esto, solo escribe el SQL
--sql        dónde escribir el SQL que llena ent_estados_piezas y ent_estados_dias (se corre después de subir)
"""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

SB = 'https://kiexpdaaoegbtesqmaff.supabase.co'
LLAVE = 'sb_publishable_pftOAOUR51_Q5gq-Qqra-g_cc0rzhth'          # la llave publicable, la misma de las páginas
ETIQUETA = {'tip': 'Tip', 'producto': 'Producto', 'video': 'Video', 'receta': 'Receta', 'evento': 'Invitación', 'saludo': 'Saludo'}
# El título que ve la asesora, cuando el de la pieza no dice bien de qué día o de qué trata.
TITULO = {'flyer-pachamanca': 'Taller Pachamanca a la Olla', 'evento-taller-previa': 'Taller de cocina del miércoles',
          'evento-taller-hoy': 'Hoy hay taller de cocina', 'evento-charla-previa': 'Charla de la oportunidad del viernes',
          'evento-charla-hoy': 'Hoy es la charla de la oportunidad', 'tip-estrenar': 'Ollas nuevas: el primer lavado'}
TIPO = {'jpg': 'image/jpeg', 'mp4': 'video/mp4'}

a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
a.add_argument('plan'); a.add_argument('banco'); a.add_argument('carpeta')
a.add_argument('--cambiadas'); a.add_argument('--desde', default=''); a.add_argument('--ya', default='')
a.add_argument('--subir', action='store_true'); a.add_argument('--sql', default='carga.sql')
a = a.parse_args()
assert re.fullmatch(r'[0-9a-f-]{36}', a.carpeta), 'CARPETA no es un id'

banco = {p['id']: p for p in json.load(open(os.path.join(a.banco, 'banco.json'), encoding='utf-8'))['piezas']}
turnos = [t for t in json.load(open(a.plan, encoding='utf-8')) if t['date'] >= a.desde]
ya = {x.strip() for x in a.ya.split(',') if x.strip()}
usadas = sorted({t['id'] for t in turnos})

def local(nombre):                                                 # la versión del equipo, si la hay; si no, la del banco
    if a.cambiadas and os.path.exists(os.path.join(a.cambiadas, nombre)): return os.path.join(a.cambiadas, nombre)
    return os.path.join(a.banco, nombre)
def archivos(i): return [banco[i]['archivo'], i + '.mini.jpg']
def ext(n): return n.rsplit('.', 1)[1].lower()

piezas, archivos_mal = [], []
for i in usadas:
    p = banco[i]; f = local(p['archivo'])
    if not os.path.exists(f) or not os.path.exists(local(i + '.mini.jpg')): archivos_mal.append(i); continue
    propia = a.cambiadas and f.startswith(a.cambiadas)
    if not propia and hashlib.sha256(open(f, 'rb').read()).hexdigest() != p['sha256']: archivos_mal.append(i + ' (no es la aprobada)'); continue
    promo = re.fullmatch(r'promo-0*(\d+)', i)
    piezas.append({'id': i, 'etiqueta': 'Promoción · Especial ' + promo[1] if promo else ETIQUETA[p['tipo']], 'formato': p['formato'],
                   'titulo': TITULO.get(i, p['titulo']), 'texto': p.get('texto') or None, 'archivo': p['archivo'], 'mini': i + '.mini.jpg',
                   'content_type': TIPO[ext(p['archivo'])], 'bytes': os.path.getsize(f), 'segundos': p.get('seg')})
if archivos_mal: sys.exit('Faltan o no coinciden: ' + ', '.join(archivos_mal))

def subir(nombre):
    f, url = local(nombre), f'{SB}/storage/v1/object/entrenamientos/{a.carpeta}/{nombre}'
    r = subprocess.run(['curl', '-sS', '-X', 'POST', url, '-H', 'apikey: ' + LLAVE, '-H', 'Authorization: Bearer ' + LLAVE,
                        '-H', 'Content-Type: ' + TIPO[ext(nombre)], '-H', 'cache-control: max-age=604800', '-H', 'x-upsert: false',
                        '--data-binary', '@' + f, '-w', '\n%{http_code}'], capture_output=True, text=True)
    cod = r.stdout.rsplit('\n', 1)[-1]
    if cod != '200' and 'Duplicate' not in r.stdout: return nombre, 'no subió: ' + (r.stdout + r.stderr)[:200]
    with tempfile.NamedTemporaryFile() as t:                       # se baja por su dirección pública y se compara
        v = subprocess.run(['curl', '-sS', '-o', t.name, '-w', '%{http_code} %{content_type}', f'{SB}/storage/v1/object/public/entrenamientos/{a.carpeta}/{nombre}'], capture_output=True, text=True)
        if v.stdout != '200 ' + TIPO[ext(nombre)]: return nombre, 'al bajarlo: ' + v.stdout + v.stderr[:200]
        if open(t.name, 'rb').read() != open(f, 'rb').read(): return nombre, 'lo que quedó no es igual'
    return nombre, None
if a.subir:
    lista = [n for i in usadas if i not in ya for n in archivos(i)]
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(subir, lista))
    mal = [r for r in res if r[1]]
    print(f'{len(res) - len(mal)} de {len(lista)} archivos subidos y comprobados', file=sys.stderr)
    if mal: sys.exit('\n'.join(f'{n}: {m}' for n, m in mal))

# El SQL, corto para poder pegarlo: las piezas como [id, etiqueta, formato, título, texto, bytes, segundos] y cada día como
# "fecha": "hora pieza, hora pieza, hora pieza". La ruta de cada archivo sale de la carpeta, el id y el formato.
nuevas = [p for p in piezas if p['id'] not in ya]
for p in nuevas: assert p['archivo'] == p['id'] + ('.jpg' if p['formato'] == 'foto' else '.mp4'), p['archivo']
dias = {}
for t in sorted(turnos, key=lambda t: (t['date'], t['n'])): dias.setdefault(t['date'], []).append((t['n'], t['at'] + ' ' + t['id']))
for d, l in dias.items(): assert [n for n, _ in l] == list(range(l[0][0], l[0][0] + len(l))), d      # sin huecos en medio
def sql(x): return json.dumps(x, ensure_ascii=False, separators=(',', ':')).replace("'", "''")
filas = ',\n'.join(sql([p[k] for k in ('id', 'etiqueta', 'formato', 'titulo', 'texto', 'bytes', 'segundos')]) for p in nuevas)
fechas = ',\n'.join(sql(d) + ':' + sql([l[0][0], ', '.join(x for _, x in l)]) for d, l in dias.items())
open(a.sql, 'w', encoding='utf-8').write(f"""do $carga$
declare v_carpeta text := '{a.carpeta}';     -- la carpeta de esta carga en el bucket «entrenamientos»
begin
  insert into ent_estados_piezas (id, etiqueta, formato, titulo, texto, bytes, segundos, ruta, mini, content_type)
  select p->>0, p->>1, p->>2, p->>3, p->>4, (p->>5)::bigint, (p->>6)::numeric,
         v_carpeta || '/' || (p->>0) || case p->>2 when 'foto' then '.jpg' else '.mp4' end, v_carpeta || '/' || (p->>0) || '.mini.jpg',
         case p->>2 when 'foto' then 'image/jpeg' else 'video/mp4' end
    from jsonb_array_elements('[
{filas}]'::jsonb) p
  on conflict (id) do update set etiqueta = excluded.etiqueta, formato = excluded.formato, titulo = excluded.titulo, texto = excluded.texto, ruta = excluded.ruta,
    mini = excluded.mini, content_type = excluded.content_type, bytes = excluded.bytes, segundos = excluded.segundos, actualizado_en = now();
  -- cada día: [el número del primer turno, "hora pieza, hora pieza, hora pieza"]
  insert into ent_estados_dias (fecha, orden, hora, pieza_id)
  select d.key::date, (d.value->>0)::int + t.i - 1, split_part(t.x, ' ', 1)::time, split_part(t.x, ' ', 2)
    from jsonb_each('{{
{fechas}}}'::jsonb) d, lateral regexp_split_to_table(d.value->>1, ', ') with ordinality t(x, i)
  on conflict (fecha, orden) do update set hora = excluded.hora, pieza_id = excluded.pieza_id, activo = true;
end $carga$;
""")
print(f'{len(nuevas)} piezas, {len(turnos)} turnos, del {min(dias)} al {max(dias)}', file=sys.stderr)

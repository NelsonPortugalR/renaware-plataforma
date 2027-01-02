# Pruebas de la plataforma de asesores (public/asesores/index.html: inicio, buscador, zonas, Empiece Ya, premios,
# Nivel Cero, entrenamientos, listas y horario; y el modo oficina) en un Chromium real con un Supabase simulado.
# Correr: python3 pruebas/prueba_asesores.py [carpeta_capturas]
# Necesita playwright (pip install playwright && playwright install chromium) o un Chrome instalado.
import json, os, sys, threading, http.server, socketserver, functools, re
from playwright.sync_api import sync_playwright

RAIZ = os.path.join(os.path.dirname(__file__), '..', 'public')
SB = 'https://kiexpdaaoegbtesqmaff.supabase.co'
SITIO = 'https://renaware-plataforma.nelson1614.workers.dev'
CAPTURAS = sys.argv[1] if len(sys.argv) > 1 else None
fallas = 0

def ok(c, t):
    global fallas
    print(('✔ ' if c else '✗ ') + t)
    if not c: fallas += 1

# ---------- servidor estático ----------
class Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
handler = functools.partial(Silencioso, directory=RAIZ)
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
PUERTO = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

# ---------- Supabase simulado ----------
CUENTAS = {'hay': True}      # la categoría «Números de cuenta» de Listas (id «cuentas»), como quedó en la base el 19/11/2026
CUENTAS_TXT = ('A nombre de RENA WARE DEL PERÚ S.A.\n'
               'BCP · Cuenta corriente: 193-0714516-0-32\nBCP · CCI: 002-193-000714516032-16\n'
               'Interbank · Cuenta: 164-3001186510\nInterbank · CCI: 003-164-003001186510-19\n'
               'BBVA · Cuenta corriente: 0011-0910-01-00004302\nBBVA · CCI: 011-910-000100004302-74')
def cat_cuentas():
    return {'id': 'cuentas', 'nombre': 'Números de cuenta', 'descripcion': 'Las cuentas de Rena Ware.', 'orden': 4, 'roles': ['admin', 'asistente', 'asesor'], 'activo': True, 'documentos': [
        {'id': 'd9', 'clave': 'cuentas-rena-ware', 'titulo': 'Cuentas de Rena Ware', 'descripcion': CUENTAS_TXT, 'audiencia': 'cliente', 'roles': ['admin', 'asistente', 'asesor'], 'orden': 1, 'activo': True,
         'vigente': {'id': 'v9', 'version': 1, 'ruta': SITIO + '/archivos/cuentas-rena-ware.jpg', 'archivo': 'Cuentas Rena Ware.jpg', 'bytes': 90366, 'content_type': 'image/jpeg', 'paginas': None,
                     'portada': SITIO + '/archivos/cuentas-rena-ware-portada.jpg', 'nota': None, 'vigente_desde': None, 'vigente_hasta': None, 'creado_en': '2026-11-19T14:30:00Z'}, 'versiones': []}]}
PNG = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000' '1f15c4890000000d49444154789c636000020000050001e2' '26059b0000000049454e44ae426082')
LECCION_CIRCULO = '1073598c-ba3f-4ced-a397-8a99ee4e4680'     # «Círculo de influencia»: el id que lleva public/lecciones/circulo-de-influencia/
# «Redes sociales» (30/12/2026): tres piezas por día desde 35 días antes de hoy hasta el 30 de noviembre. Como la función de la
# base, a la asesora le manda los últimos 30 días, hoy y los próximos 3; a la oficina, todo. «ahora» es la hora de Lima.
ESTADOS = {'hay': False, 'modo': 'normal', 'ahora': '07:40'}      # modo: normal | falla | acabado | una (hoy va una sola) | demas (la base manda más días de la cuenta)
CARPETA_E = '22222222-3333-4444-8555-666666666666'
def estados(rol):
    import datetime
    hoy = datetime.date(2026, 11, 4); dias = []
    for n in range(-35, 27):
        if ESTADOS['modo'] == 'acabado' and n >= 0: continue
        if rol != 'admin' and not (-30 <= n <= (20 if ESTADOS['modo'] == 'demas' else 3)): continue
        def pieza(i, hora, clave, etiqueta, formato, tit, txt):
            ext = 'mp4' if formato == 'video' else 'jpg'
            return {'n': i, 'hora': hora, 'id': f'{clave}{n}', 'etiqueta': etiqueta, 'formato': formato, 'titulo': tit, 'texto': txt, 'ruta': f'{CARPETA_E}/{clave}{n}.{ext}', 'mini': f'{CARPETA_E}/{clave}{n}.mini.jpg',
                    'content_type': 'video/mp4' if formato == 'video' else 'image/jpeg', 'bytes': 1500000 if formato == 'video' else 250000, 'segundos': 45.5 if formato == 'video' else None}
        ps = [pieza(1, '08:00', 'rec', 'Receta', 'video', 'Cerdo con ciruelas', 'Para preparar en casa.'), pieza(2, '13:00', 'promo', 'Promoción · Especial 2', 'foto', 'Juego Gourmet + cocina de inducción', '¿Te interesa? Escríbeme.'),
              pieza(3, '19:30', 'tip', 'Tip', 'foto', '¿Se te quemó la olla?', None)]
        dias.append({'fecha': (hoy + datetime.timedelta(days=n)).isoformat(), 'piezas': ps[:1] if n == 2 or (n == 0 and ESTADOS['modo'] == 'una') else ps})      # el viernes 6, una sola
    return {'hoy': '2026-11-04', 'ahora': ESTADOS['ahora'], 'adelante': 3, 'dias': dias}
# Los repuestos de cada producto (31/12/2026), como los manda ent_catalogo. Los precios son inventados.
FOTOS_R = 'https://renaware-peru.nelson1614.workers.dev/promociones/'
def catalogo(lista, secciones):
    pieza = lambda cod, nom, precio, sub=None: {'codigo': cod, 'nombre': nom, 'sub': sub, 'precio': precio, 'foto': FOTOS_R + cod + '.webp'}
    todo = {'repuestos': {
        'Filtros de agua': [
            {'grupo': 'Aqua Nano CTU-500', 'nota': 'Modelo sobre el mostrador.', 'equipos': [{'foto': FOTOS_R + 'eq-ctu.webp', 'nombre': 'Aqua Nano CTU-500'}],
             'filas': [pieza('000096', 'PRE FILTRO EM PARA AQUA NANO', 100, 'Cartuchos de cambio'), pieza('30311', 'Base superior', 12.5, 'Repuestos del equipo'), pieza('30123', 'Válvula chorro / lluvia', 1250, 'Repuestos del equipo')]},
            {'grupo': 'Botella filtrante', 'nota': None, 'equipos': [{'foto': FOTOS_R + 'eq-b1.webp', 'nombre': 'Actual'}, {'foto': FOTOS_R + 'eq-b2.webp', 'nombre': '1ra generación'}],
             'filas': [pieza('31054', 'Piezas de silicona', 13)]}],
        'Asas y perillas': [{'grupo': 'Asas y perillas', 'nota': 'Para el asa, mira el soporte soldado en la olla.', 'equipos': [],
             'filas': [pieza('30107', 'Asa pequeña · Soporte moderno, ollas de 1 a 6 L', 24, 'Asas'), pieza('30310', 'Asa mediana · Soporte moderno, ollas de 8 L a más', 25, 'Asas'), pieza('30200', 'Perilla con base', 30, 'Perillas')]}]},
      'servicios': {
        'Soldadura': [{'grupo': 'Soldadura', 'nota': 'Se hace en el taller de Lima.', 'equipos': [], 'filas': [{'nombre': 'Soldar el soporte de un asa', 'detalle': 'En la olla.', 'precio': 90, 'texto': None, 'foto': FOTOS_R + 'sv-sol.webp'},
                       {'nombre': 'Otro trabajo de soldadura', 'detalle': None, 'precio': None, 'texto': 'Según cotización del taller', 'foto': None}]}],
        'Pulido': [{'grupo': 'Pulido', 'nota': None, 'equipos': [], 'filas': [{'nombre': 'Pulido de olla, sartén o tetera', 'foto': FOTOS_R + 'sv-pul.webp', 'detalle': 'Según el tamaño y la serie', 'texto': 'S/ 110 a 310'}]}]}}
    aviso = 'Solo al contado. No generan puntos ni valor comisionable.' + (' El pedido de repuestos lo ingresa la oficina.' if lista == 'repuestos' else '')
    return {'aviso': aviso, 'grupos': [g for x in secciones for g in todo[lista].get(x, [])]}
# Los tres niveles (31/12/2026): básico, con «Conoce los productos» entre sus lecciones; intermedio; y avanzado, con «Domina los
# productos» y, dentro de él, cada producto. Como la base, van todos en una sola lista, por su orden y mezclados.
TRES = {'hay': False, 'oculto': False}      # oculto: «Entrenamiento avanzado», a los asesores
def en_niveles(ms):
    de = {m['id']: m for m in ms}
    lec = lambda i, tit, o: {'id': i, 'titulo': tit, 'descripcion': 'Qué es y cómo ofrecerlo.', 'orden': o, 'activo': True, 'progreso': None, 'n_vistos': 0, 'n_completados': 0, 'recursos': []}
    mod = lambda i, tit, desc, padre, o, ls=(): {'id': i, 'titulo': tit, 'descripcion': desc, 'padre_id': padre, 'orden': o, 'activo': True, 'lecciones': list(ls)}
    for l, o in zip(de['m1']['lecciones'], (1, 3, 4)): l['orden'] = o
    de['m1'].update(titulo='Entrenamiento básico', descripcion='Para arrancar: los productos, los precios y el Empiece Ya.')
    de['mp'].update(titulo='Domina los productos', padre_id='na', orden=1)
    de['m2'].update(padre_id='ni', orden=1); de['m4'].update(padre_id='na', orden=2)
    ms = ms + [mod('mc', 'Conoce los productos', 'Una lección por producto.', 'm1', 2, [lec('c1', 'Cocina de inducción', 1), lec('c2', 'Ollas', 2)]),
               mod('ni', 'Entrenamiento intermedio', 'La cita, la presentación, el cierre y después del sí.', None, 2),
               mod('na', 'Entrenamiento avanzado', 'Domina los productos, cobra y haz crecer tu negocio.', None, 3)]
    if TRES['oculto']: ms[-1]['activo'] = False
    return sorted(ms, key=lambda m: m['orden'])
def enlace(i, tit, url):
    return {'id': i, 'tipo': 'enlace', 'titulo': tit, 'ruta': None, 'archivo': None, 'bytes': None, 'content_type': None, 'paginas': None, 'portada': None, 'url': url, 'orden': 1, 'activo': True}
def datos(rol):
    base = {
        'hoy': '2026-11-04', 'rol': rol, 'nombre': 'Fley Rojas' if rol == 'asesor' else None, 'celular': '987654321' if rol == 'asesor' else None,
        'archivos_base': SB + '/storage/v1/object/public/entrenamientos/',
        'modulos': [
            {'id': 'm1', 'titulo': 'Empieza bien', 'descripcion': 'Lo primero.', 'padre_id': None, 'orden': 1, 'activo': True, 'lecciones': [
                {'id': 'l1', 'titulo': 'Sesión de bienvenida', 'descripcion': 'Tu primera sesión.', 'orden': 1, 'activo': True, 'progreso': 'completado' if rol == 'asesor' else None,
                 'n_vistos': 3, 'n_completados': 1, 'recursos': [
                    {'id': 'r1', 'tipo': 'guia', 'titulo': None, 'ruta': 't1/guia.pdf', 'archivo': 'guia.pdf', 'bytes': 240000, 'content_type': 'application/pdf', 'paginas': 6, 'portada': 't1/portada.jpg', 'url': None, 'orden': 1, 'activo': True},
                    {'id': 'r2', 'tipo': 'video', 'titulo': 'Cómo fue la primera sesión', 'ruta': None, 'archivo': None, 'bytes': None, 'content_type': None, 'paginas': None, 'portada': None, 'url': 'https://youtu.be/dQw4w9WgXcQ', 'orden': 2, 'activo': True}]},
                {'id': 'l2', 'titulo': 'Programa Empiece Ya', 'descripcion': None, 'orden': 2, 'activo': True, 'progreso': None, 'n_vistos': 0, 'n_completados': 0, 'recursos': []},
                {'id': 'l3', 'titulo': 'Lección oculta', 'descripcion': None, 'orden': 3, 'activo': False, 'progreso': None, 'n_vistos': 0, 'n_completados': 0, 'recursos': []}]},
            # La base manda todos los módulos en una sola lista, por su orden: los submódulos llegan mezclados con los principales
            # (aquí, antes que su propio módulo). La página arma el árbol con «padre_id».
            {'id': 'm3', 'titulo': 'Ollas y sartenes', 'descripcion': 'Del primer lavado al repuesto.', 'padre_id': 'mp', 'orden': 1, 'activo': True, 'lecciones': [
                {'id': 'l4', 'titulo': 'Lavado inicial', 'descripcion': None, 'orden': 1, 'activo': True, 'progreso': None, 'n_vistos': 0, 'n_completados': 0, 'recursos': []}]},
            {'id': 'm5', 'titulo': 'Filtros de agua', 'descripcion': None, 'padre_id': 'mp', 'orden': 2, 'activo': True, 'lecciones': []},
            {'id': 'mp', 'titulo': 'Conoce los productos', 'descripcion': 'Uso, cuidados, repuestos y reparaciones de cada producto.', 'padre_id': None, 'orden': 2, 'activo': True, 'lecciones': []},
            {'id': 'm2', 'titulo': 'Consigue citas', 'descripcion': None, 'padre_id': None, 'orden': 3, 'activo': True, 'lecciones': [
                {'id': LECCION_CIRCULO, 'titulo': 'Círculo de influencia', 'descripcion': None, 'orden': 1, 'activo': True, 'progreso': None, 'n_vistos': 0, 'n_completados': 0, 'recursos': [
                    {'id': 'r9', 'tipo': 'enlace', 'titulo': 'Empezar la lección', 'ruta': None, 'archivo': None, 'bytes': None, 'content_type': None, 'paginas': None, 'portada': None,
                     'url': 'https://renaware-plataforma.nelson1614.workers.dev/lecciones/circulo-de-influencia/', 'orden': 1, 'activo': True}]}]},
            {'id': 'm4', 'titulo': 'Crece tu negocio', 'descripcion': None, 'padre_id': None, 'orden': 4, 'activo': True, 'lecciones': []}],
        'categorias': [
            {'id': 'precios', 'nombre': 'Listas de precios', 'descripcion': 'Las listas.', 'orden': 1, 'roles': ['admin', 'asistente', 'asesor'], 'activo': True, 'documentos': [
                {'id': 'd1', 'clave': 'lista-promo-cliente', 'titulo': 'Promociones del mes · lista digital para el cliente', 'descripcion': 'Se le puede enviar al cliente.', 'audiencia': 'cliente',
                 'roles': ['admin', 'asistente', 'asesor'], 'orden': 1, 'activo': True,
                 'vigente': {'id': 'v2', 'version': 2, 'ruta': 't2/promos.pdf', 'archivo': 'promos.pdf', 'bytes': 1800000, 'content_type': 'application/pdf', 'paginas': 4, 'portada': 't2/portada.jpg', 'nota': 'Noviembre 2026', 'vigente_desde': '2026-11-01', 'vigente_hasta': '2026-11-30', 'creado_en': '2026-11-02T10:00:00Z'},
                 'versiones': [{'id': 'v2', 'version': 2, 'ruta': 't2/promos.pdf', 'archivo': 'promos.pdf', 'bytes': 1800000, 'content_type': 'application/pdf', 'paginas': 4, 'portada': 't2/portada.jpg', 'nota': 'Noviembre 2026', 'vigente_desde': '2026-11-01', 'vigente_hasta': '2026-11-30', 'creado_en': '2026-11-02T10:00:00Z'},
                               {'id': 'v1', 'version': 1, 'ruta': 't0/promos.pdf', 'archivo': 'promos.pdf', 'bytes': 1700000, 'content_type': 'application/pdf', 'paginas': 4, 'portada': None, 'nota': 'Octubre 2026', 'vigente_desde': '2026-10-01', 'vigente_hasta': '2026-10-31', 'creado_en': '2026-10-02T10:00:00Z'}]},
                {'id': 'd2', 'clave': 'lista-regular-asesor', 'titulo': 'Precio regular · autocompra', 'descripcion': None, 'audiencia': 'asesor', 'roles': ['admin', 'asistente', 'asesor'], 'orden': 2, 'activo': True, 'vigente': None, 'versiones': []}]},
            {'id': 'concursos', 'nombre': 'Concursos y programas', 'descripcion': None, 'orden': 3, 'roles': ['admin', 'asistente', 'asesor'], 'activo': True, 'documentos': [
                {'id': 'd3', 'clave': 'foto-empiece-ya', 'titulo': 'Programa Empiece Ya', 'descripcion': 'La foto.', 'audiencia': 'asesor', 'roles': ['admin', 'asistente', 'asesor'], 'orden': 1, 'activo': True,
                 'vigente': {'id': 'v3', 'version': 1, 'ruta': 't3/eya.png', 'archivo': 'eya.png', 'bytes': 300000, 'content_type': 'image/png', 'paginas': None, 'portada': 't3/portada.jpg', 'nota': None, 'vigente_desde': None, 'vigente_hasta': '2026-10-20', 'creado_en': '2026-09-02T10:00:00Z'}, 'versiones': []}]}],
        'semana': semana('2026-11-02', rol),
        'plantillas': [{'id': 'p1', 'dia': 3, 'hora': '16:00', 'titulo': 'Taller de cocina', 'descripcion': None, 'lugar': 'Oficina', 'modo': 'presencial', 'facilitador': None, 'enlace': None, 'tipo': 'capacitacion', 'asistencia': True, 'solo_inicio_periodo': False, 'publico': True, 'orden': 1, 'activo': True},
                       {'id': 'p2', 'dia': 4, 'hora': '10:00', 'titulo': 'Lanzamiento del nuevo concurso', 'descripcion': None, 'lugar': 'Oficina', 'modo': 'presencial', 'facilitador': None, 'enlace': None, 'tipo': 'evento', 'asistencia': True, 'solo_inicio_periodo': True, 'excepto_inicio_periodo': False, 'publico': True, 'orden': 2, 'activo': True},
                       {'id': 'p6', 'dia': 4, 'hora': '09:00', 'titulo': 'Capacitación por Zoom', 'descripcion': None, 'lugar': None, 'modo': 'zoom', 'facilitador': 'Juan Carlos Ezaine', 'enlace': None, 'tipo': 'capacitacion', 'asistencia': False, 'solo_inicio_periodo': False, 'excepto_inicio_periodo': True, 'publico': True, 'orden': 1, 'activo': True}] if rol == 'admin' else None,
        'progreso': [{'celular': '987654321', 'nombre': 'fley rojas', 'vistas': 2, 'completadas': 1, 'ultimo': '2026-11-03T15:00:00Z'}] if rol == 'admin' else None,
    }
    if CUENTAS['hay']: base['categorias'].append(cat_cuentas())
    if ESTADOS['hay']:
        lec = lambda i, tit, desc, rs: {'id': i, 'titulo': tit, 'descripcion': desc, 'orden': 9, 'activo': True, 'progreso': None, 'n_vistos': 0, 'n_completados': 0, 'recursos': rs}
        for m in base['modulos']:
            if m['id'] == 'm1': m['lecciones'].append(lec('l8', 'Listas de precios y promociones', None, [enlace('r20', 'Precios y promociones', 'https://renaware-peru.nelson1614.workers.dev'), enlace('r21', 'Listas y fotos', SITIO + '/asesores/#listas')]))
            if m['id'] == 'm2': m['lecciones'].append(lec('l9', 'Redes sociales', 'Fotos y videos listos para tus estados.', [enlace('r22', 'Fotos y videos del día', SITIO + '/asesores/#estados')]))
            if m['id'] == 'm5': m['lecciones'].append(lec('l10', 'Repuestos: cartuchos y piezas', 'De cada filtro de agua y de la botella filtrante.', [enlace('r23', 'Repuestos con foto y precio', SITIO + '/asesores/#repuestos=Filtros%20de%20agua')]))
            if m['id'] == 'm3': m['lecciones'] += [lec('l11', 'Repuestos: asas y perillas', 'Cuál le toca a cada olla.', [enlace('r24', 'Repuestos con foto y precio', SITIO + '/asesores/#repuestos=Asas%20y%20perillas'),
                                                       {'id': 'r26', 'tipo': 'video', 'titulo': 'Qué asa o perilla necesita tu cliente', 'ruta': 't9/asas.mp4', 'archivo': 'asas.mp4', 'bytes': 8024382, 'content_type': 'video/mp4', 'paginas': None, 'portada': 't9/portada.jpg', 'url': None, 'orden': 2, 'activo': True}]),
                                                   lec('l12', 'Reparaciones: soldadura y pulido', None, [enlace('r25', 'Reparaciones con su precio', SITIO + '/asesores/#servicios=Soldadura,Pulido')])]
    if TRES['hay']: base['modulos'] = en_niveles(base['modulos'])
    if rol != 'admin':   # la función real no manda lo oculto al asesor
        for m in base['modulos']: m['lecciones'] = [l for l in m['lecciones'] if l['activo']]
    return base
def semana(lunes, rol):
    import datetime
    l = datetime.date.fromisoformat(lunes)
    f = lambda n: (l + datetime.timedelta(days=n)).isoformat()
    evs = [
        {'id': 'e1', 'plantilla_id': 'p1', 'fecha': f(2), 'hora': '16:00', 'titulo': 'Taller de cocina', 'descripcion': None, 'lugar': 'Oficina · Av. Cayma 628', 'modo': 'presencial', 'facilitador': None, 'enlace': None, 'tipo': 'capacitacion', 'asistencia': True, 'publico': True, 'activo': True, 'editado': False, 'nota': None, 'n0_clase_id': 'k1', 'asistentes': 4},
        {'id': 'e2', 'plantilla_id': 'p3', 'fecha': f(3), 'hora': '21:00', 'titulo': 'Capacitación por Zoom', 'descripcion': None, 'lugar': None, 'modo': 'zoom', 'facilitador': 'Nelson Portugal', 'enlace': 'https://zoom.us/j/123', 'tipo': 'capacitacion', 'asistencia': True, 'publico': True, 'activo': True, 'editado': False, 'nota': 'Hoy a las 9 en punto', 'n0_clase_id': 'k2', 'asistentes': 0},
        {'id': 'e3', 'plantilla_id': 'p4', 'fecha': f(1), 'hora': '09:30', 'titulo': 'Desayuno de líderes', 'descripcion': None, 'lugar': 'Oficina', 'modo': 'presencial', 'facilitador': None, 'enlace': None, 'tipo': 'reunion', 'asistencia': False, 'publico': False, 'activo': True, 'editado': False, 'nota': None, 'n0_clase_id': None, 'asistentes': 0},
        {'id': 'e4', 'plantilla_id': 'p5', 'fecha': f(4), 'hora': '17:00', 'titulo': 'Charla de la oportunidad', 'descripcion': None, 'lugar': 'Oficina', 'modo': 'presencial', 'facilitador': None, 'enlace': None, 'tipo': 'reclutamiento', 'asistencia': False, 'publico': True, 'activo': False, 'editado': False, 'nota': None, 'n0_clase_id': None, 'asistentes': 0}]
    if lunes == '2026-11-09':
        evs.append({'id': 'e5', 'plantilla_id': 'p2', 'fecha': f(3), 'hora': '10:00', 'titulo': 'Lanzamiento del nuevo concurso', 'descripcion': None, 'lugar': 'Oficina', 'modo': 'presencial', 'facilitador': None, 'enlace': None, 'tipo': 'evento', 'asistencia': True, 'publico': True, 'activo': True, 'editado': False, 'nota': None, 'n0_clase_id': 'k5', 'asistentes': 0})
    if rol != 'admin': evs = [e for e in evs if e['activo'] and e['publico']]
    return {'lunes': lunes, 'domingo': f(6), 'hoy': '2026-11-04', 'inicio_periodo': ['2026-11-12'] if lunes == '2026-11-09' else [], 'eventos': evs}

MENU = [
    {'id': 'cotizador', 'nombre': 'Precios y promociones', 'descripcion': 'Listas.', 'url': 'https://renaware-peru.nelson1614.workers.dev', 'roles': ['asesor'], 'orden': 1, 'acceso': 'asesor', 'grupo': 'Vender'},
    {'id': 'zonas', 'nombre': 'Zonas de crédito', 'descripcion': 'Zonas.', 'url': 'https://zonas-de-credito.nelson1614.workers.dev', 'roles': ['asesor'], 'orden': 2, 'acceso': 'libre', 'grupo': 'Vender'},
    {'id': 'listas', 'nombre': 'Listas y fotos', 'descripcion': 'Listas.', 'url': '/asesores/#listas', 'roles': ['asesor'], 'orden': 4, 'acceso': 'asesor', 'grupo': 'Vender'},
    {'id': 'entrenamientos', 'nombre': 'Entrenamientos', 'descripcion': 'Guías.', 'url': '/asesores/#entrenamientos', 'roles': ['asesor'], 'orden': 20, 'acceso': 'asesor', 'grupo': 'Equipo'},
    {'id': 'test', 'nombre': 'Test del Nivel 0', 'descripcion': 'Test.', 'url': '/test/', 'roles': ['asesor'], 'orden': 24, 'acceso': 'asesor', 'grupo': 'Equipo'},
    {'id': 'local', 'nombre': 'Local del equipo', 'descripcion': 'Turnos del local.', 'url': 'https://local-equipo-arequipa.nelson1614.workers.dev', 'roles': ['asesor'], 'orden': 26, 'acceso': 'libre', 'grupo': 'Equipo'}]
def premio(nombre, programa, **k):
    return dict({'premio': nombre, 'cantidad': 1, 'programa': programa, 'nivel': None, 'pb': None, 'tipo': 'final', 'recibido_en': None, 'entregado_en': None, 'periodo_fin': None}, **k)
def panel():
    return {
        'nombre': 'FLEY ROJAS QUISPE', 'codigo': '1723832', 'hoy': '2026-11-04',
        'periodo': {'numero': 23, 'inicio': '2026-10-29', 'fin': '2026-11-11'},
        'puntos': [{'periodo': '2026-PB22 (15-28 oct)', 'pb': 22, 'puntos': 1213, 'pedidos': 2}, {'periodo': '2026-PB21 (01-14 oct)', 'pb': 21, 'puntos': 480, 'pedidos': 1}],
        'nivel': {'estado': 'en_curso', 'inicio': '2026-10-20', 'vence': '2026-11-19', 'dias': 15, 'validas': 2, 'meta': 5, 'premio': 'Botella de acero inoxidable', 'logro_fecha': None,
                  'clases': [{'fecha': '2026-10-21', 'hora': '16:00', 'tema': 'Taller de cocina', 'vale': True}, {'fecha': '2026-10-23', 'hora': '17:00', 'tema': 'Charla de la oportunidad', 'vale': True}],
                  'proximas': [{'fecha': '2026-11-04', 'hora': '16:00', 'titulo': 'Taller de cocina', 'lugar': 'Oficina · Av. Cayma 628, Of. 502'},
                               {'fecha': '2026-11-06', 'hora': '17:00', 'titulo': 'Charla de la oportunidad', 'lugar': 'Oficina'}],
                  'test': {'estado': 'clases', 'desde': None, 'hasta': None, 'dias': None, 'intentos': 0, 'mejor': None, 'abierto': None, 'aprobado_en': None, 'nota': None, 'botella': None},
                  'test_config': {'exigir_nota': False, 'nota_minima': 90, 'dias_ventana': 15, 'premio': 'Botella de acero inoxidable'}},
        'premios': {'por_recoger': [premio('Joyita 1 L', 'Impulsa tu Negocio con Rena Ware', nivel='Afiliaciones - Nivel I', pb='PB21', recibido_en='2026-10-30', periodo_fin='2026-10-14')],
                    'por_llegar': [premio('Set de Bowls 3 Piezas', 'Curazao · El Caribe te llama', tipo='declarado', periodo_fin='2026-10-28')],
                    'entregados': [premio('Mini Sartén 18cm', 'Programa Equípate', entregado_en='2026-09-10', recibido_en='2026-09-01')]},
        'proximos': [{'fecha': '2026-11-04', 'hora': '16:00', 'titulo': 'Taller de cocina', 'modo': 'presencial', 'lugar': 'Oficina', 'facilitador': None, 'enlace': None, 'asistencia': True},
                     {'fecha': '2026-11-05', 'hora': '21:00', 'titulo': 'Capacitación por Zoom', 'modo': 'zoom', 'lugar': None, 'facilitador': 'Nelson Portugal', 'enlace': None, 'asistencia': False}],
        'menu': MENU}
PANEL = {'modo': 'normal', 'eya': False}      # modo: normal | logro | vacio | falla · eya: la base le prendió «¿Ya ganó Empiece Ya?»
EYA_MOD = {'id': 'eya-buscar', 'nombre': '¿Ya ganó Empiece Ya?', 'descripcion': 'Busca a una persona por su nombre.', 'url': '#empiece', 'roles': ['asesor'], 'orden': 27, 'acceso': 'hub', 'grupo': 'Equipo'}
def panel_segun():
    d = panel()
    if PANEL['eya']: d['menu'] = MENU + [EYA_MOD]
    if PANEL['modo'] == 'logro':
        d['nivel'].update({'estado': 'logro', 'validas': 5, 'logro_fecha': '2026-11-03', 'proximas': []})
        d['nivel']['test'].update({'estado': 'habilitado', 'desde': '2026-11-03', 'hasta': '2026-11-18', 'dias': 14})
    if PANEL['modo'] == 'vacio':
        d.update({'nombre': 'ANA NUEVA', 'codigo': None, 'puntos': [], 'nivel': None, 'premios': {'por_recoger': [], 'por_llegar': [], 'entregados': []}, 'proximos': [],
                  'menu': [m for m in MENU if m['id'] != 'local']})
    return d
ZONAS = {'meta': {'vigencia': 'Abril 2025', 'fuente': 'x.xlsx', 'carga_id': 1}, 'd': [
    {'dep': 'AREQUIPA', 'prov': 'AREQUIPA', 'nom': 'CAYMA', 'ali': None, 'pali': None, 'mod': 0, 'urb': False, 'todo': None, 'z': []},
    {'dep': 'AREQUIPA', 'prov': 'AREQUIPA', 'nom': 'CERRO COLORADO', 'ali': None, 'pali': None, 'mod': 0, 'urb': False, 'todo': None,
     'z': [['AA.HH. LAS FLORES', 'ZONA PELIGROSA'], ['URB. CIUDAD MUNICIPAL', 'ZONA PELIGROSA'], ['ASOC. VILLA PARAÍSO', 'DIFÍCIL ACCESO']]},
    {'dep': 'AREQUIPA', 'prov': 'AREQUIPA', 'nom': 'CHIGUATA', 'ali': None, 'pali': None, 'mod': 0, 'urb': False, 'todo': ['TODO EL DISTRITO', 'FUERA DE COBERTURA'], 'z': []},
    {'dep': 'AREQUIPA', 'prov': 'ISLAY', 'nom': 'MOLLENDO', 'ali': None, 'pali': None, 'mod': 1, 'urb': True, 'todo': None, 'z': []},
    {'dep': 'LIMA', 'prov': 'LIMA', 'nom': 'SANTIAGO DE SURCO', 'ali': ['SURCO'], 'pali': None, 'mod': 0, 'urb': False, 'todo': None, 'z': []}]}
def eya(q):
    cob = {'desde': '2024-01-10', 'hasta': '2026-10-14', 'anio': 2026, 'pb': 21}
    if 'quispe' in q.lower():
        return {'ok': True, 'total': 2, 'cobertura': cob, 'resultados': [
            {'codigo': '1700001', 'nombre': 'MARIA QUISPE DE LA CRUZ', 'division': 'WV08', 'fecha': '2026-10-14', 'mi_equipo': True, 'pb': {'anio': 2026, 'pb': 21},
             'premios': [{'anio': 2026, 'pb': 21, 'premio': 'Utensilio 1.5L + Botella Filtrante RW'}]},
            {'codigo': '1600002', 'nombre': 'MARIA ELENA QUISPE MAMANI', 'division': 'LK03', 'fecha': '2025-03-12', 'mi_equipo': False, 'pb': None, 'premios': []}]}
    return {'ok': True, 'total': 0, 'cobertura': cob, 'resultados': []}

llamadas = []
def manejar(route, request):
    u = request.url
    m = {'content-type': 'application/json'}
    if u.startswith(SB + '/rest/v1/rpc/'):
        fn = u.split('/rpc/')[1].split('?')[0]
        b = json.loads(request.post_data or '{}')
        llamadas.append((fn, b))
        tok = b.get('p_token')
        if fn == 'asesor_login':
            if b['p_celular'] == '40123456': return route.fulfill(status=200, headers=m, body=json.dumps({'token': 'tok-ase', 'nombre': 'fley rojas', 'celular': '987654321'}))
            return route.fulfill(status=400, headers=m, body=json.dumps({'message': 'Ese DNI no esta habilitado'}))
        if fn == 'admin_login':
            if b['p_clave'] == 'clave': return route.fulfill(status=200, headers=m, body=json.dumps('tok-adm'))
            return route.fulfill(status=400, headers=m, body=json.dumps({'message': 'Clave incorrecta'}))
        if fn == 'zc_lista': return route.fulfill(status=200, headers=m, body=json.dumps(ZONAS))
        if tok not in ('tok-ase', 'tok-adm'): return route.fulfill(status=400, headers=m, body=json.dumps({'message': 'Sesion invalida'}))
        rol = 'admin' if tok == 'tok-adm' else 'asesor'
        if fn == 'ent_datos': return route.fulfill(status=200, headers=m, body=json.dumps(datos(rol)))
        if fn == 'ent_estados':
            if ESTADOS['modo'] == 'falla': return route.fulfill(status=500, headers=m, body=json.dumps({'message': 'se cayó algo'}))
            return route.fulfill(status=200, headers=m, body=json.dumps(estados(rol)))
        if fn == 'ent_catalogo':
            if ESTADOS['modo'] == 'falla': return route.fulfill(status=500, headers=m, body=json.dumps({'message': 'se cayó algo'}))
            return route.fulfill(status=200, headers=m, body=json.dumps(catalogo(b['p_lista'], b['p_secciones'])))
        if fn == 'asesor_panel':
            if rol != 'asesor': return route.fulfill(status=400, headers=m, body=json.dumps({'message': 'Sesion invalida'}))
            if PANEL['modo'] == 'falla': return route.fulfill(status=500, headers=m, body=json.dumps({'message': 'se cayó algo'}))
            return route.fulfill(status=200, headers=m, body=json.dumps(panel_segun()))
        if fn == 'eya_buscar':
            if rol == 'asesor' and not PANEL['eya']: return route.fulfill(status=400, headers=m, body=json.dumps({'message': 'Esta búsqueda no está disponible.'}))
            return route.fulfill(status=200, headers=m, body=json.dumps(eya(b.get('p_q') or '')))
        if fn == 'traspaso_crear_asesor': return route.fulfill(status=200, headers=m, body=json.dumps('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee'))
        if fn == 'hor_semana':
            import datetime
            d = datetime.date.fromisoformat(b.get('p_fecha') or '2026-11-04'); l = d - datetime.timedelta(days=(d.weekday()))
            return route.fulfill(status=200, headers=m, body=json.dumps(semana(l.isoformat(), rol)))
        if fn == 'ent_progreso_marcar': return route.fulfill(status=200, headers=m, body=json.dumps({'ok': True, 'progreso': 'completado' if b['p_estado'] == 'completado' else ('visto' if b['p_estado'] == 'visto' else None)}))
        if fn == 'ent_subida_crear': return route.fulfill(status=200, headers=m, body=json.dumps('11111111-2222-4333-8444-555555555555'))
        if fn == 'traspaso_crear_admin': return route.fulfill(status=200, headers=m, body=json.dumps('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'))
        if fn.endswith('_guardar') or fn in ('ent_borrar', 'ent_ordenar', 'doc_categoria_ordenar'):
            return route.fulfill(status=200, headers=m, body=json.dumps({'id': 'nuevo', 'ok': True, 'fecha': b.get('p_datos', {}).get('fecha', '2026-11-04')}))
        return route.fulfill(status=404, headers=m, body=json.dumps({'message': 'sin simular: ' + fn}))
    if u.startswith(SB + '/storage/v1/object/entrenamientos/'):
        llamadas.append(('storage', u.split('/entrenamientos/')[1], request.headers.get('content-type')))
        return route.fulfill(status=200, headers=m, body=json.dumps({'Key': 'entrenamientos/x'}))
    if u.startswith(SB + '/storage/v1/object/public/') or u.startswith(SITIO + '/archivos/'):
        llamadas.append(('bajada', u.split('/')[-1]))
        return route.fulfill(status=200, headers={'content-type': 'image/png'}, body=PNG)
    if 'cdnjs' in u or 'fonts.g' in u:
        return route.abort()
    if u.startswith(FOTOS_R): return route.fulfill(status=200, headers={'content-type': 'image/png'}, body=PNG)
    if 'renaware-peru.nelson1614.workers.dev' in u or 'local-equipo-arequipa' in u:      # los módulos de fuera: basta saber que se llegó
        return route.fulfill(status=200, headers={'content-type': 'text/html'}, body='<title>fuera</title><p id=app>modulo externo</p>')
    return route.continue_()

def texto(p): return p.locator('#app').inner_text().replace('\u00a0', ' ')
def cap(p, n):
    t = p.locator('body').inner_text()
    ok('null' not in t and 'undefined' not in t and 'NaN' not in t and '[object' not in t, 'Pantalla «' + n + '» sin textos rotos (null, undefined, NaN)')
    if CAPTURAS: p.screenshot(path=os.path.join(CAPTURAS, n + '.png'), full_page=True)

with sync_playwright() as pw:
    chrome = '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None
    br = pw.chromium.launch(executable_path=chrome) if chrome else pw.chromium.launch()
    errores = []
    def nuevo(hash=''):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='es-PE')
        ctx.route('**/*', manejar)
        p = ctx.new_page()
        p.on('pageerror', lambda e: errores.append(str(e)))
        p.goto(f'http://127.0.0.1:{PUERTO}/asesores/' + hash)
        p.wait_for_timeout(250)
        return ctx, p

    # ---------- 1. La asesora: entra y llega a su inicio ----------
    ctx, p = nuevo()
    ok('Tu DNI' in texto(p) and 'Soy de la oficina' in texto(p), 'Sin sesión pide el DNI')
    cap(p, '01-entrar')
    p.fill('#dni', '123'); p.click('button.boton'); p.wait_for_timeout(200)
    ok('8 dígitos' in texto(p), 'DNI incompleto: lo dice sin consultar la base')
    p.fill('#dni', '11111111'); p.click('button.boton'); p.wait_for_timeout(200)
    ok('no está registrado' in texto(p), 'DNI que no está en el equipo: lo dice')
    p.fill('#dni', '40 123 456'); p.click('button.boton'); p.wait_for_timeout(500)
    ok(p.evaluate("JSON.parse(localStorage.getItem('rw_asesor_token'))") == 'tok-ase', 'Guarda la sesión de asesor en rw_asesor_token (la de la plataforma)')
    t = texto(p)
    ok(p.locator('.hola h1').inner_text() == 'Hola, Fley' and 'Miércoles 4 de noviembre. El período 23 cierra el miércoles 11.' in t, 'Inicio: saluda por su nombre y dice el día y el cierre del período')
    ok(p.url.endswith('/asesores/#inicio') and p.locator('nav.pestanas').count() == 0, 'La asesora no tiene pestañas: tiene un inicio')
    ok(('asesor_panel', {'p_token': 'tok-ase'}) in llamadas and ('ent_datos', {'p_token': 'tok-ase'}) in llamadas, 'Lo suyo llega en una sola llamada (asesor_panel), junto con lo de todos')
    av = [x.replace('\u00a0', ' ') for x in p.locator('.avisos .tarj').all_inner_texts()]
    ok(len(av) == 3 and 'Tienes un premio por recoger' in av[0] and 'Joyita 1 L. Te espera en la oficina.' in av[0], 'Aviso 1: el premio por recoger, con su nombre')
    ok('Llevas 2 de 5 clases' in av[1] and 'Te quedan 15 días' in av[1] and 'hasta el jueves 19 de noviembre' in av[1] and av[1].rstrip(' \n›').endswith('Próxima clase: hoy, 4:00 p. m.'), 'Aviso 2: su Nivel Cero con clases, plazo y la próxima clase')
    ok(p.locator('.avisos .paso.hecho').count() == 2 and p.locator('.avisos .paso').count() == 5, 'Dibuja 5 círculos y 2 hechos')
    ok('Hoy, 4:00 p. m.' in av[2] and 'Taller de cocina · En la oficina' in av[2], 'Aviso 3: lo que sigue en el horario')
    ok(p.locator('h2').all_inner_texts() == ['Para vender', 'Para aprender', 'Lo tuyo'], 'Los botones van en tres grupos: ' + ' / '.join(p.locator('h2').all_inner_texts()))
    losas = p.locator('.losa b').all_inner_texts()
    ok(losas == ['Precios y promociones', 'Zonas de crédito', 'Listas y fotos', 'Números de cuenta', 'Entrenamientos', 'Horario', 'Mi Nivel Cero', 'Mis premios', 'Mis puntos', 'Local del equipo'], 'Diez botones, cada uno con su nombre (sin Empiece Ya: está apagado para las asesoras): ' + ', '.join(losas))
    ok(p.locator('.losa .globo').inner_text() == '1', 'Mis premios lleva la cuenta de lo que hay por recoger')
    med = p.evaluate("(() => { const l = [...document.querySelectorAll('.losa')].map(e => e.getBoundingClientRect()); const f = parseFloat(getComputedStyle(document.body).fontSize); const b = parseFloat(getComputedStyle(document.querySelector('.losa b')).fontSize); return {alto: Math.min(...l.map(r => r.height)), ancho: Math.min(...l.map(r => r.width)), letra: f, losa: b, desborda: document.documentElement.scrollWidth > innerWidth}; })()")
    ok(med['alto'] >= 120 and med['ancho'] >= 150 and med['letra'] >= 18 and med['losa'] >= 17.5 and not med['desborda'], 'Botones grandes y letra grande, sin desbordar el ancho del teléfono: ' + json.dumps(med))
    ok('Nelson Portugal, Representante Independiente de Rena Ware' in t and 'Rena Ware Arequipa' not in t, 'Lleva la marca correcta')
    # en teléfonos angostos nada se corta ni se parte con guiones
    for ancho in (360, 320):
        p.set_viewport_size({'width': ancho, 'height': 740}); p.wait_for_timeout(120)
        m = p.evaluate("(() => { const b = [...document.querySelectorAll('.losa b, .losa > span')]; return {cortados: b.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), desborda: document.documentElement.scrollWidth > innerWidth, cols: getComputedStyle(document.querySelector('.losas')).gridTemplateColumns.split(' ').length, lineas: Math.round(document.querySelector('.losa:nth-child(1) b').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.losa b')).lineHeight)), entren: Math.round([...document.querySelectorAll('.losa b')].find(e => e.textContent === 'Entrenamientos').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.losa b')).lineHeight))}; })()")
        ok(not m['cortados'] and not m['desborda'] and m['entren'] == 1 and m['cols'] == (2 if ancho >= 351 else 1), f'A {ancho} px de ancho: nada cortado, «Entrenamientos» en una línea, {m["cols"]} columna(s): ' + json.dumps(m, ensure_ascii=False))
    p.set_viewport_size({'width': 390, 'height': 844}); p.wait_for_timeout(120)
    cap(p, '02-inicio')

    # --- el buscador del inicio ---
    p.fill('#buscar', 'promo'); p.wait_for_timeout(150)
    r = p.locator('.resultados .fila').all_inner_texts()
    ok(len(r) == 2 and 'SECCIÓN' in r[0].upper() and 'Precios y promociones' in r[0] and 'LISTA' in r[1].upper() and 'Promociones del mes' in r[1], 'Buscar «promo»: la sección de precios y la lista de promociones')
    ok(not p.locator('.losas').first.is_visible(), 'Mientras busca, los botones se apartan')
    cap(p, '03-buscar')
    p.fill('#buscar', 'bienvenida'); p.wait_for_timeout(150)
    ok('GUÍA' in p.locator('.resultados .fila').first.inner_text().upper() and 'Sesión de bienvenida' in p.locator('.resultados').inner_text(), 'Buscar una guía por su nombre')
    p.fill('#buscar', 'ollas'); p.wait_for_timeout(150)
    r = p.locator('.resultados .fila').all_inner_texts()
    ok(len(r) == 2 and 'ENTRENAMIENTO' in r[0].upper() and 'Ollas y sartenes' in r[0] and 'Conoce los productos' in r[0] and 'GUÍA' in r[1].upper() and 'Lavado inicial' in r[1] and 'Ollas y sartenes' in r[1],
       'Un módulo se encuentra por su nombre, y sus lecciones también por él: ' + ' | '.join(r).replace('\n', ' '))
    p.fill('#buscar', 'cayma'); p.wait_for_timeout(500)
    r = p.locator('.resultados .fila').all_inner_texts()
    ok(len(r) == 1 and 'DISTRITO' in r[0].upper() and 'Cayma' in r[0] and 'Sí hay crédito' in r[0], 'Buscar un distrito: trae la zona de crédito sin entrar a otra pantalla: ' + ' | '.join(r).replace('\n', ' '))
    ok(sum(1 for c in llamadas if c[0] == 'zc_lista') == 1, 'La lista de zonas se baja una sola vez, cuando hace falta')
    p.locator('.resultados .fila').first.click(); p.wait_for_timeout(200)
    ok(p.locator('h1').inner_text() == 'Cayma' and 'Sí hay crédito' in p.locator('.veredicto').inner_text() and 'En todo el distrito.' in texto(p), 'Abre el distrito con su veredicto')
    ok(p.url.endswith('#zonas&d=AREQUIPA%7CAREQUIPA%7CCAYMA'), 'La dirección recuerda el distrito')
    p.go_back(); p.wait_for_timeout(250)
    ok(p.locator('.hola h1').count() == 1 and p.input_value('#buscar') == 'cayma' and p.locator('.resultados .fila').count() == 1, 'Con «atrás» del teléfono vuelve al inicio, con su búsqueda tal cual')
    p.fill('#buscar', 'xyzq'); p.wait_for_timeout(150)
    ok('No encontré nada con «xyzq»' in texto(p), 'Si no hay nada, lo dice con sus palabras')
    p.click('text=Ver todas las secciones'); p.wait_for_timeout(100)
    ok(p.input_value('#buscar') == '' and p.locator('.losas').first.is_visible(), 'Y ofrece volver a ver todos los botones')

    # --- números de cuenta: botón propio, cada número se copia con un toque y la imagen va al cliente ---
    p.fill('#buscar', 'bcp'); p.wait_for_timeout(150)
    r = p.locator('.resultados .fila').all_inner_texts()
    ok(len(r) == 1 and 'SECCIÓN' in r[0].upper() and 'Números de cuenta' in r[0], 'Buscar «bcp» lleva a los números de cuenta, una sola vez: ' + ' | '.join(r).replace('\n', ' '))
    p.fill('#buscar', 'cci'); p.wait_for_timeout(150)
    ok('Números de cuenta' in p.locator('.resultados').inner_text(), 'También buscando «cci»')
    p.fill('#buscar', ''); p.wait_for_timeout(100)
    p.click('.losa:has-text("Números de cuenta")'); p.wait_for_timeout(200)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Números de cuenta' and p.url.endswith('#cuentas') and 'Cuentas de Rena Ware' in t and 'Para el cliente' in t and 'A nombre de RENA WARE DEL PERÚ S.A.' in t, 'Números de cuenta: su pantalla, con la imagen para el cliente y a nombre de quién')
    ok(p.locator('.datos .dato-g').all_inner_texts() == ['BCP', 'Interbank', 'BBVA'] and p.locator('.datos .dato').count() == 6 and p.locator('.datos .dato button').count() == 6, 'Tres bancos, cada uno con su cuenta y su CCI, y un «Copiar» por número')
    fil = p.evaluate("[...document.querySelectorAll('.datos .dato')].map(r => r.querySelector('.dato-k').textContent + ' ' + r.querySelector('.dato-n').textContent)")
    ok(fil[0] == 'Cuenta corriente 193-0714516-0-32' and fil[1] == 'CCI 002-193-000714516032-16' and fil[5] == 'CCI 011-910-000100004302-74', 'Cada número con su nombre: ' + ' / '.join(fil))
    ok(p.locator('.doc .portada img').get_attribute('src') == SITIO + '/archivos/cuentas-rena-ware-portada.jpg' and p.locator('.doc a.mini').get_attribute('download') == 'Cuentas Rena Ware.jpg', 'La imagen sale del sitio (dirección completa) y se descarga con su nombre')
    p.evaluate("() => { window.__copiado = null; navigator.clipboard.writeText = t => { window.__copiado = t; return Promise.resolve(); }; }")
    p.click('.dato:has-text("002-193") button'); p.wait_for_timeout(150)
    ok(p.evaluate('window.__copiado') == '00219300071451603216' and 'Copiado: 00219300071451603216' in p.locator('#toast').inner_text(), '«Copiar» copia solo los dígitos (así lo acepta cualquier app de banco) y lo confirma')
    p.evaluate("() => { navigator.clipboard.writeText = () => Promise.reject(new Error('sin permiso')); }")
    p.click('.dato:has-text("164-3001186510") button'); p.wait_for_timeout(150)
    ok('Copiado: 1643001186510' in p.locator('#toast').inner_text() or 'No se pudo copiar' in p.locator('#toast').inner_text(), 'Sin permiso del portapapeles intenta de otra forma y siempre dice qué pasó')
    for ancho in (390, 360, 320):
        p.set_viewport_size({'width': ancho, 'height': 740}); p.wait_for_timeout(120)
        m = p.evaluate("(() => ({desborda: document.documentElement.scrollWidth > innerWidth, cortados: [...document.querySelectorAll('.dato-n')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > e.closest('.doc').getBoundingClientRect().right).map(e => e.textContent), botones: [...document.querySelectorAll('.dato button')].filter(b => b.getBoundingClientRect().right > b.closest('.doc').getBoundingClientRect().right).length, en_dos: [...document.querySelectorAll('.dato-n')].filter(e => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size > 1; }).map(e => e.textContent)}))()")
        ok(not m['desborda'] and not m['cortados'] and not m['botones'] and not m['en_dos'], f'A {ancho} px: cada número en una sola línea, nada fuera de la tarjeta: ' + json.dumps(m, ensure_ascii=False))
    p.set_viewport_size({'width': 390, 'height': 844}); p.wait_for_timeout(120)
    cap(p, '12b-cuentas')
    p.click('.tope .atras'); p.wait_for_timeout(250)
    ok(p.locator('.hola h1').count() == 1 and p.url.endswith('#inicio'), '«Volver» desde los números de cuenta: al inicio')

    # --- zonas de crédito ---
    p.click('.losa:has-text("Zonas de crédito")'); p.wait_for_timeout(250)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Zonas de crédito' and 'Distritos de Arequipa' in t and p.locator('.filas .fila').count() == 3, 'Zonas: abre con los distritos de Arequipa')
    ok(p.locator('.tope .atras').inner_text().strip() == 'Volver' and p.locator('.tope .casa').count() == 0, 'Arriba, un solo botón grande: Volver')
    f = p.locator('.filas .fila').all_inner_texts()
    ok('Sí hay crédito' in f[0] and 'Sí, con excepciones' in f[1] and 'No hay crédito' in f[2], 'Cada distrito dice su respuesta con palabras, no solo con color')
    cap(p, '04-zonas')
    p.fill('#zona-q', 'las flores'); p.wait_for_timeout(150)
    t = texto(p)
    ok('Zonas sin crédito con ese nombre' in t and 'AA.HH. LAS FLORES' in t and 'No hay crédito · Cerro Colorado, Arequipa' in t and 'Si la que buscas no aparece, mira su distrito' in t, 'Buscar una urbanización restringida: dice que no hay crédito y explica cómo leer la lista')
    p.click('.fila:has-text("LAS FLORES")'); p.wait_for_timeout(200)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Cerro Colorado' and 'Sí, con excepciones' in t and 'Menos en las 3 zonas de más abajo.' in t and 'Entrega directa, con servicio de entregador.' in t, 'El distrito: sí con excepciones, cuántas zonas y cómo se entrega')
    ok(p.input_value('#zona-f') == 'AA.HH. LAS FLORES' and p.locator('.zg li').count() == 1 and 'Zona peligrosa (1)' in t, 'Llega con la zona que buscó ya filtrada y su motivo')
    p.fill('#zona-f', ''); p.wait_for_timeout(100)
    ok(p.locator('.zg li').count() == 3 and p.locator('.zg h3').all_inner_texts() == ['Zona peligrosa (2)', 'Difícil acceso (1)'], 'Sin filtro salen las 3, agrupadas por motivo')
    ok(p.locator('.tope .casa').inner_text().strip() == 'Inicio', 'En una pantalla de segundo nivel aparece también «Inicio»')
    cap(p, '05-distrito')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Zonas de crédito' and p.input_value('#zona-q') == 'las flores', '«Volver» regresa un paso: a la búsqueda de zonas')
    p.fill('#zona-q', 'chiguata'); p.wait_for_timeout(100); p.click('.fila:has-text("Chiguata")'); p.wait_for_timeout(200)
    ok('No hay crédito' in p.locator('.veredicto.none').inner_text() and 'En ningún punto de este distrito (fuera de cobertura).' in texto(p), 'Distrito sin crédito: lo dice claro y con el motivo')
    p.click('text=Buscar otro distrito'); p.wait_for_timeout(150)
    p.fill('#zona-q', 'surco'); p.wait_for_timeout(100)
    ok('Santiago de Surco' in texto(p) and 'Lima, Lima' in texto(p), 'Encuentra un distrito por su otro nombre (Surco) y dice de dónde es')
    p.fill('#zona-q', 'mollendo'); p.wait_for_timeout(100); p.click('.fila:has-text("Mollendo")'); p.wait_for_timeout(200)
    t = texto(p)
    ok('Solo dentro de la zona urbana.' in t and 'Courier. Si la venta es al contado, el cliente paga el COD por adelantado.' in t and 'Lista oficial de Rena Ware: Abril 2025' in t, 'Courier y solo zona urbana, con la vigencia de la lista')
    p.click('.tope .casa'); p.wait_for_timeout(200)
    ok(p.locator('.hola h1').count() == 1, '«Inicio» lleva al inicio desde cualquier parte')

    # --- Empiece Ya está apagado para las asesoras: ni botón, ni búsqueda, ni pantalla ---
    p.fill('#buscar', 'empiece'); p.wait_for_timeout(150)
    r = p.locator('.resultados .fila').all_inner_texts()
    ok(len(r) == 2 and all('SECCIÓN' not in x.upper() for x in r) and 'Programa Empiece Ya' in r[0], 'Buscar «empiece» trae la lista y la guía del programa, no la búsqueda de ganadores')
    p.fill('#buscar', ''); p.wait_for_timeout(100)
    p.evaluate("location.hash = '#empiece'"); p.wait_for_timeout(250)
    ok(p.locator('.hola h1').count() == 1 and p.url.endswith('#inicio') and p.locator('#eya-q').count() == 0, 'Aunque escriba la dirección de la pantalla, se queda en su inicio')
    ok(not any(c[0] == 'eya_buscar' for c in llamadas), 'Y la página nunca llama a esa búsqueda')

    # --- mis premios, mi Nivel Cero, mis puntos ---
    p.click('.avisos .tarj.ok'); p.wait_for_timeout(200)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Mis premios' and 'Para recoger en la oficina' in t and 'Joyita 1 L' in t and 'Impulsa tu Negocio con Rena Ware · Afiliaciones - Nivel I · PB21' in t and 'Llegó el viernes 30 de octubre' in t and 'Av. Cayma 628, oficina 502' in t, 'Mis premios: lo que hay para recoger, de qué concurso, desde cuándo y dónde')
    ok('Ganados, todavía no llegan' in t and 'Set de Bowls 3 Piezas' in t and 'Anotado por la oficina: falta el resultado oficial' in t and 'Ya entregados (1)' in t and 'Mini Sartén 18cm' in t and 'entregado el 10 set' in t, 'También lo que viene en camino (sin prometer de más) y lo ya entregado')
    cap(p, '08-premios')
    p.go_back(); p.wait_for_timeout(250)
    p.click('.losa:has-text("Mi Nivel Cero")'); p.wait_for_timeout(200)
    t = texto(p)
    ok('Llevas 2 de 5 clases' in t and 'Te quedan 15 días: tienes hasta el jueves 19 de noviembre.' in t and 'Clases a las que fuiste' in t and 'Miércoles 21 de octubre, 4:00 p. m.' in t and 'Charla de la oportunidad' in t, 'Mi Nivel Cero: avance, plazo y las clases a las que fue')
    ok('Próximas clases que cuentan' in t and 'Hoy miércoles 4 de noviembre, 4:00 p. m.' in t and 'Viernes 6 de noviembre, 5:00 p. m.' in t and 'Las de Zoom no llevan asistencia' in t and 'aquí mismo se abre tu test' in t, 'Y las próximas que cuentan, con la regla del Zoom y lo del test')
    cap(p, '09-nivel')
    p.click('text=Ver el horario de la semana'); p.wait_for_timeout(200)
    ok(p.locator('h1').inner_text() == 'Horario' and 'Semana del 2 al 8 de noviembre' in texto(p), 'Desde ahí va al horario')
    p.go_back(); p.wait_for_timeout(200); p.go_back(); p.wait_for_timeout(250)
    p.click('.losa:has-text("Mis puntos")'); p.wait_for_timeout(200)
    t = texto(p)
    ok('2026-PB22 (15-28 oct)' in t and '1,213 puntos · 2 pedidos' in t and '480 puntos · 1 pedido' in t and 'Tu código de asesor: 1723832' in t, 'Mis puntos por período, con su código')
    p.click('.tope .atras'); p.wait_for_timeout(250)

    # --- precios: sale al portal con su sesión ---
    p.click('.losa:has-text("Precios y promociones")'); p.wait_for_timeout(600)
    ok(('traspaso_crear_asesor', {'p_token': 'tok-ase', 'p_modulo': 'cotizador'}) in llamadas and p.url == 'https://renaware-peru.nelson1614.workers.dev/#traspaso=cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Precios abre el portal ya con su sesión (traspaso): ' + p.url[:60])
    p.go_back(); p.wait_for_timeout(500)
    ok(p.locator('.hola h1').count() == 1 and p.locator('.losa[aria-busy]').count() == 0, 'Y con «atrás» vuelve a su inicio, listo para usarse')

    # --- entrenamientos: módulo, lección, visor, y volver paso a paso ---
    p.click('.losa:has-text("Entrenamientos")'); p.wait_for_timeout(200)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Entrenamientos' and 'Empieza bien' in t and 'Llevas 1 de 4 lecciones.' in t, 'Entrenamientos: los módulos con su progreso')
    ok('Lección oculta' not in t and 'Modo edición' not in t and 'Progreso del equipo' not in t, 'Asesor no ve lo oculto ni lo de la oficina')
    en_orden = p.eval_on_selector_all('#app .item .nombre', 'els => els.map(e => e.textContent)')
    ok(en_orden == ['Empieza bien', 'Conoce los productos', 'Consigue citas', 'Crece tu negocio'] and p.locator('#app h2').count() == 0, 'La lista trae solo los módulos principales, en su orden (los submódulos van dentro del suyo): ' + str(en_orden))
    ok(p.eval_on_selector_all('#app .item .num', 'els => els.map(e => e.textContent)') == ['1', '2', '3', '4'] and '1 de 2 completadas' in t and '0 de 1 completadas' in t, 'Van numerados seguido, y el módulo con submódulos cuenta las lecciones de ellos')
    cap(p, '10-modulos')
    # un módulo con submódulos: se entra al módulo, de ahí al submódulo y de ahí a la lección
    p.click('text=Conoce los productos'); p.wait_for_timeout(150)
    t = texto(p)
    subs = p.eval_on_selector_all('#app .item .nombre', 'els => els.map(e => e.textContent)')
    ok(p.locator('h1').inner_text() == 'Conoce los productos' and subs == ['Ollas y sartenes', 'Filtros de agua'] and p.eval_on_selector_all('#app .item .num', 'els => els.map(e => e.textContent)') == ['1', '2'], 'Al entrar a «Conoce los productos» salen sus submódulos, numerados desde el 1: ' + str(subs))
    ok('0 de 1 completadas' in t and 'Sin lecciones aún' in t and 'Pronto habrá lecciones' not in t and 'Lavado inicial' not in t, 'Cada submódulo con su avance; las lecciones se ven al entrar al submódulo')
    ok(p.url.endswith('#entrenamientos&modulo=mp') and '←' not in t and 'submódulo' not in t.lower(), 'El enlace recuerda el módulo, y a la asesora no se le habla de «submódulos»')
    cap(p, '10-submodulos')
    p.click('text=Ollas y sartenes'); p.wait_for_timeout(150)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Ollas y sartenes' and 'Lavado inicial' in t and 'Material en preparación' in t and p.url.endswith('#entrenamientos&modulo=m3'), 'Dentro del submódulo están sus lecciones')
    cap(p, '10-submodulo')
    p.click('text=Lavado inicial'); p.wait_for_timeout(150)
    ok(p.locator('h1').inner_text() == 'Lavado inicial' and p.url.endswith('#entrenamientos&leccion=l4') and 'El material de esta lección está en preparación.' in texto(p), 'Y la lección abre igual que las demás')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Ollas y sartenes', '«Volver» desde la lección: al submódulo')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Conoce los productos' and p.url.endswith('#entrenamientos&modulo=mp'), '«Volver» desde el submódulo: a su módulo')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Entrenamientos' and p.url.endswith('#entrenamientos'), '«Volver» desde el módulo: a la lista')
    p.click('text=Empieza bien'); p.wait_for_timeout(150)
    t = texto(p)
    ok('Sesión de bienvenida' in t and 'Guía PDF' in t and 'Video' in t and 'Material en preparación' in t, 'Módulo: lecciones con sus materiales (solo lo que hay)')
    ok(p.url.endswith('#entrenamientos&modulo=m1') and '← Módulos' not in t, 'El enlace recuerda el módulo y no hay dos formas de volver: ' + p.url.split('/')[-1])
    cap(p, '10-modulo')
    p.click('text=Sesión de bienvenida'); p.wait_for_timeout(150)
    t = texto(p)
    ok('Guía' in t and 'Guía de la lección' in t and '6 páginas' in t and 'Cómo fue la primera sesión' in t and 'YouTube' in t, 'Lección: guía PDF con páginas y video de YouTube')
    ok('Completada · desmarcar' in t, 'Muestra la lección como completada')
    cap(p, '11-leccion')
    p.click('text=Completada · desmarcar'); p.wait_for_timeout(200)
    ok(('ent_progreso_marcar', {'p_token': 'tok-ase', 'p_leccion': 'l1', 'p_estado': 'nada'}) in llamadas and 'Marcar como completada' in texto(p), 'Desmarcar manda «nada» y repinta')
    p.click('text=Guía de la lección'); p.wait_for_timeout(600)
    ok(p.locator('.visor').count() == 1 and 'Descargar' in p.locator('.visor').inner_text(), 'Abre el visor con botón de descargar')
    ok('No se pudo mostrar aquí' in p.locator('.visor').inner_text(), 'Sin pdf.js (bloqueado en esta prueba) avisa y deja descargar')
    ok(p.locator('.visor .pie a').get_attribute('href') == SB + '/storage/v1/object/public/entrenamientos/t1/guia.pdf?download=guia.pdf', 'La descarga lleva el nombre del archivo')
    p.go_back(); p.wait_for_timeout(250)
    ok(p.locator('.visor').count() == 0 and p.url.endswith('#entrenamientos&leccion=l1') and 'Guía de la lección' in texto(p), '«Atrás» del teléfono cierra el visor y deja la lección: ' + p.url.split('#')[-1])
    p.click('text=Guía de la lección'); p.wait_for_timeout(400); p.click('.visor .x'); p.wait_for_timeout(250)
    ok(p.locator('.visor').count() == 0 and p.url.endswith('#entrenamientos&leccion=l1'), 'La × también lo cierra')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.url.endswith('#entrenamientos&modulo=m1') and 'Programa Empiece Ya' in texto(p), '«Volver» desde la lección: al módulo')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.url.endswith('#entrenamientos') and 'Consigue citas' in texto(p), '«Volver» desde el módulo: a la lista de módulos')
    p.click('.tope .atras'); p.wait_for_timeout(250)
    ok(p.url.endswith('#inicio') and p.locator('.hola h1').count() == 1, '«Volver» desde la lista: al inicio')

    # --- listas y horario, desde sus botones ---
    p.click('.losa:has-text("Listas y fotos")'); p.wait_for_timeout(200)
    t = texto(p)
    ok('Promociones del mes' in t and 'Vigente hasta el 30 nov' in t and 'Para el cliente' in t and 'Noviembre 2026' in t, 'Listas: la promo vigente con su vigencia y audiencia')
    ok('NÚMEROS DE CUENTA' in t.upper() and 'Cuentas de Rena Ware' in t and p.locator('.datos .dato').count() == 6, 'Y la categoría «Números de cuenta» con sus números para copiar')
    ok('Precio regular · autocompra' not in t, 'Asesor no ve documentos sin archivo')
    ok('Venció el 20 oct' in t, 'Marca la foto vencida')
    ok(p.locator('.doc a.mini').first.get_attribute('href').endswith('?download=promos.pdf'), 'Descargar con nombre')
    cap(p, '12-listas')
    p.click('.tope .atras'); p.wait_for_timeout(250)
    p.click('.avisos .tarj:has-text("Lo que sigue")'); p.wait_for_timeout(200)
    t = texto(p)
    ok('Semana del 2 al 8 de noviembre' in t and 'Miércoles 4' in t and 'hoy' in t and 'Taller de cocina' in t and 'Entrar al Zoom' in t, 'Horario (desde el aviso): semana con fechas, hoy y el Zoom')
    ok('Desayuno de líderes' not in t and 'Charla de la oportunidad' not in t, 'Asesor no ve lo apagado ni lo de la oficina')
    cap(p, '13-horario')
    p.click('button[aria-label="Semana siguiente"]'); p.wait_for_timeout(300)
    t = texto(p)
    ok('Semana del 9 al 15 de noviembre' in t and 'Inicia el PB24' in t and 'Lanzamiento del nuevo concurso' in t and 'Ir a esta semana' in t, 'Semana siguiente: inicio de período con el lanzamiento')
    ok(p.url.endswith('#horario&semana=2026-11-09'), 'El enlace recuerda la semana')
    p.click('text=Copiar para WhatsApp'); p.wait_for_timeout(200)
    txt = p.evaluate("navigator.clipboard.readText().catch(() => '')")
    ok(txt is None or txt == '' or ('*Semana del 9 al 15 de noviembre*' in txt and 'inicia el PB24' in txt and '• 10:00\u00a0a.\u00a0m. — Lanzamiento' in txt), 'Texto para WhatsApp (si hay portapapeles)')

    # --- salir ---
    p.click('.tope .atras'); p.wait_for_timeout(250)
    p.click('.pie-a >> text=Salir'); p.wait_for_timeout(150)
    ok('¿Salir de la plataforma en este teléfono?' in p.locator('.hoja').inner_text(), 'Salir pregunta antes (un toque sin querer no la saca)')
    p.click('.hoja >> text=Sí, adelante'); p.wait_for_timeout(200)
    ok('Tu DNI' in texto(p) and p.evaluate("localStorage.getItem('rw_asesor_token')") is None, 'Al salir vuelve a pedir el DNI y borra la sesión')
    ctx.close()

    # --- entrar por enlace directo con sesión; «Volver» sin historial ---
    ctx, p = nuevo('#listas')
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    ok(p.locator('h1').inner_text() == 'Listas y fotos' and 'Promociones del mes' in texto(p), 'Con sesión guardada y #listas abre directo en Listas')
    p.click('.tope .atras'); p.wait_for_timeout(250)
    ok(p.locator('.hola h1').count() == 1 and p.url.endswith('#inicio'), 'Si llegó por un enlace, «Volver» igual la lleva al inicio')
    ok(p.evaluate("JSON.parse(localStorage.getItem('rw_zonas_v1')) === null"), 'Sin haber buscado zonas no se bajó la lista')
    ctx.close()

    # --- enlace directo a una lección de un submódulo: sin historial, «Volver» sube un nivel cada vez ---
    ctx, p = nuevo('#entrenamientos&leccion=l4')
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    ok(p.locator('h1').inner_text() == 'Lavado inicial', 'El enlace a una lección de un submódulo la abre directo')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Ollas y sartenes' and p.url.endswith('#entrenamientos&modulo=m3'), 'Desde ahí «Volver» va a su submódulo: ' + p.url.split('#')[-1])
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Conoce los productos' and p.url.endswith('#entrenamientos&modulo=mp'), 'Del submódulo, a su módulo (no a la lista): ' + p.url.split('#')[-1])
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Entrenamientos' and p.url.endswith('#entrenamientos'), 'Y del módulo, a la lista de módulos')
    ctx.close()

    # --- los tres niveles del entrenamiento: básico, intermedio y avanzado ---
    TRES['hay'] = True
    titulos_de = lambda p: p.eval_on_selector_all('#app .item .nombre', 'els => els.map(e => e.textContent)')
    numeros = lambda p: p.eval_on_selector_all('#app .item .num', 'els => els.map(e => e.textContent)')
    ctx, p = nuevo('#entrenamientos')
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.set_viewport_size({'width': 360, 'height': 640}); p.reload(); p.wait_for_timeout(500)
    t = texto(p)
    ok(titulos_de(p) == ['Entrenamiento básico', 'Entrenamiento intermedio', 'Entrenamiento avanzado'] and 'Llevas 1 de 6 lecciones.' in t, 'Entrenamientos abre con los tres niveles, nada más')
    ok('La cita, la presentación, el cierre y después del sí.' in t and '1 de 4 completadas' in t and t.count('0 de 1 completadas') == 2, 'Cada nivel dice qué trae y cuenta las lecciones de todo lo que lleva dentro')
    ok(p.evaluate("[...document.querySelectorAll('#app .item')].pop().getBoundingClientRect().bottom <= innerHeight") and p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'En 360 × 640 los tres entran sin bajar')
    cap(p, '16-tres-niveles')
    p.click('text=Entrenamiento básico'); p.wait_for_timeout(150)
    ok(titulos_de(p) == ['Sesión de bienvenida', 'Conoce los productos', 'Programa Empiece Ya'] and numeros(p) == ['✓', '2', '3'] and p.locator('#app h2').count() == 0 and 'Una lección por producto.' in texto(p) and '0 de 2 completadas' in texto(p),
       'Básico: «Conoce los productos» va entre las lecciones, justo después de la bienvenida: ' + str(titulos_de(p)))
    cap(p, '17-basico')
    p.click('text=Conoce los productos'); p.wait_for_timeout(150)
    ok(titulos_de(p) == ['Cocina de inducción', 'Ollas'] and p.url.endswith('&modulo=mc'), 'Adentro, una lección por producto')
    p.click('text=Ollas'); p.wait_for_timeout(150); p.click('.tope .atras >> nth=0'); p.wait_for_timeout(200); p.click('.tope .atras >> nth=0'); p.wait_for_timeout(200)
    ok(p.locator('h1').inner_text() == 'Entrenamiento básico', '«Volver» sube de a uno: la lección, el módulo y el nivel')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(200)
    p.click('text=Entrenamiento avanzado'); p.wait_for_timeout(150)
    ok(titulos_de(p) == ['Domina los productos', 'Crece tu negocio'], 'Avanzado: sus módulos')
    p.click('.nombre:has-text("Domina los productos")'); p.wait_for_timeout(150)
    ok(titulos_de(p) == ['Ollas y sartenes', 'Filtros de agua'], '«Domina los productos», con sus productos adentro (tercer nivel)')
    ctx.close()
    ctx, p = nuevo('#entrenamientos&leccion=l4')
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    pasos = [p.locator('h1').inner_text()]
    for _ in range(4): p.click('.tope .atras >> nth=0'); p.wait_for_timeout(200); pasos.append(p.locator('h1').inner_text())
    ok(pasos == ['Lavado inicial', 'Ollas y sartenes', 'Domina los productos', 'Entrenamiento avanzado', 'Entrenamientos'], 'Con un enlace directo a una lección, «Volver» sube nivel por nivel: ' + ' → '.join(pasos))
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(300)
    p.fill('#buscar', 'domina ollas'); p.wait_for_timeout(300)
    ok('Lavado inicial' in texto(p), 'El buscador encuentra la lección por el módulo en que va')
    p.fill('#buscar', 'avanzado'); p.wait_for_timeout(300)
    r = p.locator('.resultados .fila').all_inner_texts()
    ok(len(r) == 1 and 'Entrenamiento avanzado' in r[0], 'Y el nombre del nivel lleva al nivel, no trae todas sus lecciones: ' + ' | '.join(r).replace('\n', ' '))
    p.locator('.resultados .fila').first.click(); p.wait_for_timeout(200)
    ok(p.locator('h1').inner_text() == 'Entrenamiento avanzado', 'Al tocarlo, lo abre')
    ctx.close()
    TRES['hay'] = False

    # --- una lección en tarjetas: arriba, como botón principal; se abre en esta pestaña y la flecha vuelve con el avance ---
    ctx, p = nuevo('#entrenamientos&modulo=m2')
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Consigue citas' and 'Círculo de influencia' in t and 'Con práctica' in t and 'Material en preparación' not in t and 'Enlace' not in t,
       'En el módulo, la lección en tarjetas dice «Con práctica» (no «Enlace»)')
    p.click('text=Círculo de influencia'); p.wait_for_timeout(200)
    t = texto(p)
    prin = p.locator('#app .recurso.principal')
    ok(prin.count() == 1 and 'Empezar la lección' in prin.inner_text() and 'Tarjetas con práctica' in prin.inner_text() and 'Enlaces' not in t and 'en preparación' not in t,
       'En la lección sale arriba el botón «Empezar la lección», no como un enlace más')
    ok(p.evaluate("() => { const b = document.querySelector('#app .recurso.principal'), h = document.querySelector('#app h1'); return h.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0; }") == 1
       and p.locator('#app .progreso-l').count() == 1, 'Va debajo del título y deja abajo «Marcar como completada»')
    cap(p, '12-leccion-en-tarjetas')
    antes = len([c for c in llamadas if c[0] == 'ent_datos'])
    prin.click(); p.wait_for_load_state(); p.wait_for_timeout(800)
    ok(p.url == f'http://127.0.0.1:{PUERTO}/lecciones/circulo-de-influencia/' and p.locator('#h-portada').inner_text() == 'Círculo de influencia' and len(ctx.pages) == 1,
       'La abre en la misma pestaña: ' + p.url)
    ok(('ent_progreso_marcar', {'p_token': 'tok-ase', 'p_leccion': LECCION_CIRCULO, 'p_estado': 'visto'}) in llamadas, 'La lección avisa a la plataforma que la abrió (vista)')
    ok(p.get_attribute('.salir', 'href') == '/asesores/#entrenamientos&leccion=' + LECCION_CIRCULO, 'La flecha de arriba apunta a su lección en Entrenamientos')
    p.click('.salir'); p.wait_for_timeout(1000)
    ok(p.url.endswith('/asesores/#entrenamientos&leccion=' + LECCION_CIRCULO) and p.locator('h1').inner_text() == 'Círculo de influencia' and p.locator('#app .recurso.principal').count() == 1,
       'La flecha vuelve a la lección en Entrenamientos: ' + p.url.split('/')[-1])
    ok(len([c for c in llamadas if c[0] == 'ent_datos']) > antes, 'Y al volver trae el avance de nuevo')
    p.go_forward(); p.wait_for_timeout(800)
    p.evaluate("() => history.back()"); p.wait_for_timeout(900)
    ok(p.url.endswith('/asesores/#entrenamientos&leccion=' + LECCION_CIRCULO) and p.locator('#app .recurso.principal').count() == 1, '«Atrás» del teléfono desde la lección también vuelve a ella')
    antes = len([c for c in llamadas if c[0] == 'ent_datos'])
    p.evaluate("() => window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))"); p.wait_for_timeout(500)
    ok(len([c for c in llamadas if c[0] == 'ent_datos']) == antes + 1 and p.locator('h1').inner_text() == 'Círculo de influencia',
       'Si el teléfono muestra la página guardada al volver, la vuelve a pedir y repinta en la misma lección')
    ctx.close()

    # ---------- Redes sociales: las fotos y los videos del día ----------
    ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A145M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
    IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
    # el menú «Compartir» del teléfono, de mentira: anota lo que recibe y falla cuando se le pide
    COMPARTIR = '''window.__s = {falla: null, hechos: []};
      navigator.canShare = d => !!(d && d.files && d.files.length);
      navigator.share = async d => { const f = window.__s.falla; window.__s.falla = null; if (f) throw new DOMException('x', f);
        window.__s.hechos.push({texto: d.text || null, archivos: d.files.map(a => a.name + ' | ' + a.type)}); };'''
    def telefono(hash, ua=ANDROID, compartir=True, tok='tok-ase', clave='rw_asesor_token', ancho=360, alto=640, edicion=None):
        ctx = br.new_context(viewport={'width': ancho, 'height': alto}, device_scale_factor=2, is_mobile=ancho < 700, has_touch=ancho < 700, locale='es-PE', user_agent=ua, permissions=['clipboard-read', 'clipboard-write'])
        if compartir: ctx.add_init_script(COMPARTIR)
        else: ctx.add_init_script('delete Navigator.prototype.share; delete Navigator.prototype.canShare;')
        ctx.add_init_script(f"localStorage.setItem('{clave}', JSON.stringify('{tok}'));" + (f"localStorage.setItem('rw_ent_edicion', '{edicion}');" if edicion else ''))
        ctx.route('**/*', manejar)
        p = ctx.new_page(); p.on('pageerror', lambda e: errores.append(str(e)))
        p.goto(f'http://127.0.0.1:{PUERTO}/asesores/' + hash); p.wait_for_timeout(600)
        return ctx, p
    limpio = lambda t: t.replace('\u00a0', ' ').replace('\u2011', '-')
    cual = lambda p: limpio(p.locator('.dia-nav .cual').inner_text()).split('\n')                      # ['Hoy', 'miércoles 4 de noviembre']
    horas = lambda p: [limpio(x) for x in p.locator('.tres .hora').all_inner_texts()]
    botones = lambda p: [x.strip() for x in p.locator('.pagina .mini, .pagina .boton').all_inner_texts()]
    que_hago = lambda p: p.locator('.que-hago').inner_text()
    def girar(p, hacia='despues', veces=1):
        for _ in range(veces): p.click('.gira.' + hacia); p.wait_for_timeout(120)
    def deslizar(p, dx, dy=0):
        c = p.context.new_cdp_session(p); m = p.locator('.pagina').bounding_box(); x, y = m['x'] + m['width'] / 2, m['y'] + 160
        c.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for k in (1, 2, 3, 4): c.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx * k / 4, 'y': y + dy * k / 4}]})
        c.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); p.wait_for_timeout(250)
    pedidos = lambda fn: len([c for c in llamadas if c[0] == fn])
    vistas = lambda lec='l9': len([c for c in llamadas if c[0] == 'ent_progreso_marcar' and c[1].get('p_leccion') == lec])
    bajadas = lambda n: len([c for c in llamadas if c[0] == 'bajada' and c[1].split('?')[0] == n])
    ESTADOS['hay'] = True

    ctx, p = telefono('#entrenamientos&modulo=m2')
    t = texto(p)
    ok('Redes sociales' in t and 'Nuevas cada día' in t and 'Enlace' not in t and vistas() == 0, 'En su módulo, «Redes sociales» dice que hay nuevas cada día (no «Enlace»)')
    p.click('text=Redes sociales'); p.wait_for_timeout(500)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Redes sociales' and t.index('publica 3 al día, de manera constante') < t.index('te conocerán y te buscarán') < t.index('No pienses en el resultado') < t.index('Hoy\n'),
       'Primero el mensaje de Nelson, breve, y después las de hoy')
    ok('Fotos y videos listos para tus estados.' not in t and 'Enlaces' not in t and 'en preparación' not in t, 'Sin repetir la descripción ni mostrar el enlace suelto')
    ok(('ent_estados', {'p_token': 'tok-ase'}) in llamadas and vistas() == 1, 'Las pide con su sesión, y al abrirla queda como vista')
    ok(cual(p) == ['Hoy', 'miércoles 4 de noviembre'] and horas(p) == ['8:00 a. m.', '1:00 p. m.', '7:30 p. m.'] and que_hago(p) == 'Publica las 3, cada una a su hora.', 'A las 7:40 salen las tres de hoy, con su hora')
    cajas = p.eval_on_selector_all('.tres .pieza-m', 'es => es.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })')
    ok(p.locator('.pagina').count() == 1 and p.locator('#app h2').count() == 0 and len({y for _, y in cajas}) == 1 and len({x for x, _ in cajas}) == 3, 'Las tres lado a lado y un solo día a la vista: nada apilado hacia abajo')
    ok(botones(p) == ['Publicar', 'Publicar', 'Publicar', 'Descargar las 3'] and 'Descargar los próximos 3 días (5.2 MB)' in limpio(t), 'Con «Publicar» en cada una y un solo botón para bajar las tres: ' + str(botones(p)))
    ok(p.evaluate("Math.max(...[...document.querySelectorAll('.tres .mini')].map(e => e.getBoundingClientRect().bottom)) <= innerHeight") and p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'En 360 × 640 entra sin bajar: el mensaje, las tres y sus botones; y nada desborda')
    med = p.evaluate("(() => { const bs = [...document.querySelectorAll('.pagina button, .pagina a')]; return {alto: Math.min(...bs.map(e => Math.round(e.getBoundingClientRect().height))), cortados: bs.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)}; })()")
    ok(med['alto'] >= 44 and not med['cortados'], 'Botones grandes y sin texto cortado: ' + json.dumps(med, ensure_ascii=False))
    cap(p, '30-redes-hoy')

    # la hora: la que ya pasó no sale; cuando ya pasaron todas, lo primero es mañana
    ctx.close(); ESTADOS['ahora'] = '08:29'; ctx, p = telefono('#estados')
    antes = pedidos('ent_estados')
    ok(len(horas(p)) == 3, 'A las 8:29 la de las 8 todavía está: queda media hora para publicarla')
    p.evaluate('S.estEn -= 60000; S.estRepasa()'); p.wait_for_timeout(200)
    ok(horas(p) == ['1:00 p. m.', '7:30 p. m.'] and que_hago(p) == 'Te quedan 2 por publicar hoy.' and pedidos('ent_estados') == antes, 'A las 8:30 se va sola, con la página abierta')
    ctx.close(); ESTADOS['ahora'] = '11:00'; ctx, p = telefono('#estados')
    ok(cual(p)[0] == 'Hoy' and horas(p) == ['1:00 p. m.', '7:30 p. m.'] and botones(p) == ['Publicar', 'Publicar', 'Descargar las 2'], 'A las 11 ya no sale la de la mañana: quedan solo dos')
    girar(p, 'antes')
    ok(cual(p)[0] == 'Ayer' and len(horas(p)) == 3, 'Los días que ya pasaron se ven enteros')
    ctx.close(); ESTADOS['ahora'] = '15:00'; ctx, p = telefono('#estados')
    ok(horas(p) == ['7:30 p. m.'] and que_hago(p) == 'Te queda 1 por publicar hoy.' and botones(p) == ['Publicar', 'Descargar'], 'A las 3 de la tarde queda una')
    p.evaluate('S.estEn -= 5 * 3600000; S.estRepasa()'); p.wait_for_timeout(200)
    ok(cual(p) == ['Mañana', 'jueves 5 de noviembre'], 'Y a las 8 de la noche pasa sola a las de mañana')
    ctx.close(); ESTADOS['ahora'] = '20:00'; ctx, p = telefono('#estados')
    ok(cual(p) == ['Mañana', 'jueves 5 de noviembre'] and horas(p) == ['8:00 a. m.', '1:00 p. m.', '7:30 p. m.'] and que_hago(p) == 'Descárgalas y tenlas listas.' and botones(p) == ['Descargar las 3'], 'A las 8 de la noche ya salen las de mañana, para descargarlas')
    cap(p, '31-redes-noche')
    girar(p, 'antes')
    ok(cual(p)[0] == 'Hoy' and que_hago(p) == 'Las de hoy ya pasaron: son solo para ver.' and len(horas(p)) == 3 and botones(p) == [], 'Las de hoy quedan atrás, solo para ver')
    n = pedidos('ent_estados'); p.evaluate('S.estEn -= 4 * 3600000; S.estRepasa()'); p.wait_for_timeout(400)
    ok(pedidos('ent_estados') == n + 1, 'Pasada la medianoche pide el día nuevo')
    ctx.close(); ESTADOS.update(ahora='11:00', modo='una'); ctx, p = telefono('#estados')
    ok(cual(p)[0] == 'Hoy' and horas(p) == ['8:00 a. m.'] and que_hago(p) == 'Hoy va una sola.' and botones(p) == ['Publicar', 'Descargar'], 'Un feriado con una sola (un saludo) la deja todo el día')
    p.evaluate('S.estEn -= 9 * 3600000; S.estRepasa()'); p.wait_for_timeout(200)
    ok(cual(p)[0] == 'Mañana', 'Hasta las 8 de la noche, como los demás días')
    ctx.close(); ESTADOS.update(ahora='07:40', modo='normal')

    # girar: a la derecha, los próximos 3 días y ni uno más; a la izquierda, los anteriores, solo para verlos
    ctx, p = telefono('#estados')
    vistos = [cual(p)]
    for _ in range(3): girar(p); vistos.append(cual(p))
    ok(vistos == [['Hoy', 'miércoles 4 de noviembre'], ['Mañana', 'jueves 5 de noviembre'], ['Viernes', '6 de noviembre'], ['Sábado', '7 de noviembre']] and p.locator('.gira.despues').is_disabled(), 'La flecha gira a la derecha un día cada vez, hasta 3 días: ' + str([x[0] for x in vistos]))
    ok(p.locator('.pagina.der').count() == 1 and botones(p) == ['Descargar las 3'] and 'próximos' not in texto(p), 'Los que vienen se descargan; «Publicar» sale solo en el de hoy')
    girar(p, 'antes')
    ok(horas(p) == ['8:00 a. m.'] and que_hago(p) == 'Descárgala y tenla lista.' and p.locator('.pagina a.boton').get_attribute('download') == 'vie 6 nov - 8 am - Cerdo con ciruelas.mp4', 'El día que lleva una sola, se baja esa')
    girar(p, 'antes', 3)
    ok(cual(p) == ['Ayer', 'martes 3 de noviembre'] and que_hago(p) == 'Solo para ver.' and botones(p) == [] and p.locator('.pagina.izq').count() == 1 and 'Permitir' not in texto(p), 'A la izquierda, los anteriores: solo para ver, sin ningún botón')
    girar(p, 'antes', 4)
    ok(cual(p) == ['Viernes', '30 de octubre'], 'Y se puede seguir hacia atrás: ' + str(cual(p)))
    cap(p, '32-redes-anteriores')
    p.click('.pieza-m >> nth=0'); p.wait_for_timeout(300)
    ok(p.locator('.visor .pie').count() == 0 and p.locator('.visor a').count() == 0 and p.get_attribute('.visor video', 'controlslist') == 'nodownload'
       and p.evaluate("document.querySelector('.visor video').dispatchEvent(new Event('contextmenu', {cancelable: true}))") is False, 'En grande tampoco se descargan: sin botones, sin la opción del video y sin el menú de mantener apretado')
    p.click('.visor .x'); p.wait_for_timeout(300)
    ok(cual(p) == ['Viernes', '30 de octubre'], 'Al cerrarla sigue en el mismo día')
    girar(p, 'antes', 25)
    ok(p.locator('.gira.antes').is_disabled(), 'Hasta un mes atrás')
    girar(p, 'despues', 30)
    ok(cual(p)[0] == 'Hoy' and 'Descargar los próximos 3 días' in texto(p), 'Y vuelve a hoy con la otra flecha')
    deslizar(p, -140); a1 = cual(p)[0]; deslizar(p, 140); a2 = cual(p)[0]; deslizar(p, 20); a3 = cual(p)[0]; deslizar(p, 60, -160); a4 = cual(p)[0]
    ok([a1, a2, a3, a4] == ['Mañana', 'Hoy', 'Hoy', 'Hoy'], 'También gira con el dedo; un roce o bajar la página no lo mueve: ' + str([a1, a2, a3, a4]))
    p.evaluate('scrollTo(0, 0)')

    # publicar: el menú del teléfono recibe el archivo con su nombre, y el texto queda copiado
    una = lambda i: f'.tres > div >> nth={i} >> .mini'
    p.click(una(0)); p.wait_for_timeout(400)
    s = p.evaluate('window.__s.hechos')
    ok(s == [{'texto': 'Para preparar en casa.', 'archivos': ['mie 4 nov - 8 am - Cerdo con ciruelas.mp4 | video/mp4']}], '«Publicar» abre el menú del teléfono con el video y su texto: ' + json.dumps(s, ensure_ascii=False))
    ok(p.evaluate('navigator.clipboard.readText()') == 'Para preparar en casa.' and p.locator(una(0)).inner_text() == 'Publicar', 'El texto queda copiado (Facebook no lo recibe) y el botón vuelve a su sitio')
    p.evaluate("window.__s.falla = 'NotAllowedError'"); p.click(una(1)); p.wait_for_timeout(400)
    ok(p.locator(una(1)).inner_text() == 'Toca otra vez' and p.locator('#toast.on').inner_text() == 'Ya está lista: toca otra vez' and p.locator('#toast.on.mal').count() == 0, 'Si el archivo tardó y el teléfono pide otro toque, lo dice en el botón (no es un error)')
    p.click(una(1)); p.wait_for_timeout(300)
    s = p.evaluate('window.__s.hechos')
    ok(len(s) == 2 and s[1]['archivos'] == ['mie 4 nov - 1 pm - Juego Gourmet y cocina de inducción.jpg | image/jpeg'] and bajadas('promo0.jpg') == 1, 'Al segundo toque sale al instante, sin bajarlo de nuevo')
    p.evaluate("window.__s.falla = 'AbortError'"); p.click(una(2)); p.wait_for_timeout(300)
    ok(p.locator(una(2)).inner_text() == 'Publicar' and p.locator('#toast.on.mal').count() == 0, 'Si cierra el menú sin elegir, no pasa nada')
    p.evaluate("window.__s.falla = 'DataError'"); p.click(una(2)); p.wait_for_timeout(300)
    ok('Toca «Descargar» y súbela desde tu galería' in p.locator('#toast.on.mal').inner_text(), 'Si el teléfono no la deja compartir, dice qué hacer')

    # mirarlas en grande, y bajar una sola
    p.click('.pieza-m >> nth=0'); p.wait_for_timeout(300)
    ok(p.locator('.visor video').get_attribute('src').endswith('/rec0.mp4') and limpio(p.locator('.visor .pie').inner_text()).split() == '«Para preparar en casa.» Copiar texto Publicar Descargar'.split() and p.url.endswith('&ver'), 'La de hoy se abre en grande, con su texto y sus dos botones')
    p.click('.visor >> text=Copiar texto'); p.wait_for_timeout(200)
    ok(p.evaluate('navigator.clipboard.readText()') == 'Para preparar en casa.' and 'Copiado: Para preparar en casa.' in p.locator('#toast').inner_text(), '«Copiar texto» copia el de esa pieza')
    p.go_back(); p.wait_for_timeout(300)
    ok(p.locator('.visor').count() == 0 and p.locator('h1').inner_text() == 'Redes sociales', '«Atrás» la cierra y sigue en la lección')
    p.click('.pieza-m >> nth=2'); p.wait_for_timeout(300)
    a = p.locator('.visor .pie a')
    ok(p.locator('.visor .pie').inner_text().split('\n') == ['Publicar', 'Descargar'] and a.get_attribute('href') == SB + '/storage/v1/object/public/entrenamientos/' + CARPETA_E + '/tip0.jpg?download=mie%204%20nov%20-%207.30%20pm%20-%20Se%20te%20quem%C3%B3%20la%20olla.jpg', 'La que no lleva texto, sin él; y el archivo se guarda con el día, la hora y el título')
    p.click('.visor .x'); p.wait_for_timeout(300); girar(p); p.click('.pieza-m >> nth=1'); p.wait_for_timeout(300)
    ok(p.locator('.visor img').get_attribute('src').endswith('/promo1.jpg') and 'Publicar' not in p.locator('.visor .pie').inner_text() and 'Descargar' in p.locator('.visor .pie').inner_text(), 'La de mañana, solo con «Descargar»')
    p.click('.visor .x'); p.wait_for_timeout(300)

    # descargar: las de un día juntas, o los próximos 3 días de una vez
    guardadas = []
    p.on('download', lambda d: guardadas.append(d.suggested_filename))
    p.click('text=Descargar las 3'); p.wait_for_timeout(700)
    ok('Descargando' in p.locator('.boton[aria-busy]').inner_text(), 'Mientras baja varias, el botón va contando')
    p.wait_for_timeout(2300)
    ok(guardadas == ['jue 5 nov - 8 am - Cerdo con ciruelas.mp4', 'jue 5 nov - 1 pm - Juego Gourmet y cocina de inducción.jpg', 'jue 5 nov - 7.30 pm - Se te quemó la olla.jpg'], 'Descarga las tres de ese día, una tras otra: ' + str(guardadas))
    ok('Si el teléfono pregunta, toca «Permitir». Quedan en tu galería.' in texto(p) and botones(p) == ['Descargar las 3'], 'Dice qué hacer si el teléfono pregunta')
    guardadas.clear(); girar(p, 'antes')
    p.click('text=Descargar los próximos 3 días'); p.wait_for_timeout(7500)
    ok(len(guardadas) == 7 and [x.split(' - ')[0] for x in guardadas] == ['jue 5 nov'] * 3 + ['vie 6 nov'] + ['sab 7 nov'] * 3, 'O los 3 días de una vez: ' + str([x[:9] for x in guardadas]))

    # cómo se publica
    p.click('summary:has-text("Cómo se publica")'); p.wait_for_timeout(200)
    t = texto(p)
    ok('Elige «Mi estado», arriba de tus contactos, y toca la flecha verde.' in t and 'El texto ya está copiado: mantén apretado donde se escribe y toca «Pegar».' in t and 'entra a «Novedades», toca «Mi estado» y elígela.' in t, 'Explica cómo se publica en WhatsApp y en Facebook, y qué hacer si la descargó')
    cap(p, '33-redes-como')
    antes = pedidos('ent_estados'); girar(p, veces=2)
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250); p.click('text=Redes sociales'); p.wait_for_timeout(250)
    ok(cual(p)[0] == 'Hoy' and pedidos('ent_estados') == antes, 'Al volver a entrar sale al instante, otra vez en el día que toca')
    p.click('text=Marcar como completada'); p.wait_for_timeout(300)
    ok('Completada · desmarcar' in texto(p) and p.locator('.pieza-m').count() == 3, 'También se marca como completada')
    ctx.close()

    # el enlace corto para el grupo, y cuando la base manda días de más
    ESTADOS['modo'] = 'demas'
    ctx, p = telefono('#estados')
    ok(p.locator('h1').inner_text() == 'Redes sociales' and p.url.endswith('#entrenamientos&leccion=l9'), 'El enlace …/asesores/#estados abre directo «Redes sociales»: ' + p.url.split('#')[-1])
    girar(p, veces=3)
    ok(cual(p) == ['Sábado', '7 de noviembre'] and p.locator('.gira.despues').is_disabled(), 'Aunque llegaran más días, la asesora ve solo los próximos 3')
    p.click('.tope .atras >> nth=0'); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Consigue citas', '«Volver» desde ahí: a su módulo')
    ctx.close()

    # en iPhone, «Descargar» pasa por el menú (para que queden en Fotos)
    ESTADOS['modo'] = 'normal'
    ctx, p = telefono('#estados', ua=IPHONE)
    p.click('text=Descargar las 3'); p.wait_for_timeout(500); p.click(una(0)); p.wait_for_timeout(400); p.click('.pieza-m >> nth=0'); p.wait_for_timeout(300); p.click('.visor .pie >> text=Descargar'); p.wait_for_timeout(400)
    s = p.evaluate('window.__s.hechos')
    ok(len(s) == 3 and [len(x['archivos']) for x in s] == [3, 1, 1] and all(x['texto'] is None for x in s) and 'elige «Guardar».' in texto(p) and 'Permitir' not in texto(p), 'En iPhone se guardan desde el menú (una o las tres juntas), con su explicación: ' + str([len(x['archivos']) for x in s]))
    ctx.close()

    # sin menú para compartir (una computadora, u Opera en Android, donde a WhatsApp le llega solo el texto): se descarga
    ctx, p = telefono('#estados', ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', ancho=1000, alto=800)
    ok(botones(p) == ['Descargar las 3'] and p.locator('.pagina .boton:not(.sec)').count() == 1, 'En la computadora no sale «Publicar»: el botón principal es «Descargar las 3»')
    p.click('summary:has-text("Cómo se publica")'); p.wait_for_timeout(200)
    ok('Desde la computadora' in texto(p) and 'en WhatsApp Web entra a «Estados»' in texto(p) and 'flecha verde' not in texto(p), 'Y la explicación es la de la computadora')
    ctx.close()
    for nom, op in [('Un teléfono que no comparte archivos', {'compartir': False}), ('Opera en Android', {'ua': ANDROID + ' OPR/86.0.0.0'})]:
        ctx, p = telefono('#estados', **op)
        ok(botones(p) == ['Descargar las 3'], nom + ' muestra solo «Descargar»')
        ctx.close()

    # se acabó el calendario, y cuando la base no contesta
    ESTADOS['modo'] = 'acabado'
    ctx, p = telefono('#estados')
    ok('Las próximas fotos y videos vienen en camino. Vuelve más tarde.' in texto(p) and cual(p)[0] == 'Ayer' and botones(p) == [], 'Si se acabó el calendario lo dice, y deja ver los anteriores')
    ctx.close()
    ESTADOS['modo'] = 'falla'
    ctx, p = telefono('#estados')
    ok('se cayó algo' in texto(p) and p.locator('text=Reintentar').count() == 1 and 'Muestra que estás en Rena Ware' in texto(p), 'Si la base falla lo dice, sin tapar el mensaje')
    ESTADOS['modo'] = 'normal'; p.click('text=Reintentar'); p.wait_for_timeout(400)
    ok(p.locator('.pieza-m').count() == 3, 'Y «Reintentar» las trae')
    ctx.close()

    # ---------- los repuestos de cada producto: salen del catálogo de Precios y promociones ----------
    ctx, p = telefono('#entrenamientos&modulo=m5')
    t = texto(p)
    ok('Repuestos: cartuchos y piezas' in t and 'Con fotos y precios' in t and 'Enlace' not in t, 'En «Filtros de agua», la lección de repuestos dice «Con fotos y precios»')
    p.click('text=Repuestos: cartuchos'); p.wait_for_timeout(500)
    ok(('ent_catalogo', {'p_token': 'tok-ase', 'p_lista': 'repuestos', 'p_secciones': ['Filtros de agua']}) in llamadas and vistas('l10') == 1, 'Pide esa parte del catálogo con su sesión, y queda como vista')
    t = limpio(texto(p))
    ok(p.locator('details.equipo').count() == 2 and p.locator('details.equipo[open]').count() == 0 and 'Aqua Nano CTU-500\n3 piezas' in t and 'Botella filtrante\n1 pieza' in t and 'S/ ' not in t and 'en preparación' not in t, 'Primero los modelos, cerrados, con su foto y cuántas piezas tienen')
    ok('Son precios al cliente. Solo al contado. No generan puntos ni valor comisionable. El pedido de repuestos lo ingresa la oficina.' in t and 'Es lo que se ve arriba' not in t, 'Dice las reglas del catálogo: al contado, sin puntos, y el pedido lo ingresa la oficina')
    p.click('summary:has-text("CTU")'); p.wait_for_timeout(300)
    t = limpio(p.locator('details.equipo[open]').inner_text())
    ok('Modelo sobre el mostrador.' in t and t.index('Cartuchos de cambio') < t.index('Pre-filtro EM para Aqua Nano') < t.index('Repuestos del equipo') < t.index('Base superior') and 'S/ 100 · cód. 000096' in t and 'S/ 12.50 · cód. 30311' in t and ('S/ 1,250' in t or 'S/ 1250' in t), 'Al tocar el modelo salen sus piezas por tipo, con nombre sin gritos, precio y código')
    cap(p, '34-repuestos-filtros')
    p.click('.rep >> nth=1'); p.wait_for_timeout(300)
    ok(p.locator('.visor img').get_attribute('src').endswith('/promociones/30311.webp') and p.locator('.visor .pie').count() == 0, 'Tocar una pieza agranda su foto')
    p.go_back(); p.wait_for_timeout(300)
    ok(p.locator('.visor').count() == 0 and p.locator('details.equipo[open]').count() == 1, '«Atrás» la cierra y sigue en su lista')
    p.click('summary:has-text("Botella")'); p.wait_for_timeout(300)
    ok(p.locator('details.equipo[open]').count() == 1 and p.locator('details.equipo[open] .equipos figure').all_inner_texts() == ['Actual', '1ra generación'] and p.evaluate("(() => { const y = document.querySelector('details.equipo[open]').getBoundingClientRect().top; return y >= 0 && y < innerHeight - 100; })()"), 'Al abrir otro se cierra el anterior, y el que abrió queda a la vista, con las fotos para reconocer la generación')
    ok(p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'A 360 px nada desborda')
    n = len([c for c in llamadas if c == ('traspaso_crear_asesor', {'p_token': 'tok-ase', 'p_modulo': 'cotizador'})])
    p.click('text=Abrir Precios y promociones'); p.wait_for_timeout(700)
    ok(len([c for c in llamadas if c == ('traspaso_crear_asesor', {'p_token': 'tok-ase', 'p_modulo': 'cotizador'})]) == n + 1 and p.url.startswith('https://renaware-peru.nelson1614.workers.dev/#traspaso='), '«Abrir Precios y promociones» entra ya con su sesión')
    ctx.close()
    ctx, p = telefono('#repuestos=Asas%20y%20perillas')
    t = limpio(texto(p))
    ok(p.locator('h1').inner_text() == 'Repuestos: asas y perillas' and p.url.endswith('leccion=l11') and p.locator('.aviso').inner_text() == 'Para el asa, mira el soporte soldado en la olla.' and 'Asas\n2 piezas' in t and 'Perillas\n1 pieza' in t, 'Un solo equipo se ordena por tipo de pieza, con cómo reconocerla; y …/asesores/#repuestos=… abre esa lección')
    ok(t.index('Video') < t.index('Qué asa o perilla necesita tu cliente') < t.index('Para el asa, mira el soporte') < t.index('Asas\n2 piezas') and p.locator('.recurso').count() == 1 and p.evaluate("document.querySelector('.recurso').getBoundingClientRect().bottom < innerHeight"), 'Si la lección trae un video, va antes de la lista y se ve sin bajar')
    p.click('summary:has-text("Asas")'); p.wait_for_timeout(300)
    ok('Asa pequeña\nSoporte moderno, ollas de 1 a 6 L\nS/ 24 · cód. 30107' in limpio(texto(p)), 'El detalle de cada pieza va en su propia línea')
    ctx.close()
    ctx, p = telefono('#servicios=Soldadura,Pulido')
    p.click('summary:has-text("Soldadura")'); p.wait_for_timeout(300)
    t = limpio(texto(p))
    ok('Soldadura\n2 opciones' in t and 'Soldar el soporte de un asa\nEn la olla.\nS/ 90' in t and 'Otro trabajo de soldadura\nSegún cotización del taller' in t and p.locator('div.rep.sin').count() == 1 and 'cód.' not in t and 'lo ingresa la oficina' not in t, 'Las reparaciones, con lo que incluyen y su precio; la que se cotiza lo dice')
    p.click('summary:has-text("Pulido")'); p.wait_for_timeout(300)
    ok('Según el tamaño y la serie\nS/ 110 a 310' in limpio(texto(p)), 'El pulido, con su rango')
    cap(p, '35-reparaciones')
    ctx.close()
    ESTADOS['modo'] = 'falla'
    ctx, p = telefono('#repuestos=Asas%20y%20perillas')
    ok('se cayó algo' in texto(p) and p.locator('text=Reintentar').count() == 1, 'Si el catálogo no contesta, lo dice')
    ESTADOS['modo'] = 'normal'; p.click('text=Reintentar'); p.wait_for_timeout(400)
    ok(p.locator('details.equipo').count() == 2, 'Y «Reintentar» lo trae')
    ctx.close()
    ctx, p = telefono('#repuestos=Filtros%20de%20agua', tok='tok-adm', clave='rw_ent_admin', ancho=1000, alto=800, edicion='true')
    ok(p.locator('details.equipo').count() == 2 and 'Es lo que se ve arriba, en esta lección' in texto(p) and p.locator('text=Quitar').count() == 1 and vistas('l10') == 1, 'La oficina ve lo mismo y puede editar o quitar el material')
    ctx.close()

    # una lección que manda a otras pantallas de la plataforma: entra con su sesión, sin pedir el DNI otra vez
    ctx, p = telefono('#entrenamientos&leccion=l8')
    t = texto(p)
    ok('Listas, especiales, repuestos y servicios' in t and 'Para ver, enviar o descargar' in t and 'workers.dev' not in t and p.locator('.recurso .ico-r svg').count() == 2, '«Listas de precios y promociones»: dos botones con su explicación, sin direcciones')
    p.click('text=Listas y fotos'); p.wait_for_timeout(300)
    ok(p.locator('h1').inner_text() == 'Listas y fotos' and p.url.endswith('#listas') and len(ctx.pages) == 1, '«Listas y fotos» abre esa pantalla aquí mismo')
    p.click('.tope .atras'); p.wait_for_timeout(300)
    ok(p.locator('h1').inner_text() == 'Listas de precios y promociones', 'Y «Volver» regresa a la lección')
    n = len([c for c in llamadas if c == ('traspaso_crear_asesor', {'p_token': 'tok-ase', 'p_modulo': 'cotizador'})])
    p.click('.recurso:has-text("Precios y promociones")'); p.wait_for_timeout(700)
    ok(len([c for c in llamadas if c == ('traspaso_crear_asesor', {'p_token': 'tok-ase', 'p_modulo': 'cotizador'})]) == n + 1 and p.url.startswith('https://renaware-peru.nelson1614.workers.dev/#traspaso='), '«Precios y promociones» abre el portal ya con su sesión')
    p.go_back(); p.wait_for_timeout(600)
    ok(p.locator('h1').inner_text() == 'Listas de precios y promociones' and p.locator('[aria-busy]').count() == 0, 'Y con «atrás» vuelve a la lección')
    ctx.close()

    # la oficina: con el modo edición sigue girando hasta el último día cargado; apagado, lo mismo que una asesora
    antes = vistas()
    ctx, p = telefono('#estados', compartir=False, tok='tok-adm', clave='rw_ent_admin', ancho=1000, alto=800, edicion='true')
    girar(p, veces=4)
    ok(cual(p) == ['Domingo', '8 de noviembre'] and que_hago(p) == 'Los asesores todavía no ven este día.' and botones(p) == [] and 'El calendario está cargado hasta el lunes 30 de noviembre.' in texto(p), 'Oficina, en modo edición: también lo de más adelante, y hasta cuándo está cargado')
    girar(p, veces=22)
    ok(cual(p) == ['Lunes', '30 de noviembre'] and p.locator('.gira.despues').is_disabled() and 'Es lo que se ve arriba, en esta lección' in texto(p) and p.locator('text=Quitar').count() == 1, 'Hasta el último día, y el material se puede editar o quitar')
    ok(vistas() == antes, 'La oficina no cuenta como vista de nadie')
    cap(p, '36-redes-oficina')
    ctx.close()
    ctx, p = telefono('#estados', compartir=False, tok='tok-adm', clave='rw_ent_admin', ancho=1000, alto=800, edicion='false')
    girar(p, veces=3)
    ok(cual(p) == ['Sábado', '7 de noviembre'] and p.locator('.gira.despues').is_disabled(), 'Con el modo edición apagado, lo mismo que una asesora')
    ctx.close()
    ESTADOS['hay'] = False

    # --- quien completó sus clases: el test ---
    PANEL['modo'] = 'logro'
    ctx, p = nuevo()
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    a = p.locator('.avisos a.tarj')
    ok(a.count() == 1 and 'Completaste tus 5 clases: ya puedes rendir tu test' in a.inner_text() and 'Tienes hasta el miércoles 18 de noviembre' in a.inner_text() and a.get_attribute('href') == '/test/', 'Con las 5 clases, el inicio la manda a su test (/test/, misma sesión)')
    p.click('.losa:has-text("Mi Nivel Cero")'); p.wait_for_timeout(200)
    t = texto(p)
    ok('Completaste tus 5 clases el martes 3 de noviembre.' in t and 'Ya puedes rendirlo.' in t and p.locator('a.boton[href="/test/"]').inner_text() == 'Rendir mi test' and p.locator('.paso.hecho').count() == 5, 'Mi Nivel Cero: los 5 círculos llenos y el botón del test')
    cap(p, '14-nivel-test')
    ctx.close()

    # --- ¿ya ganó Empiece Ya?, cuando la base lo prende (plataforma_modulos «eya-buscar» activo) ---
    PANEL['eya'] = True
    ctx, p = nuevo()
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    ok(p.locator('h2').all_inner_texts()[0] == 'Para vender y afiliar' and p.locator('.losa b').all_inner_texts()[4] == '¿Ya ganó Empiece Ya?', 'Prendido desde la base, el botón aparece solo en «Para vender y afiliar»')
    p.fill('#buscar', 'ganador'); p.wait_for_timeout(150)
    ok('¿Ya ganó Empiece Ya?' in p.locator('.resultados').inner_text(), 'Y también en el buscador')
    p.fill('#buscar', ''); p.wait_for_timeout(100)
    p.click('.losa:has-text("Empiece Ya")'); p.wait_for_timeout(200)
    ok(p.locator('h1').inner_text() == '¿Ya ganó Empiece Ya?' and p.locator('#eya-q').count() == 1, 'Empiece Ya: solo pide un nombre')
    p.fill('#eya-q', 'ab'); p.click('button.boton'); p.wait_for_timeout(150)
    ok('Escribe al menos 3 letras' in texto(p) and not any(c[0] == 'eya_buscar' for c in llamadas), 'Con menos de 3 letras no busca y lo explica')
    p.fill('#eya-q', 'María Quispe'); p.press('#eya-q', 'Enter'); p.wait_for_timeout(300)
    t = texto(p)
    ok(('eya_buscar', {'p_token': 'tok-ase', 'p_q': 'María Quispe'}) in llamadas, 'Busca en la base con su sesión (también con Enter)')
    ok('Hay 2 personas con ese nombre que ya ganaron' in t and 'Maria Quispe de la Cruz' in t and 'Ganó Empiece Ya el 14 de octubre de 2026 (PB21 de 2026).' in t and 'División WV08 · nuestro equipo · código 1700001' in t, 'Sí ganó: quién, cuándo, su división y su código')
    ok('Premios: Utensilio 1.5L + Botella Filtrante RW (PB21)' in t and 'División LK03 · código 1600002' in t, 'Con sus premios, y distingue a la de otra división')
    ok('desde enero de 2024 hasta el cierre del 14 de octubre de 2026 (PB21)' in t, 'Dice hasta qué fecha llega la lista')
    cap(p, '06-empiece-si')
    p.fill('#eya-q', 'Zoila Zzzz'); p.click('button.boton'); p.wait_for_timeout(300)
    t = texto(p)
    ok('No aparece' in t and '«Zoila Zzzz» no figura entre los ganadores de Empiece Ya.' in t and 'Si ganó después de esa fecha, todavía no sale aquí.' in t, 'No ganó: lo dice, y avisa del límite de la lista')
    cap(p, '07-empiece-no')
    p.click('.tope .atras'); p.wait_for_timeout(250)
    ok(p.locator('.hola h1').count() == 1, 'Vuelve al inicio')
    ctx.close()
    PANEL['eya'] = False

    # --- una asesora sin nada personal, y cuando lo personal falla ---
    PANEL['modo'] = 'vacio'; CUENTAS['hay'] = False
    ctx, p = nuevo()
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    ok(p.locator('.hola h1').inner_text() == 'Hola, Ana' and p.locator('.avisos').count() == 0 and p.locator('.losa b').all_inner_texts() == ['Precios y promociones', 'Zonas de crédito', 'Listas y fotos', 'Entrenamientos', 'Horario', 'Mis premios', 'Mis puntos'], 'Sin Nivel Cero, premios ni local: inicio limpio con sus 7 botones')
    p.click('.losa:has-text("Mis premios")'); p.wait_for_timeout(150)
    ok('Todavía no tienes premios registrados' in texto(p), 'Mis premios vacío lo dice sin alarmar')
    p.click('.tope .atras'); p.wait_for_timeout(200); p.click('.losa:has-text("Mis puntos")'); p.wait_for_timeout(150)
    ok('todavía no está enlazado a tu código de asesor' in texto(p), 'Mis puntos sin código: explica qué falta')
    p.evaluate("location.hash = '#cuentas'"); p.wait_for_timeout(250)
    ok(p.locator('h1').inner_text() == 'Números de cuenta' and 'Todavía no hay números de cuenta cargados.' in texto(p), 'Sin cuentas cargadas no hay botón, y la pantalla lo dice')
    ctx.close()
    CUENTAS['hay'] = True
    PANEL['modo'] = 'falla'
    ctx, p = nuevo()
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-ase'))"); p.reload(); p.wait_for_timeout(500)
    ok('No pude cargar tus datos' in texto(p) and p.locator('.losa').count() == 8, 'Si lo personal falla, lo avisa y lo demás sigue funcionando (también los números de cuenta)')
    PANEL['modo'] = 'normal'
    p.click('.avisos >> text=Reintentar'); p.wait_for_timeout(400)
    ok(p.locator('.hola h1').inner_text() == 'Hola, Fley' and 'Tienes un premio por recoger' in texto(p), '«Reintentar» lo trae sin recargar la página')
    ctx.close()

    # --- sesión vencida ---
    ctx, p = nuevo()
    p.evaluate("localStorage.setItem('rw_asesor_token', JSON.stringify('tok-viejo'))"); p.reload(); p.wait_for_timeout(500)
    ok('Tu sesión venció' in texto(p) and 'Tu DNI' in texto(p), 'Sesión vencida: vuelve a pedir el DNI y lo explica')
    ctx.close()

    # ---------- 2. Traspaso desde la plataforma (asesor) ----------
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
    ctx.route('**/*', lambda route, request: route.fulfill(status=200, headers={'content-type': 'application/json'}, body=json.dumps({'ok': True, 'tipo': 'asesor', 'token': 'tok-ase', 'nombre': 'fley rojas'})) if request.url.endswith('/functions/v1/traspaso') else manejar(route, request))
    p = ctx.new_page(); p.on('pageerror', lambda e: errores.append(str(e)))
    p.goto(f'http://127.0.0.1:{PUERTO}/entrenamientos/#horario&traspaso=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'); p.wait_for_timeout(700)
    ok('Semana del 2 al 8' in texto(p) and 'traspaso' not in p.url and p.evaluate("JSON.parse(localStorage.getItem('rw_asesor_token'))") == 'tok-ase', 'Traspaso de asesor (por la dirección vieja /entrenamientos/): entra directo a Horario y limpia el código')
    ok('/asesores/' in p.url and p.url.endswith('#horario'), 'La dirección vieja lleva a /asesores/ conservando la pantalla: ' + p.url.split('/', 3)[-1])
    ctx.close()

    # ---------- 3. Oficina ----------
    ctx, p = nuevo('#oficina')
    ok('Clave de la oficina' in texto(p), '#oficina pide la clave')
    p.fill('#clave', 'mala'); p.click('button.boton'); p.wait_for_timeout(200)
    ok('no es correcta' in texto(p), 'Clave incorrecta: lo dice')
    p.fill('#clave', 'clave'); p.click('button.boton'); p.wait_for_timeout(400)
    t = texto(p)
    ok('Modo edición' in t and 'Lección oculta' not in t and 'Nuevo módulo' in t and 'Progreso del equipo' in t and 'Fley Rojas' in t and '1/4' in t, 'Oficina: modo edición, nuevo módulo y progreso del equipo')
    cap(p, '10-oficina-modulos')
    ok(p.eval_on_selector_all('#app .item .nombre', 'els => els.map(e => e.textContent)') == ['Empieza bien', 'Conoce los productos', 'Consigue citas', 'Crece tu negocio'] and '2 submódulos · 1 lección' in t and p.locator('#app h2').count() == 1, 'Oficina: los mismos módulos principales, y el que tiene submódulos lo dice')
    p.click('text=Ordenar'); p.wait_for_timeout(150)
    nombres = p.eval_on_selector_all('.hoja .nombre', 'els => els.map(e => e.textContent)')
    ok(nombres == ['Empieza bien', 'Conoce los productos', 'Consigue citas', 'Crece tu negocio'], 'Al ordenar los módulos solo van los principales: ' + str(nombres))
    p.click('.hoja .cerrar'); p.wait_for_timeout(100)
    p.click('text=+ Nuevo módulo'); p.wait_for_timeout(150)
    ok(p.locator('.hoja').count() == 1 and 'Nuevo módulo' in p.locator('.hoja').inner_text(), 'Abre la hoja de nuevo módulo')
    opciones = p.eval_on_selector_all('#f_padre_id option', 'els => els.map(e => e.value + "=" + e.textContent)')
    ok(p.input_value('#f_padre_id') == '' and opciones == ['=Ninguno: es un módulo principal', 'm1=Empieza bien', 'mp=Conoce los productos', 'm3=Conoce los productos › Ollas y sartenes', 'm5=Conoce los productos › Filtros de agua', 'm2=Consigue citas', 'm4=Crece tu negocio'] and p.locator('#f_seccion').count() == 0,
       'El módulo nuevo nace principal, y puede ir dentro de otro o de uno de sus submódulos: ' + str(opciones))
    p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(150)
    ok('Falta: Nombre del módulo' in p.locator('.hoja').inner_text(), 'Valida el nombre')
    p.fill('#f_titulo', 'Desarrolla tu liderazgo'); p.fill('#f_descripcion', 'Liderazgo'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    ok(('ent_modulo_guardar', {'p_token': 'tok-adm', 'p_id': None, 'p_datos': {'titulo': 'Desarrolla tu liderazgo', 'descripcion': 'Liderazgo', 'padre_id': '', 'activo': True}}) in llamadas, 'Guarda el módulo con sus datos (principal: no va dentro de ninguno)')
    ok(p.locator('.hoja').count() == 0, 'Cierra la hoja al guardar')
    # dentro de un módulo con submódulos
    p.click('text=Conoce los productos'); p.wait_for_timeout(150)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Conoce los productos' and p.eval_on_selector_all('#app .item .nombre', 'els => els.map(e => e.textContent)') == ['Ollas y sartenes', 'Filtros de agua'] and '1 lección' in t and '0 lecciones' in t,
       'Oficina, dentro del módulo: sus submódulos con sus lecciones')
    ok('← Módulos' in t and '+ Nuevo submódulo' in t and 'Ordenar' in t and '+ Nueva lección' in t and 'Agrega la primera lección' not in t, 'Y las acciones para agregar un submódulo y ordenarlos')
    cap(p, '11-oficina-submodulos')
    p.click('text=Ordenar'); p.wait_for_timeout(150)
    p.click('.hoja button[aria-label="Bajar"] >> nth=0'); p.click('.hoja >> text=Guardar orden'); p.wait_for_timeout(300)
    ok(('ent_ordenar', {'p_token': 'tok-adm', 'p_que': 'contenido', 'p_ids': ['m5', 'm3']}) in llamadas, 'Ordenar los submódulos manda solo los de ese módulo')
    p.click('text=Editar módulo'); p.wait_for_timeout(150)
    ok('Editar módulo' in p.locator('.hoja').inner_text() and p.input_value('#f_titulo') == 'Conoce los productos' and p.eval_on_selector_all('#f_padre_id option', 'els => els.map(e => e.value)') == ['', 'm1', 'm2', 'm4'], 'Un módulo que tiene submódulos puede ir dentro de otro principal, nunca de los suyos')
    p.click('.hoja >> text=Borrar'); p.wait_for_timeout(150)
    ok('¿Borrar el módulo «Conoce los productos» con sus submódulos y sus lecciones?' in p.locator('.hoja').inner_text(), 'Antes de borrarlo avisa que se van también sus submódulos')
    p.click('.hoja >> text=Cancelar'); p.wait_for_timeout(150)
    ok(p.locator('.hoja').count() == 0 and not any(c[0] == 'ent_borrar' for c in llamadas), 'Si cancela, no borra nada')
    p.click('text=+ Nuevo submódulo'); p.wait_for_timeout(150)
    ok('Nuevo submódulo' in p.locator('.hoja').inner_text() and p.input_value('#f_padre_id') == 'mp', 'El submódulo nuevo ya viene dentro del módulo donde se creó')
    p.fill('#f_titulo', 'Olla a presión'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    ok(('ent_modulo_guardar', {'p_token': 'tok-adm', 'p_id': None, 'p_datos': {'titulo': 'Olla a presión', 'descripcion': '', 'padre_id': 'mp', 'activo': True}}) in llamadas, 'Guarda el submódulo con el módulo donde va')
    # dentro de un submódulo
    p.click('text=Conoce los productos'); p.wait_for_timeout(150)
    p.click('text=Ollas y sartenes'); p.wait_for_timeout(150)
    t = texto(p)
    ok(p.locator('h1').inner_text() == 'Ollas y sartenes' and '← Conoce los productos' in t and 'Lavado inicial' in t and '+ Nuevo submódulo' in t and 'Ordenar' not in t,
       'Oficina, dentro del submódulo: sus lecciones, vuelve a su módulo y todavía admite un nivel más')
    p.click('text=+ Nueva lección'); p.wait_for_timeout(150)
    opciones = p.eval_on_selector_all('#f_modulo_id option', 'els => els.map(e => e.textContent)')
    ok(p.input_value('#f_modulo_id') == 'm3' and opciones == ['Empieza bien', 'Conoce los productos', 'Conoce los productos › Ollas y sartenes', 'Conoce los productos › Filtros de agua', 'Consigue citas', 'Crece tu negocio'],
       'La lección elige su módulo viendo dentro de cuál está cada uno: ' + str(opciones))
    p.click('.hoja >> text=Cancelar'); p.wait_for_timeout(150)
    p.click('text=Editar módulo'); p.wait_for_timeout(150)
    ok('Editar submódulo' in p.locator('.hoja').inner_text() and p.input_value('#f_padre_id') == 'mp' and p.eval_on_selector_all('#f_padre_id option', 'els => els.map(e => e.value + "=" + e.textContent)') == ['=Ninguno: es un módulo principal', 'm1=Empieza bien', 'mp=Conoce los productos', 'm5=Conoce los productos › Filtros de agua', 'm2=Consigue citas', 'm4=Crece tu negocio'],
       'Al editar un submódulo se ve dentro de cuál va, y se puede mover a otro o sacarlo')
    p.select_option('#f_padre_id', 'm1'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    ok(('ent_modulo_guardar', {'p_token': 'tok-adm', 'p_id': 'm3', 'p_datos': {'titulo': 'Ollas y sartenes', 'descripcion': 'Del primer lavado al repuesto.', 'padre_id': 'm1', 'activo': True}}) in llamadas, 'Mover un submódulo a otro módulo lo manda al guardar')
    p.click('text=← Conoce los productos'); p.wait_for_timeout(150)
    ok(p.locator('h1').inner_text() == 'Conoce los productos' and p.url.endswith('#entrenamientos&modulo=mp'), 'El botón de arriba del submódulo vuelve a su módulo')
    p.click('text=← Módulos'); p.wait_for_timeout(150)
    p.click('text=Empieza bien'); p.wait_for_timeout(150)
    t = texto(p)
    ok('Lección oculta' in t and 'oculta' in t and '3 la vieron · 1 la completaron' in t and 'Nueva lección' in t and 'Ordenar' in t, 'Oficina ve lecciones ocultas y los conteos')
    cap(p, '11-oficina-modulo')
    p.click('text=Ordenar'); p.wait_for_timeout(150)
    p.click('.hoja button[aria-label="Bajar"] >> nth=0'); p.click('.hoja >> text=Guardar orden'); p.wait_for_timeout(300)
    ok(('ent_ordenar', {'p_token': 'tok-adm', 'p_que': 'contenido', 'p_ids': ['l2', 'l1', 'l3']}) in llamadas, 'Ordenar manda el nuevo orden')
    p.click('text=Sesión de bienvenida'); p.wait_for_timeout(150)
    ok('Agregar material' in texto(p) and 'Marcar como completada' not in texto(p), 'Lección de oficina: agrega material, sin progreso propio')
    p.click('text=+ Agregar material'); p.wait_for_timeout(150)
    ok('Tipo de material' in p.locator('.hoja').inner_text() and p.locator('#f_archivo').count() == 1, 'Hoja de material con archivo y enlace')
    p.select_option('#f_tipo', 'video'); p.fill('#f_url', 'https://youtu.be/abc'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    ok(('ent_recurso_guardar', {'p_token': 'tok-adm', 'p_id': None, 'p_datos': {'tipo': 'video', 'titulo': '', 'url': 'https://youtu.be/abc', 'activo': True, 'leccion_id': 'l1'}}) in llamadas, 'Guarda un video por enlace')
    # Subida de archivo (imagen) con portada
    p.click('text=+ Agregar material'); p.wait_for_timeout(150)
    p.set_input_files('#f_archivo', {'name': 'Guía rápida.png', 'mimeType': 'image/png', 'buffer': PNG})
    p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(900)
    sub = [c for c in llamadas if c[0] == 'storage']
    ok(len(sub) >= 1 and sub[0][1] == '11111111-2222-4333-8444-555555555555/Guia-rapida.png' and sub[0][2] == 'image/png', 'Sube el archivo a <ticket>/<nombre limpio>: ' + str(sub[:1]))
    ok(any(c[0] == 'storage' and c[1].endswith('/portada.jpg') for c in llamadas), 'Sube también la vista previa (portada.jpg)')
    rec = [c for c in llamadas if c[0] == 'ent_recurso_guardar' and c[1]['p_datos'].get('ruta')]
    ok(rec and rec[-1][1]['p_datos']['ruta'] == '11111111-2222-4333-8444-555555555555/Guia-rapida.png' and rec[-1][1]['p_datos']['archivo'] == 'Guía rápida.png' and rec[-1][1]['p_datos'].get('portada') == '11111111-2222-4333-8444-555555555555/portada.jpg', 'Guarda el material con ruta, nombre original y portada')
    cap(p, '12-oficina-leccion')
    # Listas (oficina)
    p.click('nav.pestanas >> text=Listas'); p.wait_for_timeout(150)
    t = texto(p)
    ok('Precio regular · autocompra' in t and 'Todavía no se subió el archivo' in t and 'Subir archivo' in t and 'Subir nueva versión' in t and 'Ver las 2 versiones' in t and 'Nuevo documento' in t and 'Nueva categoría' in t, 'Listas de oficina: subir, versiones, nuevo documento y categoría')
    cap(p, '13-oficina-listas')
    p.click('text=Ver las 2 versiones'); p.wait_for_timeout(100)
    ok('Octubre 2026' in texto(p), 'Despliega las versiones anteriores')
    p.click('text=Subir nueva versión'); p.wait_for_timeout(150)
    ok('Nueva versión · Promociones del mes' in p.locator('.hoja').inner_text() and 'Vigente hasta' in p.locator('.hoja').inner_text(), 'Hoja de nueva versión con vigencia')
    p.set_input_files('#f_archivo', {'name': 'Promos Dic.png', 'mimeType': 'image/png', 'buffer': PNG})
    p.fill('#f_nota', 'Diciembre'); p.fill('#f_vigente_hasta', '2026-12-31'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(900)
    ver = [c for c in llamadas if c[0] == 'doc_version_guardar']
    ok(ver and ver[-1][1]['p_documento'] == 'd1' and ver[-1][1]['p_datos']['nota'] == 'Diciembre' and ver[-1][1]['p_datos']['vigente_hasta'] == '2026-12-31' and ver[-1][1]['p_datos']['ruta'].endswith('/Promos-Dic.png'), 'Guarda la versión con nota, vigencia y ruta')
    p.click('text=+ Nuevo documento >> nth=0'); p.wait_for_timeout(150)
    p.fill('#f_titulo', 'Concurso Tetera 3L'); p.select_option('#f_audiencia', 'cliente'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    doc = [c for c in llamadas if c[0] == 'doc_documento_guardar']
    ok(doc and doc[-1][1]['p_datos'] == {'titulo': 'Concurso Tetera 3L', 'descripcion': '', 'categoria_id': 'precios', 'audiencia': 'cliente', 'activo': True, 'clave': '', 'roles': ['admin', 'asistente', 'asesor']}, 'Guarda el documento nuevo')
    # Horario (oficina)
    p.click('nav.pestanas >> text=Horario'); p.wait_for_timeout(150)
    t = texto(p)
    ok('Desayuno de líderes' in t and 'Solo oficina' in t and 'No hay esta semana' in t and 'Sí hay esta semana' in t and 'Asistencia en Nivel Cero · 4 asistentes' in t and 'Horario habitual' in t and 'Tomar asistencia' in t, 'Horario de oficina: todo, con apagados y asistencia')
    cap(p, '14-oficina-horario')
    p.click('text=Sí hay esta semana'); p.wait_for_timeout(300)
    ok(('hor_evento_guardar', {'p_token': 'tok-adm', 'p_id': 'e4', 'p_datos': {'activo': True}}) in llamadas, 'Prender manda solo activo')
    p.click('text=Esta semana no hay >> nth=0'); p.wait_for_timeout(300)
    ok(any(c[0] == 'hor_evento_guardar' and c[1]['p_datos'] == {'activo': False} for c in llamadas), 'Apagar manda activo=false')
    p.click('text=+ Agregar algo este día >> nth=0'); p.wait_for_timeout(150)
    ok('Agregar evento · lunes 2 de noviembre' in p.locator('.hoja').inner_text(), 'Agregar evento en el día elegido')
    p.fill('#f_titulo', 'Clase extra'); p.fill('#f_hora', '18:30'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    ev = [c for c in llamadas if c[0] == 'hor_evento_guardar' and c[1]['p_id'] is None]
    ok(ev and ev[-1][1]['p_datos']['titulo'] == 'Clase extra' and ev[-1][1]['p_datos']['fecha'] == '2026-11-02' and ev[-1][1]['p_datos']['hora'] == '18:30' and ev[-1][1]['p_datos']['asistencia'] is True, 'Guarda el evento suelto con fecha, hora y asistencia')
    p.click('text=Horario habitual'); p.wait_for_timeout(150)
    ok('Lanzamiento del nuevo concurso' in p.locator('.hoja').inner_text() and 'Solo inicio de período' in p.locator('.hoja').inner_text() and 'Solo si no hay lanzamiento' in p.locator('.hoja').inner_text(), 'Horario habitual con sus marcas')
    cap(p, '15-oficina-habitual')
    p.click('.hoja >> text=Editar >> nth=0'); p.wait_for_timeout(150)
    p.fill('#f_hora', '16:30'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    pl = [c for c in llamadas if c[0] == 'hor_plantilla_guardar']
    ok(pl and pl[-1][1]['p_id'] == 'p1' and pl[-1][1]['p_datos']['hora'] == '16:30' and pl[-1][1]['p_datos']['dia'] == 3 and pl[-1][1]['p_datos']['excepto_inicio_periodo'] is False, 'Edita la plantilla (día como número, marca nueva)')
    # Zoom: la casilla de asistencia se apaga sola
    p.click('text=Horario habitual'); p.wait_for_timeout(150)
    p.click('.hoja >> text=+ Agregar al horario habitual'); p.wait_for_timeout(150)
    ok(p.locator('#f_asistencia').is_checked() and not p.locator('#f_asistencia').is_disabled(), 'Presencial: asistencia marcada y editable')
    p.select_option('#f_modo', 'zoom'); p.wait_for_timeout(100)
    ok(not p.locator('#f_asistencia').is_checked() and p.locator('#f_asistencia').is_disabled() and 'Por Zoom no se toma asistencia' in p.locator('.hoja').inner_text(), 'Zoom: asistencia apagada, bloqueada y explicada')
    p.fill('#f_titulo', 'Zoom extra'); p.fill('#f_hora', '08:00'); p.check('#f_solo_inicio_periodo'); p.check('#f_excepto_inicio_periodo'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(200)
    ok('Elige una sola' in p.locator('.hoja').inner_text(), 'No deja marcar «solo inicio» y «solo no inicio» a la vez')
    p.uncheck('#f_solo_inicio_periodo'); p.click('.hoja button.boton[type=submit]'); p.wait_for_timeout(400)
    pl = [c for c in llamadas if c[0] == 'hor_plantilla_guardar' and c[1]['p_id'] is None]
    ok(pl and pl[-1][1]['p_datos']['modo'] == 'zoom' and pl[-1][1]['p_datos']['asistencia'] is False and pl[-1][1]['p_datos']['excepto_inicio_periodo'] is True, 'Guarda la plantilla de Zoom sin asistencia y solo cuando no inicia período')
    # Modo edición apagado = vista de asesor
    p.click('.modo-ed button.interruptor'); p.wait_for_timeout(150)
    ok('Esta semana no hay' not in texto(p) and 'Desayuno de líderes' in texto(p), 'Con edición apagada no hay botones de editar')
    ctx.close()

    # --- la oficina, con los tres niveles ---
    TRES.update(hay=True, oculto=True)
    ctx, p = nuevo('#entrenamientos')
    p.evaluate("localStorage.setItem('rw_ent_admin', JSON.stringify('tok-adm')); localStorage.setItem('rw_ent_edicion', 'true')"); p.reload(); p.wait_for_timeout(500)
    t = texto(p)
    ok(titulos_de(p) == ['Entrenamiento básico', 'Entrenamiento intermedio', 'Entrenamiento avanzado'] and '1 submódulo · 4 lecciones' in t and '2 submódulos · 1 lección · oculto a los asesores' in t, 'Oficina: los tres niveles, con sus submódulos y todas sus lecciones contadas')
    p.click('text=Entrenamiento básico'); p.wait_for_timeout(150)
    ok(titulos_de(p) == ['Sesión de bienvenida', 'Conoce los productos', 'Programa Empiece Ya', 'Lección oculta'] and 'Editar módulo' in texto(p), 'Básico: lecciones y submódulo en un solo orden')
    cap(p, '18-oficina-basico')
    p.click('text=Ordenar'); p.wait_for_timeout(150)
    ok(p.eval_on_selector_all('.hoja .nombre', 'els => els.map(e => e.textContent)') == ['Sesión de bienvenida', 'Conoce los productos', 'Programa Empiece Ya', 'Lección oculta'], '«Ordenar» los mueve juntos')
    p.click('.hoja button[aria-label="Bajar"] >> nth=1'); p.click('.hoja >> text=Guardar orden'); p.wait_for_timeout(300)
    ok(('ent_ordenar', {'p_token': 'tok-adm', 'p_que': 'contenido', 'p_ids': ['l1', 'l2', 'mc', 'l3']}) in llamadas, 'Y guarda el orden de los dos a la vez')
    p.click('text=← Módulos'); p.wait_for_timeout(150); p.click('text=Entrenamiento avanzado'); p.wait_for_timeout(150)
    ok('Este módulo está oculto: los asesores no lo ven.' in texto(p) and '+ Nuevo submódulo' in texto(p), 'Avisa si el nivel está oculto')
    p.click('text=Editar módulo'); p.wait_for_timeout(150)
    ok(p.locator('#f_titulo').count() == 1 and p.locator('#f_padre_id').count() == 0, 'Un módulo que ya ocupa los tres niveles no puede ir dentro de otro: no se ofrece')
    p.click('.hoja >> text=Cancelar'); p.wait_for_timeout(150)
    p.click('.nombre:has-text("Domina los productos")'); p.wait_for_timeout(150); p.click('text=Editar módulo'); p.wait_for_timeout(150)
    ok(p.eval_on_selector_all('#f_padre_id option', 'els => els.map(e => e.textContent)') == ['Ninguno: es un módulo principal', 'Entrenamiento básico', 'Entrenamiento intermedio', 'Entrenamiento avanzado'] and p.input_value('#f_padre_id') == 'na', 'El que lleva otros adentro solo puede ir en un nivel principal')
    p.click('.hoja >> text=Cancelar'); p.wait_for_timeout(150); p.click('text=Ollas y sartenes'); p.wait_for_timeout(150)
    t = texto(p)
    ok('«Entrenamiento avanzado» está oculto: los asesores tampoco ven este módulo.' in t and '← Domina los productos' in t and '+ Nuevo submódulo' not in t and '+ Nueva lección' in t, 'En el tercer nivel: dice que el de más arriba está oculto, y ya no ofrece otro nivel')
    p.click('text=+ Nueva lección'); p.wait_for_timeout(150)
    ok('Entrenamiento avanzado › Domina los productos › Ollas y sartenes' in p.eval_on_selector_all('#f_modulo_id option', 'els => els.map(e => e.textContent)') and p.input_value('#f_modulo_id') == 'm3', 'La lección elige su módulo viendo la ruta completa')
    ctx.close()
    TRES.update(hay=False, oculto=False)

    # ---------- 4. Oficina desde la plataforma (sesión de correo) ----------
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
    def manejar2(route, request):
        if request.url.endswith('/functions/v1/traspaso'):
            return route.fulfill(status=200, headers={'content-type': 'application/json'}, body=json.dumps({'ok': True, 'tipo': 'staff', 'admin_token': 'tok-adm'}))
        if '/rpc/traspaso_crear' in request.url:
            llamadas.append(('traspaso_crear', request.headers.get('authorization')))
            return route.fulfill(status=200, headers={'content-type': 'application/json'}, body=json.dumps('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'))
        return manejar(route, request)
    ctx.route('**/*', manejar2)
    p = ctx.new_page(); p.on('pageerror', lambda e: errores.append(str(e)))
    p.goto(f'http://127.0.0.1:{PUERTO}/asesores/')
    p.evaluate("localStorage.setItem('sb-kiexpdaaoegbtesqmaff-auth-token', JSON.stringify({access_token: 'jwt-staff', refresh_token: 'r', expires_at: Math.floor(Date.now()/1000) + 3600}))")
    p.reload(); p.wait_for_timeout(500)
    ok('Modo edición' in texto(p) and ('traspaso_crear', 'Bearer jwt-staff') in llamadas and p.evaluate("JSON.parse(localStorage.getItem('rw_ent_admin'))") == 'tok-adm', 'Con la sesión de la plataforma entra como oficina sin clave (traspaso con su JWT)')
    ok('Inicio' in texto(p), 'Ofrece volver al inicio de la plataforma')
    ctx.close()

    ok(not errores, 'Sin errores de JavaScript' + ('' if not errores else ': ' + '; '.join(errores[:3])))
    br.close()

srv.shutdown()
print('\n' + ('TODO BIEN' if not fallas else f'{fallas} FALLAS'))
sys.exit(1 if fallas else 0)

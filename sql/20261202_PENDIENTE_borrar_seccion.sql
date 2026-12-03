-- PENDIENTE: lo corre Nelson en el editor SQL de Supabase (desde un chat no se puede: es un «drop»).
-- ent_modulos.seccion se creó el 2/12/2026 (archivo 08) para juntar módulos bajo un título y quedó sin uso
-- ese mismo día, cuando Nelson pidió submódulos (archivo 09). Ninguna función ni página la lee. Está vacía.
alter table ent_modulos drop column if exists seccion;

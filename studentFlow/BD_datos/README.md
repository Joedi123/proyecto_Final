# BD_datos

## Propósito

Esta carpeta simula, con archivos JSON locales, la información que en una fase posterior vendrá de un servidor o se enviará a él.

Durante la **fase 1 de StudentFlow**:

- no se usa base de datos real;
- no se consume backend real;
- el frontend debe leer y escribir sobre estos JSON de manera simulada o usarlos como fuente de mock.

La fuente original de los datos base de esta carpeta es:

- `D:\Downloads\camacho\2026B\web\integrador\desarrollo\docs\BD\02_studentflow_seed_inicial.sql`

---

## Estructura

```text
BD_datos/
├─ README.md
├─ config/
│  ├─ app.json
│  └─ usuario.json
├─ materias/
│  └─ materias.json
├─ tareas/
│  ├─ tareas.json
│  ├─ subtareas.json
│  └─ recordatorios.json
├─ agenda/
│  ├─ eventos.json
│  └─ bloques-estudio.json
├─ estudio/
│  ├─ pomodoro-sesiones.json
│  └─ estadisticas.json
├─ evaluacion/
│  └─ evaluaciones.json
├─ colaboracion/
│  ├─ integrantes.json
│  └─ tarea-responsables.json
└─ mocks/
   ├─ dashboard-resumen.json
   ├─ proximas-entregas.json
   └─ calendario-semanal.json
```

---

## Criterios de uso

### 1. Separar datos base de datos transformados para UI

- Los archivos de `materias/`, `tareas/`, `agenda/`, `estudio/`, `evaluacion/` y `colaboracion/` representan entidades base.
- Los archivos de `mocks/` representan respuestas ya preparadas para componentes o pantallas.

### 2. Mantener nombres consistentes

- Colecciones en plural: `materias.json`, `tareas.json`, `eventos.json`.
- Claves de relación con sufijo `Id`: `materiaId`, `tareaId`, `usuarioId`.

### 3. No mezclar persistencia simulada con presentación

Ejemplo:

- `tareas/tareas.json` guarda la lista base de tareas.
- `mocks/proximas-entregas.json` puede guardar una versión ya filtrada y ordenada para mostrar en dashboard.

### 4. Usar esta carpeta como contrato temporal

Si un componente de frontend necesita datos, primero debe revisarse si ya existe el JSON aquí.  
Si no existe, se crea uno nuevo siguiendo esta misma organización.

---

## Convención de transformación de SQL a JSON

Los JSON creados desde el seed SQL siguen estas reglas:

- `snake_case` de SQL se pasa a `camelCase` en JSON.
- `TRUE` / `FALSE` se convierten a `true` / `false`.
- `NULL` se convierte a `null`.
- Las fechas y horas se conservan como cadenas.

Ejemplos:

- `id_usuario` -> `id`
- `id_materia` -> `materiaId`
- `fecha_entrega` -> `fechaEntrega`
- `carga_estimada_minutos` -> `cargaEstimadaMinutos`

---

## Flujo recomendado para frontend

### Para pantallas base

Usar primero:

- `config/usuario.json`
- `materias/materias.json`
- `tareas/tareas.json`
- `agenda/eventos.json`

### Para dashboard

Usar preferiblemente:

- `mocks/dashboard-resumen.json`
- `mocks/proximas-entregas.json`
- `mocks/calendario-semanal.json`

### Para estadísticas

Usar:

- `estudio/pomodoro-sesiones.json`
- `estudio/estadisticas.json`

---

## Regla para nuevos desarrollos

Cuando se agregue una nueva funcionalidad:

1. identificar si requiere una nueva entidad base o solo un mock de interfaz;
2. crear primero el JSON en esta carpeta;
3. consumir ese JSON desde frontend;
4. dejar el nombre y la estructura listos para futura migración a backend real.

---

## Nota pedagógica

Esta estructura no busca reemplazar una API real.  
Su objetivo es permitir que los estudiantes trabajen:

- HTML;
- CSS;
- JavaScript;
- manipulación del DOM;
- lectura de datos simulados;
- renderizado de componentes;
- validación y organización del frontend.

Después, en una fase posterior, estos mismos contratos pueden migrarse a servicios reales.

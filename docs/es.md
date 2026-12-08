# Elmax

Controle sus centrales de alarma **Elmax** desde Gladys: arme y desarme las áreas, vigile las zonas (puertas, ventanas, detectores), accione las salidas y las persianas, y ejecute los escenarios programados en la central.

La integración pasa por la **nube de Elmax** (la misma cuenta que la aplicación Elmax) y, en las centrales recientes, también puede leer la central **en local** en la red de casa, sin depender de Internet.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Elmax** y pulse **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración.

### Cuenta en la nube de Elmax

- **Correo electrónico** y **contraseña**: los de la aplicación Elmax.
- **ID de la central** (opcional): déjelo vacío para usar la primera central en línea de la cuenta. Si su cuenta tiene varias centrales, el botón **Probar la conexión** las lista con su ID.
- **PIN de la central**: permite leer la central (valor de fábrica `000000`, usado si el campo está vacío).
- **Código de usuario**: el código que se teclea en el teclado. Se envía para armar y desarmar; es **obligatorio para desarmar** desde Gladys.

### Conexión local (opcional)

Las centrales Elmax recientes (API local v2, por ejemplo Phantom64 PRO) responden directamente en la red local. Introduzca su **dirección** (IP), el **puerto** (443 por defecto) y deje **HTTPS** activado. La conexión local usa el mismo PIN.

La central presenta un certificado autofirmado: se acepta en la primera conexión y después se **fija** (se guarda en `/data`). Si la central se sustituye o se actualiza y su certificado cambia, la integración lo indica: pulse entonces **Olvidar el certificado de la central**.

Con la nube **y** la conexión local configuradas, la opción **Preferir la conexión local** elige el canal que se intenta primero. Si ese canal falla, la integración pasa al otro: el distintivo de transporte de los dispositivos muestra un modo degradado (punto naranja) con el motivo.

### Intervalo de actualización

La central se lee cada 30 segundos por defecto (de 10 a 600 s). Tras cada orden, se vuelve a leer a los 2 y a los 7 segundos para mostrar el nuevo estado.

Guarde y pulse **Probar la conexión**: el mensaje indica la central encontrada y el número de elementos.

## Dispositivos

Los dispositivos aparecen en la pantalla de descubrimiento de la integración. Solo se proponen los elementos visibles en la aplicación Elmax.

| Elemento Elmax            | Dispositivo Gladys                                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Área                      | Interruptor **Armada** (encendido = armado total, apagado = desarmado), lista **Modo de armado** (desarmada, parcial P1, P2, P1+P2, total, según lo que admita el área), sirena **Alarma disparada** (solo lectura) |
| Zona (contacto, detector) | Sensor de apertura (abierto / cerrado)                                                                                                                                                                              |
| Salida                    | Interruptor encendido / apagado                                                                                                                                                                                     |
| Persiana                  | Abrir / cerrar / parar, y posición (solo lectura)                                                                                                                                                                   |

Un área que no se puede armar (hay una zona abierta) rechaza el armado con un mensaje claro.

## Escenas y paneles

### Disparadores

- **Alarma Elmax disparada**: la alarma de un área se ha disparado. Filtro: el área. Variables: nombre del área, nombre de la central.
- **Área Elmax armada o desarmada**: un área ha cambiado de modo. Filtros: el área, el nuevo modo. Variables: nuevo modo, modo anterior, nombre del área.
- **Central Elmax en línea o desconectada**: la central ha dejado de responder, o vuelve a responder. Filtro: el estado. Variables: estado, conexión (local o nube).

Los estados (armada, alarma, zona abierta) también son funciones de dispositivo: los disparadores estándar «estado de un dispositivo» también funcionan.

### Acciones

- **Armar un área Elmax**: un área, o todas si el campo está vacío, en el modo elegido (total por defecto). Salidas: número de áreas, modo.
- **Desarmar un área Elmax**: un área o todas, con el código de usuario configurado. Salida: número de áreas.
- **Ejecutar un escenario Elmax**: por nombre o número. Salida: nombre del escenario.
- **Leer la central Elmax**: lee la central ahora. Salidas: central accesible, alarma disparada, número de áreas armadas, número de zonas abiertas.

### Widget «Alarma Elmax»

El widget del panel muestra el número de áreas armadas y de zonas abiertas, el estado de cada área (alarma en rojo, zona abierta en naranja) y la conexión. Sus botones: **Armar todo** (con confirmación), **Desarmar** (el código de usuario se pide cada vez y nunca se guarda en el panel) y los dos primeros escenarios de la central.

## Seguridad

La contraseña, el PIN y el código de usuario nunca se escriben en los registros. El código de usuario solo se envía a la central (o a la nube de Elmax), en el cuerpo de la petición.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-elmax/issues).

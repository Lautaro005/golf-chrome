# Créditos de los assets

Todos los modelos y texturas de esta carpeta vienen de [Poly Haven](https://polyhaven.com) y son **CC0** (dominio público): se pueden usar, modificar y redistribuir sin pedir permiso ni citar, pero igual los listamos.

Se procesaron para la web con [glTF Transform](https://gltf-transform.dev) y [sharp](https://sharp.pixelplumbing.com): mallas simplificadas, texturas a 512 px en WebP y las máscaras de alfa unidas al color.

## Modelos (`models/*.glb`)

| Archivo | Original | Dónde se usa |
| --- | --- | --- |
| `rock_moss_set_01.glb` | [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | Bosque: rocas con musgo |
| `tree_stump_01.glb` | [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) | Bosque: tocones |
| `dead_tree_trunk.glb` | [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk) | Bosque y Desierto: troncos caídos |
| `fern_02.glb` | [Fern 02](https://polyhaven.com/a/fern_02) | Bosque: helechos |
| `quiver_tree_02.glb` | [Quiver Tree 02](https://polyhaven.com/a/quiver_tree_02) | Desierto: árboles carcaj |
| `namaqualand_boulder_02.glb` | [Namaqualand Boulder 02](https://polyhaven.com/a/namaqualand_boulder_02) | Desierto: rocas |
| `namaqualand_boulder_05.glb` | [Namaqualand Boulder 05](https://polyhaven.com/a/namaqualand_boulder_05) | Desierto: rocas chicas |

## Texturas (`textures/*.webp`, `_nor` = mapa de normales)

| Archivo | Original | Dónde se usa |
| --- | --- | --- |
| `rock_face` | [Rock Face](https://polyhaven.com/a/rock_face) | Valle: acantilados e islas |
| `mossy_rock` | [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Bosque: mesetas |
| `mossy_stone_wall` | [Mossy Stone Wall](https://polyhaven.com/a/mossy_stone_wall) | Bosque: paredes |
| `forest_leaves_02` | [Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02) | Bosque: suelo |
| `bark_brown_02` | [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Troncos de árboles de hojas y barandas del bosque |
| `pine_bark` | [Pine Bark](https://polyhaven.com/a/pine_bark) | Troncos de pinos |
| `red_sandstone_wall` | [Red Sandstone Wall](https://polyhaven.com/a/red_sandstone_wall) | Desierto: mesetas y farallones |
| `sandstone_blocks_05` | [Sandstone Blocks 05](https://polyhaven.com/a/sandstone_blocks_05) | Desierto: paredes |
| `aerial_sand` | [Aerial Sand](https://polyhaven.com/a/aerial_sand) | Desierto: dunas |
| `sand_01` | [Sand 01](https://polyhaven.com/a/sand_01) | Textura de respaldo |
| `leaves_card` | Hojas de [Shrub 03](https://polyhaven.com/a/shrub_03) | Copas de árboles y arbustos |

Los pinos, saguaros, biznagas y arbustos se arman por código (`src/render/scenery/flora.ts`) con estas cortezas y hojas; las ramitas de pino y la piel de los cactus se dibujan en un canvas.

import type { CourseDef, CourseId } from '../types';
import { valle } from './valle';
import { orbita } from './orbita';
import { bosque } from './bosque';
import { desierto } from './desierto';
import { cumbres } from './cumbres';
import { volcan } from './volcan';
import { tutorial } from './tutorial';

export const COURSES: Record<CourseId, CourseDef> = { valle, orbita, bosque, desierto, cumbres, volcan, tutorial };
/** Mapas elegibles en la sala (el tutorial queda afuera). */
export const COURSE_LIST: CourseDef[] = [valle, orbita, bosque, desierto, cumbres, volcan];

export function getCourse(id: CourseId): CourseDef {
  return COURSES[id] ?? valle;
}

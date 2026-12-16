import type { CourseDef, CourseId } from '../types';
import { valle } from './valle';
import { orbita } from './orbita';
import { bosque } from './bosque';
import { desierto } from './desierto';
import { cumbres } from './cumbres';
import { tutorial } from './tutorial';

export const COURSES: Record<CourseId, CourseDef> = { valle, orbita, bosque, desierto, cumbres, tutorial };
/** Mapas elegibles en la sala (el tutorial queda afuera). */
export const COURSE_LIST: CourseDef[] = [valle, orbita, bosque, desierto, cumbres];

export function getCourse(id: CourseId): CourseDef {
  return COURSES[id] ?? valle;
}

import type { CourseDef, CourseId } from '../types';
import { valle } from './valle';
import { orbita } from './orbita';
import { bosque } from './bosque';
import { desierto } from './desierto';

export const COURSES: Record<CourseId, CourseDef> = { valle, orbita, bosque, desierto };
export const COURSE_LIST: CourseDef[] = [valle, orbita, bosque, desierto];

export function getCourse(id: CourseId): CourseDef {
  return COURSES[id] ?? valle;
}
